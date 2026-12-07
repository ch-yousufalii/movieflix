import "server-only";
import { and, eq, inArray, lt, or, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { audit } from "./audit";
import { invalidateTitle } from "./catalog";
import { errMessage, log } from "./log";
import * as r2 from "./r2";

const { titles, videoAssets, uploads } = schema;
const STALE_DAYS = 30;

export type HealthReport = {
  missingObjects: { titleId: number; title: string; key: string; reason: string }[];
  titlesWithoutVideo: { titleId: number; title: string; status: string }[];
  strayObjects: { key: string; size: number }[];
  staleTmdb: { titleId: number; title: string; fetchedAt: string | null }[];
  failedUploads: { titleId: number; title: string; assetId: string; status: string; updatedAt: string }[];
  errorTitles: { titleId: number; title: string; reason: string | null }[];
  storageError?: string;
};

/** Compares the database with what is actually in R2. One LIST per 1,000 objects. */
export async function healthReport(): Promise<HealthReport> {
  const db = getDb();
  const assets = await db
    .select({ id: videoAssets.id, key: videoAssets.r2Key, size: videoAssets.sizeBytes, status: videoAssets.status, isActive: videoAssets.isActive, titleId: titles.id, title: titles.title, updatedAt: videoAssets.updatedAt })
    .from(videoAssets)
    .innerJoin(titles, eq(titles.id, videoAssets.titleId));

  const report: HealthReport = { missingObjects: [], titlesWithoutVideo: [], strayObjects: [], staleTmdb: [], failedUploads: [], errorTitles: [] };

  try {
    const objects = await r2.listAllObjects("videos/");
    const byKey = new Map(objects.map((o) => [o.key, o.size]));
    const known = new Set(assets.map((a) => a.key));
    for (const a of assets.filter((a) => a.isActive)) {
      const size = byKey.get(a.key);
      if (size === undefined) report.missingObjects.push({ titleId: a.titleId, title: a.title, key: a.key, reason: "missing" });
      else if (size !== a.size) report.missingObjects.push({ titleId: a.titleId, title: a.title, key: a.key, reason: `size ${size} ≠ ${a.size}` });
    }
    report.strayObjects = objects.filter((o) => !known.has(o.key));
  } catch (err) {
    report.storageError = errMessage(err);
  }

  report.titlesWithoutVideo = (
    await db
      .select({ titleId: titles.id, title: titles.title, status: titles.status })
      .from(titles)
      .where(sql`${titles.youtubeId} is null and not exists (select 1 from ${videoAssets} where ${videoAssets.titleId} = ${titles.id} and ${videoAssets.isActive})`)
  ).map((r) => ({ ...r, status: r.status }));

  const cutoff = new Date(Date.now() - STALE_DAYS * 86_400_000);
  report.staleTmdb = (
    await db
      .select({ titleId: titles.id, title: titles.title, fetchedAt: titles.tmdbFetchedAt })
      .from(titles)
      .where(or(isNull(titles.tmdbFetchedAt), lt(titles.tmdbFetchedAt, cutoff)))
  ).map((r) => ({ ...r, fetchedAt: r.fetchedAt?.toISOString() ?? null }));

  const dayAgo = new Date(Date.now() - 86_400_000);
  report.failedUploads = assets
    .filter((a) => a.status === "failed" || (a.status === "uploading" && a.updatedAt < dayAgo))
    .map((a) => ({ titleId: a.titleId, title: a.title, assetId: a.id, status: a.status, updatedAt: a.updatedAt.toISOString() }));

  report.errorTitles = await db
    .select({ titleId: titles.id, title: titles.title, reason: titles.errorReason })
    .from(titles)
    .where(eq(titles.status, "error"));
  return report;
}

/**
 * Nightly: HEAD every active object (~1 read each). A missing object or size mismatch puts the
 * title in `error`, which hides it. Also aborts uploads left open more than 7 days and prunes old
 * play events.
 */
export async function nightlyCheck() {
  const db = getDb();
  const active = await db
    .select({ id: videoAssets.id, key: videoAssets.r2Key, size: videoAssets.sizeBytes, titleId: videoAssets.titleId })
    .from(videoAssets)
    .where(eq(videoAssets.isActive, true));

  let failed = 0;
  for (const a of active) {
    let reason: string | null = null;
    try {
      const head = await r2.headObject(a.key);
      if (!head) reason = "Video object is missing from storage";
      else if (head.size !== a.size) reason = `Video size changed (${head.size} bytes, expected ${a.size})`;
    } catch (err) {
      log.warn("nightly_head_failed", { key: a.key, error: errMessage(err) });
      continue; // a transient error is not evidence the file is gone
    }
    if (reason) {
      failed++;
      await db.update(titles).set({ status: "error", errorReason: reason }).where(eq(titles.id, a.titleId));
      invalidateTitle(a.titleId);
      await audit("nightly_error", { key: a.key, reason }, a.titleId);
      log.error("nightly_object_problem", { titleId: a.titleId, key: a.key, reason });
    }
  }

  // Stale multipart uploads: abort so unfinished parts stop using storage.
  const stale = await db
    .select({ id: uploads.id, key: videoAssets.r2Key, r2UploadId: uploads.r2UploadId, assetId: uploads.assetId })
    .from(uploads)
    .innerJoin(videoAssets, eq(videoAssets.id, uploads.assetId))
    .where(and(eq(uploads.status, "in_progress"), lt(uploads.expiresAt, new Date())));
  for (const s of stale) {
    try {
      await r2.abortMultipart(s.key, s.r2UploadId);
    } catch {}
  }
  if (stale.length) {
    await db.update(uploads).set({ status: "aborted" }).where(inArray(uploads.id, stale.map((s) => s.id)));
    await db.update(videoAssets).set({ status: "deleted" }).where(inArray(videoAssets.id, stale.map((s) => s.assetId)));
  }

  const pruned = await db
    .delete(schema.playEvents)
    .where(lt(schema.playEvents.createdAt, new Date(Date.now() - 90 * 86_400_000)))
    .returning({ id: schema.playEvents.id });

  const summary = { checked: active.length, failed, abortedUploads: stale.length, prunedEvents: pruned.length };
  log.info("nightly_check", summary);
  return summary;
}
