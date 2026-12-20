import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const base = "repos/ch-yousufalii/movieflix/actions";
const run = (cmd, args) => execFileSync(cmd, args, {timeout:30000, maxBuffer:2048000, stdio:["ignore","pipe","pipe"]});

export async function download() {
  const list = JSON.parse(run("gh", ["api", base + "/artifacts?name=ga4-report&per_page=20"]));
  const artifact = list.artifacts.find(a => !a.expired && a.workflow_run?.head_branch === "main" &&
    a.workflow_run.head_repository_id === a.workflow_run.repository_id);
  if (!artifact) throw new Error("No current main-branch report");
  const dir = await mkdtemp(join(tmpdir(), "movieflix-report-"));
  try {
    const zip = join(dir,"report.zip");
    await writeFile(zip, run("gh", ["api", base + "/artifacts/" + artifact.id + "/zip"]));
    const cms = join(dir,"report.cms");
    await writeFile(cms, run("unzip", ["-p",zip,"report.cms"]));
    const cert = fileURLToPath(new URL("recipient.crt", import.meta.url));
    const key = join(homedir(),".config","movieflix","report.key");
    const report = JSON.parse(run("openssl", ["cms","-decrypt","-binary","-inform","DER","-recip",cert,"-inkey",key,"-in",cms]));
    if (!Number.isFinite(report.updated) || report.updated > Date.now() + 60000 ||
        Date.now() - report.updated > 20 * 3600000 || report.totals?.length !== 4) throw new Error("Stale or invalid report");
    return report;
  } finally {
    await rm(dir, {recursive:true,force:true});
  }
}
