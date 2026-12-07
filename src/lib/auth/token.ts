// Edge-safe: used by proxy.ts as well as server code. No `server-only` / db imports here.
import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "mf_admin";
export const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;

function key(secret: string) {
  return new TextEncoder().encode(secret);
}

export async function signSession(username: string, secret: string) {
  return new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(username)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(key(secret));
}

/** Returns the admin username for a valid, unexpired token, otherwise null. */
export async function verifySession(token: string | undefined, secret: string | undefined) {
  if (!token || !secret) return null;
  try {
    const { payload } = await jwtVerify(token, key(secret), { algorithms: ["HS256"] });
    return payload.role === "admin" && typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}
