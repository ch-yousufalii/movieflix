import "server-only";
import { and, asc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { audit } from "@/lib/audit";
import { invalidateTitle } from "@/lib/catalog";
import { log } from "@/lib/log";
import { RULE_ID, chooseAutoFile, ruleNote, usCutoffYear, type PlayableFile } from "./auto-approve-rule";
import { contextFor, describeError, getConnection } from "./connections";
import { SourceAuthError } from "./core/types";
import { provider } from "./registry";

const { sourceItems } = schema;
const CONCURRENCY = 4;

/**
 * For an Internet Archive connection with `autoApprove` on: verifies films released in or before the US
 * cutoff year as public domain and switches playback on, after re-reading each item from archive.org.
 * Items are checked once (marked with autoCheckedAt); rejected items and admin decisions are never touched.
 */
export async function autoApprove(connectionId: number, deadline: number) {
  const conn = await getConnection(connectionId);
  const counts = { approved: 0, skippedSerial: 0, noFile: 0, gone: 0, failed: 0, remaining: 0 };
  if (conn.provider !== "internet_archive" || !conn.settings.autoApprove || !conn.enabled) return counts;
  const p = provider(conn.provider);
  const ctx = contextFor(conn);
  const cutoff = usCutoffYear();
  const db = getDb();
  const pending = and(
    eq(sourceItems.connectionId, connectionId),
    isNull(sourceItems.removedAt),
    eq(sourceItems.hasMedia, true),
    eq(sourceItems.playbackEnabled, false),
    lte(sourceItems.year, cutoff),
    inArray(sourceItems.licenceStatus, ["unknown", "unverified"]),
    sql`${sourceItems.licenceEvidence}->>'autoCheckedAt' is null`,
  );

  while (Date.now() < deadline - 10_000) {
    const batch = await db.select({ id: sourceItems.id, externalId: sourceItems.externalId, licenceEvidence: sourceItems.licenceEvidence }).from(sourceItems).where(pending).orderBy(asc(sourceItems.id)).limit(CONCURRENCY * 10);
    if (!batch.length) break;
    for (let i = 0; i < batch.length && Date.now() < deadline - 10_000; i += CONCURRENCY) {
      await Promise.all(
        batch.slice(i, i + CONCURRENCY).map(async (row) => {
          const now = new Date().toISOString();
          try {
            const fresh = await p.getItem!(ctx, row.externalId);
            if (!fresh) {
              await db.update(sourceItems).set({ removedAt: new Date() }).where(eq(sourceItems.id, row.id));
              counts.gone++;
              return;
            }
            const evidence = { ...row.licenceEvidence, ...fresh.licence, autoCheckedAt: now };
            const file = chooseAutoFile((fresh.metadata.files as PlayableFile[] | undefined) ?? []);
            // The fresh record must still be old enough (an edited date could have moved it).
            if (!fresh.year || fresh.year > cutoff || !file) {
              if (!file) counts[(fresh.metadata.files as unknown[] | undefined)?.length ? "skippedSerial" : "noFile"]++;
              await db.update(sourceItems).set({ licenceEvidence: evidence, metadata: fresh.metadata, hasMedia: fresh.hasMedia }).where(eq(sourceItems.id, row.id));
              return;
            }
            await db
              .update(sourceItems)
              .set({
                licenceStatus: "verified_public_domain",
                licenceEvidence: { ...evidence, adminNote: ruleNote(fresh.year, cutoff), verifiedBy: RULE_ID, verifiedAt: now },
                playbackEnabled: true,
                playTarget: file,
                metadata: fresh.metadata,
                mediaInfo: fresh.mediaInfo ?? null,
                year: fresh.year,
              })
              .where(eq(sourceItems.id, row.id));
            counts.approved++;
          } catch (err) {
            if (err instanceof SourceAuthError) throw err;
            counts.failed++;
            log.warn("source_auto_approve_failed", { itemId: row.id, error: describeError(err) });
          }
        }),
      );
    }
  }
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(sourceItems).where(pending);
  counts.remaining = n;
  if (counts.approved || counts.gone) invalidateTitle();
  if (counts.approved || counts.gone || counts.failed) await audit("source_auto_approve", { connectionId, rule: RULE_ID, cutoff, ...counts });
  return counts;
}
