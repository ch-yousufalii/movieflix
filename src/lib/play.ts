import "server-only";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { getDb, schema } from "@/db";
import { env } from "./env";
import { HttpError } from "./http";
import { presignGet } from "./r2";
import { hit } from "./rate-limit";

export async function ipFrom() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export async function limitPlay(scope: string) {
  const ok = await hit(`${scope}:${await ipFrom()}`, env().PLAY_RATE_LIMIT_PER_MINUTE);
  if (!ok) throw new HttpError(429, "Too many requests. Try again in a minute.");
}

/** Signs only the key on the published title's active, verified video. Never a key from the browser. */
export async function issuePlayUrl(titleId: number) {
  const { titles, videoAssets } = schema;
  const [row] = await getDb()
    .select({ key: videoAssets.r2Key })
    .from(titles)
    .innerJoin(videoAssets, and(eq(videoAssets.titleId, titles.id), eq(videoAssets.isActive, true), eq(videoAssets.status, "verified")))
    .where(and(eq(titles.id, titleId), eq(titles.status, "published")))
    .limit(1);
  if (!row) throw new HttpError(404, "Not available");
  const ttl = env().PLAY_URL_TTL_SECONDS;
  const issuedAt = Date.now();
  return { url: await presignGet(row.key, ttl), issuedAt, expiresAt: issuedAt + ttl * 1000 };
}

export async function recordPlayEvent(titleId: number, event: "play_start" | "play_error" | "url_refresh", detail?: unknown) {
  await getDb().insert(schema.playEvents).values({ titleId, event, detail: detail ?? null });
}
