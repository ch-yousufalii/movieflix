// Usage: pnpm hash-password '<password>'  -> prints the ADMIN_PASSWORD_HASH line for .env
import bcrypt from "bcryptjs";

const pw = process.argv[2];
if (!pw || pw.length < 12) {
  console.error("Give a password of at least 12 characters: pnpm hash-password '<password>'");
  process.exit(1);
}
const hash = bcrypt.hashSync(pw, 12);
// Next.js expands `$VAR` in .env files (even in quotes), so each `$` must be escaped there.
// In a hosting dashboard (Vercel etc.) paste the raw hash instead.
console.log(`.env line:      ADMIN_PASSWORD_HASH=${hash.replaceAll("$", "\\$")}`);
console.log(`raw (dashboard): ${hash}`);
