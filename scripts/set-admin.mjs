// Run yourself: node scripts/set-admin.mjs  — stores the admin emails and a password hash in Vercel.
import { randomBytes, scryptSync } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

let hidden = false;
const output = new Writable({ write(chunk, _, done) { if (!hidden) process.stdout.write(chunk); done(); } });
const input = createInterface({ input: process.stdin, output, terminal: true });
const ask = (question, secret = false) => new Promise((resolve) => {
  input.question(question, (answer) => { if (secret) process.stdout.write("\n"); hidden = false; resolve(answer.trim()); });
  hidden = secret;
});

const emails = await ask("Admin emails, separated by commas: ");
const password = await ask("New admin password (12 characters or more, not shown): ", true);
const again = await ask("Type it again: ", true);
input.close();
if (!emails.includes("@") || password.length < 12 || password !== again) {
  console.error("Nothing saved: check the emails, the length, and that both passwords match.");
  process.exit(1);
}
const salt = randomBytes(16).toString("hex");
const values = {
  ADMIN_EMAILS: emails,
  ADMIN_PASSWORD_HASH: `${salt}:${scryptSync(password, salt, 64).toString("hex")}`,
  ADMIN_SESSION_SECRET: randomBytes(32).toString("base64url"),
};
for (const [name, value] of Object.entries(values)) {
  const result = spawnSync("npx", ["-y", "vercel@latest", "env", "add", name, "production", "--sensitive", "--force"],
    { input: value, stdio: ["pipe", "inherit", "inherit"] });
  if (result.status !== 0) process.exit(1);
}
console.log("\nSaved. Redeploy the site so the new values take effect.");
