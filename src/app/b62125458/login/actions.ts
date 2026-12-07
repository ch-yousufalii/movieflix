"use server";

import bcrypt from "bcryptjs";
import { and, count, eq, gt, lt } from "drizzle-orm";
import { redirect } from "next/navigation";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { audit } from "@/lib/audit";
import { clientIp, createSession, destroySession } from "@/lib/auth/session";
import { env } from "@/lib/env";

const MAX_ATTEMPTS_PER_MINUTE = 5;

export type LoginState = { error?: string };

const input = z.object({
  username: z.string().min(1).max(200),
  password: z.string().min(1).max(500),
  next: z.string().optional(),
});

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Only allow redirects back into the admin area. */
function safeNext(next: string | undefined) {
  return next && /^\/b62125458(\/[\w\-/]*)?$/.test(next) ? next : "/b62125458";
}

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const parsed = input.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter a username and password." };

  const db = getDb();
  const ip = await clientIp();
  const since = new Date(Date.now() - 60_000);

  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.loginAttempts)
    .where(and(eq(schema.loginAttempts.ip, ip), gt(schema.loginAttempts.createdAt, since)));
  if (n >= MAX_ATTEMPTS_PER_MINUTE) {
    return { error: "Too many attempts. Wait a minute and try again." };
  }
  await db.insert(schema.loginAttempts).values({ ip });
  // Housekeeping: attempts older than a day are no longer useful.
  await db
    .delete(schema.loginAttempts)
    .where(lt(schema.loginAttempts.createdAt, new Date(Date.now() - 86_400_000)));

  const { ADMIN_USERNAME, ADMIN_PASSWORD_HASH } = env();
  const { username, password, next } = parsed.data;
  // Always run bcrypt so a wrong username takes as long as a wrong password.
  const passwordOk = await bcrypt.compare(password, ADMIN_PASSWORD_HASH);
  // Usernames compare without case or surrounding spaces (phone keyboards capitalise, autofill adds spaces).
  if (!(safeEqual(username.trim().toLowerCase(), ADMIN_USERNAME.trim().toLowerCase()) && passwordOk)) {
    await audit("login_failed", { ip });
    return { error: "Wrong username or password." };
  }

  await createSession(ADMIN_USERNAME);
  await audit("login", { ip });
  redirect(safeNext(next));
}

export async function logout() {
  await destroySession();
  redirect("/b62125458/login");
}
