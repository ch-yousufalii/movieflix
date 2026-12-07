import "server-only";
import { lt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

/**
 * Fixed one-minute window counter in Postgres, so the limit holds across serverless instances.
 * Returns true when the request is allowed.
 */
export async function hit(key: string, limitPerMinute: number) {
  const window = Math.floor(Date.now() / 60_000);
  const db = getDb();
  const [row] = await db
    .insert(schema.rateLimits)
    .values({ key, windowStart: window, count: 1 })
    .onConflictDoUpdate({
      target: [schema.rateLimits.key, schema.rateLimits.windowStart],
      set: { count: sql`${schema.rateLimits.count} + 1` },
    })
    .returning({ count: schema.rateLimits.count });
  // Cheap housekeeping: roughly 1 in 50 calls clears old windows.
  if (Math.random() < 0.02) await db.delete(schema.rateLimits).where(lt(schema.rateLimits.windowStart, window - 5));
  return row.count <= limitPerMinute;
}
