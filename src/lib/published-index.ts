import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

// title id → TMDB id for every published title. Read by proxy.ts so unknown or unpublished titles get a
// real 404 status *before* the cached page shell starts streaming (after that, status is fixed at
// 200). One tiny query per TTL per server instance; 1,000 titles is a few KB.
const TTL_MS = 20_000; // the PRD allows one minute for an unpublish to take effect everywhere

const store = globalThis as unknown as { __published?: { at: number; map: Map<number, number>; loading?: Promise<Map<number, number>> } };

export function clearPublishedIndex() {
  store.__published = undefined;
}

export async function publishedIndex(): Promise<Map<number, number>> {
  const cur = store.__published;
  if (cur && Date.now() - cur.at < TTL_MS) return cur.map;
  if (cur?.loading) return cur.loading;
  const loading = getDb()
    .select({ id: schema.titles.id, tmdbId: schema.titles.tmdbId })
    .from(schema.titles)
    .where(eq(schema.titles.status, "published"))
    .then((rows) => {
      const map = new Map(rows.map((r) => [r.id, r.tmdbId]));
      store.__published = { at: Date.now(), map };
      return map;
    })
    .catch((err) => {
      // Fail open to the last known index (or let the page decide) rather than 404 the whole site.
      if (cur) store.__published = { ...cur, loading: undefined };
      throw err;
    });
  store.__published = cur ? { ...cur, loading } : { at: 0, map: new Map(), loading };
  return loading;
}
