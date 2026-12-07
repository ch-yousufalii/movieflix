import { NextResponse } from "next/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { jobRoute } from "@/lib/auth/api";
import { errMessage } from "@/lib/log";
import { enrichEntries } from "@/lib/sources/catalog/entries";
import { runSync } from "@/lib/sources/sync/run";

const BUDGET_MS = 260_000;

/** Scheduled: syncs enabled connections, least recently synced first, then fills catalogue metadata. */
export const POST = jobRoute(async () => {
  const started = Date.now();
  const c = schema.sourceConnections;
  const conns = await getDb()
    .select({ id: c.id })
    .from(c)
    .where(and(eq(c.enabled, true), inArray(c.status, ["ok", "error"])))
    .orderBy(asc(c.lastSyncedAt));
  const results = [];
  for (const { id } of conns) {
    const left = BUDGET_MS - (Date.now() - started);
    if (left < 60_000) break;
    try {
      results.push({ id, ...(await runSync(id, "scheduled", Math.min(left - 30_000, 180_000))) });
    } catch (err) {
      results.push({ id, status: "skipped", error: errMessage(err) });
    }
  }
  const metadata = BUDGET_MS - (Date.now() - started) > 20_000 ? await enrichEntries(started + BUDGET_MS) : null;
  return NextResponse.json({ results, metadata });
});
