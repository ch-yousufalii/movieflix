import { readFile } from "node:fs/promises";
import { sign } from "node:crypto";

async function post(url, body, headers) {
  const res = await fetch(url, {method:"POST", headers, body, signal:AbortSignal.timeout(30000)});
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const reason = body.error?.details?.find(item => item.reason)?.reason;
    if (reason === "SERVICE_DISABLED") throw new Error("Enable the Analytics Data API in Google Cloud");
    if (res.status === 403 && body.error?.message?.includes("sufficient permissions")) {
      throw new Error("The service account needs Viewer access to this GA4 property");
    }
    throw new Error("Reporting request failed with HTTP " + res.status + " (" + (reason || body.error?.status || "unknown") + ")");
  }
  return res.json();
}

export async function report(property, credentials) {
  if (!/^\d+$/.test(property)) throw new Error("Expected a numeric GA4 property ID");
  const { client_email, private_key } = typeof credentials === "string" ? JSON.parse(await readFile(credentials, "utf8")) : credentials;
  const encode = x => Buffer.from(JSON.stringify(x)).toString("base64url");
  const iat = Math.floor(Date.now()/1000);
  const aud = "https://oauth2.googleapis.com/token";
  const claims = {iss:client_email, scope:"https://www.googleapis.com/auth/analytics.readonly", aud, iat, exp:iat+3600};
  const payload = encode({alg:"RS256",typ:"JWT"}) + "." + encode(claims);
  const assertion = payload + "." + sign("sha256", Buffer.from(payload), private_key).toString("base64url");
  const token = await post(aud, new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer", assertion}));
  const requests = ["country","sessionSourceMedium","deviceCategory","date",null].map(name => ({
    dateRanges:[{ startDate:"14daysAgo", endDate:"yesterday" }],
    dimensions:name ? [{name}] : [],
    metrics:(name ? ["sessions"] : ["sessions","totalUsers","screenPageViews","newUsers"]).map(name => ({name})),
    orderBys:name === "date" ? [{dimension:{dimensionName:"date"}}] : [{metric:{metricName:"sessions"},desc:true}],
    limit:"250"
  }));
  const base = "https://analyticsdata.googleapis.com/v1beta/properties/" + property;
  const headers = {Authorization:"Bearer " + token.access_token, "Content-Type":"application/json"};
  const batch = async requests => (await post(base + ":batchRunReports", JSON.stringify({requests}), headers)).reports;
  const rows = r => (r.rows ?? []).map(row => [row.dimensionValues[0].value, Number(row.metricValues[0].value)]);
  const reports = await batch(requests);
  const [countries,sources,devices,dates] = reports.slice(0,4).map(rows);
  const totals = reports[4].rows?.[0]?.metricValues.map(m => Number(m.value)) ?? [0,0,0,0];

  // Keep the core report available if a secondary query fails.
  const pageReport = {
    dateRanges: requests[0].dateRanges,
    dimensions: [{name:"pagePath"}],
    metrics: [{name:"screenPageViews"}],
    orderBys: [{metric:{metricName:"screenPageViews"},desc:true}],
    limit: "50"
  };
  const extra = {};
  try {
    const [city, pages, movies] = await batch([
      {...requests[0], dimensions:[{name:"city"}]},
      pageReport,
      {...pageReport, dimensionFilter:{filter:{fieldName:"pagePath",stringFilter:{matchType:"BEGINS_WITH",value:"/movie/"}}}}
    ]);
    extra.cities = rows(city);
    extra.pages = rows(pages);
    extra.movies = rows(movies);
  } catch (error) { console.error("Page and city reports unavailable:",error.message); }
  try {
    const active = await post(base + ":runRealtimeReport", JSON.stringify({metrics:[{name:"activeUsers"}]}), headers);
    extra.active = Number(active.rows?.[0]?.metricValues[0].value ?? 0);
  } catch (error) { console.error("Active user snapshot unavailable:",error.message); }
  return {countries,sources,devices,dates,totals,...extra,updated:Date.now()};
}
