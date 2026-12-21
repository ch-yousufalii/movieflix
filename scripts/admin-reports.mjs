import { readFile, rename, writeFile } from "node:fs/promises";
import { download } from "../.github/ga4/download.mjs";
import { report } from "../.github/ga4/report.mjs";

if (process.env.VERCEL || process.env.LOCAL_ADMIN_ENABLED !== "true") throw new Error("Local admin only");
const file = "public/local-traffic.json";

async function save(report) {
  await writeFile(file + ".tmp", JSON.stringify(report), {mode: 0o600});
  await rename(file + ".tmp", file);
}
async function update() {
  if (process.argv.includes("--scheduled") && process.env.GA4_EXTERNAL_REPORTS === "true") {
    try {
      const latest = await download();
      const current = JSON.parse(await readFile(file, "utf8").catch(() => "{}"));
      if (!current.updated || current.updated <= latest.updated) await save(latest);
      console.log("Verified GitHub GA4 snapshot", new Date(latest.updated).toISOString());
      return;
    } catch {
      console.warn("External report unavailable. Trying the local GA4 connection.");
    }
  }
  const {GA4_PROPERTY_ID, GOOGLE_APPLICATION_CREDENTIALS} = process.env;
  if (!GA4_PROPERTY_ID || !GOOGLE_APPLICATION_CREDENTIALS) {
    await save({status:"unconfigured"});
    console.log("No GA4 reporting credentials. Visitor reports are unavailable.");
    return;
  }
  try {
    await save(await report(GA4_PROPERTY_ID, GOOGLE_APPLICATION_CREDENTIALS));
    console.log("Visitor report refreshed", new Date().toISOString());
  } catch (error) {
    console.error("Could not refresh GA4. Keeping the last successful report.",error.message);
    try { await readFile(file); } catch { await save({status:"error"}); }
    process.exitCode = 1;
  }
}

await update();
