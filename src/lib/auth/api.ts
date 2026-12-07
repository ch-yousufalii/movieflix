import "server-only";
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { handle } from "@/lib/http";
import { SESSION_COOKIE, verifySession } from "./token";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Guard for /api/admin route handlers. Returns an error response to send back,
 * or null when the request has a valid admin session (and same origin, for writes).
 */
export async function adminGuard(req: NextRequest): Promise<NextResponse | null> {
  const admin = await verifySession(req.cookies.get(SESSION_COOKIE)?.value, env().SESSION_SECRET);
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  if (!SAFE_METHODS.has(req.method)) {
    const origin = req.headers.get("origin");
    if (!origin || origin !== req.nextUrl.origin) {
      return NextResponse.json({ error: "bad origin" }, { status: 403 });
    }
  }
  return null;
}

/** Admin route handler: session + origin check, then error mapping. */
export function adminRoute<C>(fn: (req: NextRequest, ctx: C) => Promise<Response>) {
  return handle<C>(async (req, ctx) => (await adminGuard(req)) ?? fn(req, ctx));
}

/** Scheduler-only route: requires the JOBS_SECRET bearer token. */
export function jobRoute<C>(fn: (req: NextRequest, ctx: C) => Promise<Response>) {
  return handle<C>(async (req, ctx) => {
    const secret = env().JOBS_SECRET;
    const given = req.headers.get("authorization")?.replace(/^Bearer /, "");
    const ok = !!secret && !!given && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret));
    if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    return fn(req, ctx);
  });
}
