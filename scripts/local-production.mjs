import { startStreams } from "./streams.mjs";
import { existsSync } from "node:fs";
// Keep the report and password-free build on this machine.
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";

if (process.env.VERCEL) throw new Error("Local production only");
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const streams = await startStreams();
const require = createRequire(import.meta.url);
function refresh() {
  const result = spawnSync(process.execPath, ["--env-file-if-exists=.env.local", "scripts/admin-reports.mjs", "--scheduled"], {stdio:"inherit"});
  if (result.status !== 0) console.error("Local report refresh failed");
}
refresh();
const timer = setInterval(refresh, 18 * 60 * 60 * 1000);
const server = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", "3000"], {stdio:"inherit"});
for (const signal of ["SIGTERM","SIGINT"]) process.on(signal, () => server.kill(signal));
server.once("exit", code => {
  clearInterval(timer);
  streams?.close();
  streams?.closeAllConnections();
  process.exitCode = code ?? 0;
});
