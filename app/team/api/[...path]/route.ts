import { onTeamHost, signedInAs } from "@/_lib/admin-auth";
import { inventory } from "@/_lib/r2";
import { saveLink, savedLinks } from "@/_lib/saved-links";
import { parseEmbed } from "../../../../scripts/embeds.mjs";
import { toVtt } from "../../../../scripts/subtitles.mjs";
import { report } from "../../../../.github/ga4/report.mjs";
import * as admin from "../../_server";

let traffic: { expires: number; report: unknown } | undefined;

async function visitors() {
  const { GA4_PROPERTY_ID, GA4_SERVICE_ACCOUNT_JSON } = process.env;
  if (!GA4_PROPERTY_ID || !GA4_SERVICE_ACCOUNT_JSON) return { status: "unconfigured" };
  if (!traffic || traffic.expires < Date.now()) traffic = { expires: Date.now() + 6 * 3_600_000, report: await report(GA4_PROPERTY_ID, JSON.parse(GA4_SERVICE_ACCOUNT_JSON)) };
  return traffic.report;
}

async function handle(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = "/" + (await params).path.join("/");
  if (!(await onTeamHost()) || !(await signedInAs())) return Response.json({ error: "Sign in again." }, { status: 401 });
  const method = request.method;
  // Only our own pages may change anything.
  if (method !== "GET" && URL.parse(request.headers.get("origin") ?? "")?.host !== request.headers.get("host")) return new Response(null, { status: 403 });
  const query = new URL(request.url).searchParams;
  const send = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  try {
    let match;
    if (method === "GET" && path === "/storage") return send(await admin.usage());
    if (method === "GET" && path === "/traffic") return send(await visitors());
    if (method === "GET" && path === "/search") {
      return send(await admin.search(query.get("q")?.trim().slice(0, 150) ?? "", query.get("type") || "multi", Math.min(500, Math.max(1, Number(query.get("page")) || 1))));
    }
    if (method === "GET" && (match = path.match(/^\/tv\/(\d{1,10})$/))) return send(await admin.seasons(match[1]));
    if (method === "GET" && (match = path.match(/^\/tv\/(\d{1,10})\/seasons\/(\d{1,6})$/))) return send(await admin.episodes(match[1], match[2]));
    if (method === "GET" && path === "/streams") {
      return send((await inventory(admin.store())).map((v) => ({ ...v, created: v.uploaded, cloud: true })).sort((a, b) => b.created - a.created));
    }
    if (path === "/uploads") {
      const body = await request.json();
      if (method === "POST") return send(await admin.startUpload(body), 201);
      if (method === "PUT") { await admin.finishUpload(body.key, body.uploadId, body.bytes); return send({}); }
      if (method === "DELETE") { await admin.cancelUpload(body.key, body.uploadId); return send({}); }
    }
    if (method === "PUT" && (match = path.match(/^\/streams\/([0-9a-f-]{36})\/([a-z]{2,3})\.vtt$/))) {
      const bytes = Buffer.from(await request.arrayBuffer());
      if (bytes.length > 2 * 1024 * 1024) admin.fail(413, "Subtitle files must be 2 MB or smaller.");
      await admin.saveSubtitle(match[1], match[2], toVtt(bytes));
      return send({ lang: match[2] }, 201);
    }
    if (method === "GET" && path === "/embeds") return send(await savedLinks(admin.store()));
    if (path.startsWith("/embeds/") && (method === "PUT" || method === "DELETE")) {
      const at = path.slice("/embeds".length);
      if (method === "DELETE") return send(await saveLink(admin.store(), at));
      const source = parseEmbed((await request.text()).slice(0, 2049)) ?? admin.fail(400, "Enter a YouTube, Google Drive, Vimeo, Internet Archive or movieboxhd.net/play/ link.");
      const info = await admin.target(at);
      return send(await saveLink(admin.store(), at, { ...info, path: at, ...source }));
    }
    return send({ error: "Not found" }, 404);
  } catch (error) {
    if (error instanceof admin.Problem || (error as { status?: number }).status === 422) {
      return send({ error: (error as Error).message }, (error as admin.Problem).status);
    }
    console.error("Admin request failed", path, (error as Error).name, (error as Error).message);
    return send({ error: "Could not complete the request. Please try again." }, 500);
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE };
