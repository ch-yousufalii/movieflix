import { createHmac, scrypt, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { promisify } from "node:util";

// Admin sign-in for team.movieflix.xyz. Set the three variables with scripts/set-admin.mjs.
const COOKIE = "mf_admin";
const HOURS = 12;

const secret = () => process.env.ADMIN_SESSION_SECRET ?? "";
const emails = () => (process.env.ADMIN_EMAILS ?? "").toLowerCase().split(",").map((e) => e.trim()).filter(Boolean);
const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);
// Changing the password or the secret signs everyone out.
const sign = (value: string) => createHmac("sha256", secret() + process.env.ADMIN_PASSWORD_HASH).update(value).digest("base64url");

export async function onTeamHost() {
  return /^team\.(movieflix\.xyz|localhost)(:\d+)?$/.test((await headers()).get("host") ?? "");
}

export async function signedInAs() {
  const [email, expires, mac] = ((await cookies()).get(COOKIE)?.value ?? "").split("|");
  if (!secret() || !mac || !same(Buffer.from(mac), Buffer.from(sign(`${email}|${expires}`)))) return null;
  return Number(expires) > Date.now() && emails().includes(email) ? email : null;
}

export async function signIn(email: string, password: string) {
  const [salt, hash] = (process.env.ADMIN_PASSWORD_HASH ?? "").split(":");
  if (!secret() || !salt || !hash) return false;
  const derived = await promisify(scrypt)(password, salt, 64) as Buffer;
  email = email.trim().toLowerCase();
  if (!same(derived, Buffer.from(hash, "hex")) || !emails().includes(email)) return false;
  const value = `${email}|${Date.now() + HOURS * 3_600_000}`;
  (await cookies()).set(COOKIE, `${value}|${sign(value)}`, { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: HOURS * 3600 });
  return true;
}

export async function signOut() {
  (await cookies()).delete(COOKIE);
}
