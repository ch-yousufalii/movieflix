import "server-only";
import { and, desc, eq, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { UploadedPart, VerifyCheck, VerifyReport } from "@/db/schema";
import { audit } from "./audit";
import { activeAsset, createTitleFromTmdb, invalidateTitle } from "./catalog";
import { HttpError } from "./http";
import { inspectMp4, judgeMp4, Mp4Error } from "./mp4";
import * as r2 from "./r2";
import { checkYouTube, YouTubeError, youtubeWatchUrl } from "./youtube";

const { titles, videoAssets, uploads } = schema;
const LIVE = new Set(["published", "unpublished"]);
const UPLOAD_TTL_DAYS = 7;

async function getTitle(id: number) {
  const [t] = await getDb().select().from(titles).where(eq(titles.id, id)).limit(1);
  if (!t) throw new HttpError(404, "Title not found");
  return t;
}

async function getUpload(id: string) {
  const [u] = await getDb().select().from(uploads).where(eq(uploads.id, id)).limit(1);
  if (!u) throw new HttpError(404, "Upload not found");
  const [a] = await getDb().select().from(videoAssets).where(eq(videoAssets.id, u.assetId)).limit(1);
  return { upload: u, asset: a };
}

export async function getAsset(id: string) {
  const [a] = await getDb().select().from(videoAssets).where(eq(videoAssets.id, id)).limit(1);
  if (!a) throw new HttpError(404, "Video not found");
  return a;
}

/** Moves a title's status only while it isn't live; a live title keeps playing its active video. */
async function moveDraftStatus(titleId: number, status: "draft" | "uploading" | "verifying" | "ready") {
  const t = await getTitle(titleId);
  if (LIVE.has(t.status)) return;
  await getDb().update(titles).set({ status, errorReason: null }).where(eq(titles.id, titleId));
}

export type InitInput = { fileName: string; size: number; contentType: string; lastModified?: number };

export async function initUpload(titleId: number, input: InitInput) {
  if (!/\.mp4$/i.test(input.fileName)) throw new HttpError(400, "Only .mp4 files are accepted");
  if (input.contentType !== "video/mp4") throw new HttpError(400, "Content type must be video/mp4");
  const totalParts = Math.ceil(input.size / r2.PART_SIZE);
  if (totalParts > r2.MAX_PARTS) throw new HttpError(400, "File is too large for a multipart upload");

  const t = await getTitle(titleId);
  const db = getDb();

  // Resume: same title, same local file, still open.
  const open = await db
    .select({ upload: uploads, asset: videoAssets })
    .from(uploads)
    .innerJoin(videoAssets, eq(videoAssets.id, uploads.assetId))
    .where(and(eq(videoAssets.titleId, titleId), eq(uploads.status, "in_progress")))
    .orderBy(desc(uploads.createdAt));
  const same = open.find(
    (o) =>
      o.upload.fileName === input.fileName &&
      o.upload.fileSize === input.size &&
      (o.upload.fileLastModified ?? null) === (input.lastModified ?? null) &&
      o.upload.expiresAt > new Date(),
  );
  if (same) {
    return { uploadId: same.upload.id, assetId: same.asset.id, partSize: same.upload.partSize, totalParts: same.upload.totalParts, doneParts: same.upload.parts, resumed: true };
  }
  // A different file replaces any other open upload for this title.
  for (const o of open) await abortUpload(o.upload.id, "superseded");

  const key = r2.newVideoKey(t.tmdbId);
  const r2UploadId = await r2.createMultipart(key);
  const [asset] = await db
    .insert(videoAssets)
    .values({ titleId, r2Key: key, sizeBytes: input.size, contentType: "video/mp4", status: "uploading" })
    .returning();
  const [up] = await db
    .insert(uploads)
    .values({
      assetId: asset.id,
      r2UploadId,
      partSize: r2.PART_SIZE,
      totalParts,
      fileName: input.fileName,
      fileSize: input.size,
      fileLastModified: input.lastModified ?? null,
      expiresAt: new Date(Date.now() + UPLOAD_TTL_DAYS * 86_400_000),
    })
    .returning();
  await moveDraftStatus(titleId, "uploading");
  await audit("upload_started", { assetId: asset.id, fileName: input.fileName, size: input.size }, titleId);
  return { uploadId: up.id, assetId: asset.id, partSize: up.partSize, totalParts, doneParts: [] as UploadedPart[], resumed: false };
}

function mergeParts(a: UploadedPart[], b: UploadedPart[]) {
  const m = new Map(a.map((p) => [p.partNumber, p]));
  for (const p of b) m.set(p.partNumber, p);
  return [...m.values()].sort((x, y) => x.partNumber - y.partNumber);
}

/** Records finished parts and returns presigned URLs for the requested ones. */
export async function partUrls(uploadId: string, completed: UploadedPart[], want: number[]) {
  const { upload, asset } = await getUpload(uploadId);
  if (upload.status !== "in_progress") throw new HttpError(409, `Upload is ${upload.status}`);
  if (completed.some((p) => p.partNumber > upload.totalParts) || want.some((n) => n > upload.totalParts)) {
    throw new HttpError(400, "Part number out of range");
  }
  let parts = upload.parts;
  if (completed.length) {
    parts = mergeParts(parts, completed);
    await getDb().update(uploads).set({ parts }).where(eq(uploads.id, uploadId));
  }
  const urls = await Promise.all(
    want.map(async (n) => ({ partNumber: n, url: await r2.presignPart(asset.r2Key, upload.r2UploadId, n) })),
  );
  return { urls, doneParts: parts };
}

export async function completeUpload(uploadId: string, completed: UploadedPart[]) {
  const { upload, asset } = await getUpload(uploadId);
  if (upload.status === "completed") return { assetId: asset.id };
  if (upload.status !== "in_progress") throw new HttpError(409, `Upload is ${upload.status}`);
  const parts = mergeParts(upload.parts, completed);
  const missing = [];
  for (let n = 1; n <= upload.totalParts; n++) if (!parts.some((p) => p.partNumber === n)) missing.push(n);
  if (missing.length) throw new HttpError(400, `Missing parts: ${missing.slice(0, 10).join(", ")}`, { missing });

  const etag = await r2.completeMultipart(asset.r2Key, upload.r2UploadId, parts);
  const db = getDb();
  await db.update(uploads).set({ parts, status: "completed" }).where(eq(uploads.id, uploadId));
  await db.update(videoAssets).set({ status: "uploaded", etag }).where(eq(videoAssets.id, asset.id));
  await moveDraftStatus(asset.titleId, "verifying");
  await audit("upload_completed", { assetId: asset.id }, asset.titleId);
  return { assetId: asset.id };
}

export async function abortUpload(uploadId: string, reason = "cancelled") {
  const { upload, asset } = await getUpload(uploadId);
  if (upload.status !== "in_progress") return;
  try {
    await r2.abortMultipart(asset.r2Key, upload.r2UploadId);
  } catch {
    // Already gone at R2 (e.g. expired); still close it locally.
  }
  const db = getDb();
  await db.update(uploads).set({ status: "aborted" }).where(eq(uploads.id, uploadId));
  await db.update(videoAssets).set({ status: "deleted" }).where(eq(videoAssets.id, asset.id));
  if (!(await activeAsset(asset.titleId))) await moveDraftStatus(asset.titleId, "draft");
  await audit("upload_aborted", { assetId: asset.id, reason }, asset.titleId);
}

/** Runs checks 1–5 of the PRD against the object in R2. Check 6 (test playback) is confirmAsset. */
export async function verifyAsset(assetId: string, sha256?: string): Promise<VerifyReport> {
  const asset = await getAsset(assetId);
  if (asset.status === "uploading" || asset.status === "deleted") throw new HttpError(409, `Video is ${asset.status}`);
  const checks: VerifyCheck[] = [];
  const add = (c: VerifyCheck) => checks.push(c);
  const meta: Partial<typeof videoAssets.$inferInsert> = {};

  const head = await r2.headObject(asset.r2Key);
  add({
    id: "exists",
    label: "Object exists in storage",
    ok: !!head,
    detail: head ? undefined : "Nothing found at the stored key",
  });
  if (head) {
    add({
      id: "size",
      label: "Size matches the local file",
      ok: head.size === asset.sizeBytes,
      detail: `${head.size.toLocaleString("en")} bytes in storage, ${asset.sizeBytes.toLocaleString("en")} bytes locally`,
    });
    add({
      id: "type",
      label: "Content type is video/mp4",
      ok: head.contentType === "video/mp4",
      detail: head.contentType ?? "none",
    });
    try {
      const info = await inspectMp4((o, l) => r2.readRange(asset.r2Key, o, l), head.size);
      const { problems, warnings } = judgeMp4(info);
      add({ id: "header", label: "Valid MP4 header", ok: true });
      add({
        id: "faststart",
        label: "Index (moov) before media data",
        ok: true,
        warn: !info.faststart,
        detail: info.faststart ? undefined : warnings.find((w) => w.includes("moov")),
      });
      add({
        id: "codecs",
        label: "H.264 video and AAC audio",
        ok: problems.length === 0,
        warn: info.audioCodec === null,
        detail: problems.join(" ") || `${info.videoCodec} / ${info.audioCodec ?? "no audio"}`,
      });
      add({
        id: "duration",
        label: "Duration and resolution read",
        ok: !!info.durationSeconds && info.durationSeconds > 0,
        detail: `${info.durationSeconds ?? "?"} s, ${info.width ?? "?"}×${info.height ?? "?"}`,
      });
      Object.assign(meta, {
        durationSeconds: info.durationSeconds,
        width: info.width,
        height: info.height,
        videoCodec: info.videoCodec,
        audioCodec: info.audioCodec,
        faststart: info.faststart,
      });
    } catch (err) {
      add({ id: "header", label: "Valid MP4 header", ok: false, detail: err instanceof Mp4Error ? err.message : "Could not read the file" });
      if (!(err instanceof Mp4Error)) throw err;
    }
  }
  if (sha256) meta.sha256 = sha256;
  add({
    id: "sha256",
    label: "SHA-256 of the local file recorded",
    ok: true,
    warn: !(sha256 ?? asset.sha256),
    detail: (sha256 ?? asset.sha256) || "Not supplied",
  });

  const report: VerifyReport = { ok: checks.every((c) => c.ok), checks, at: new Date().toISOString() };
  await getDb()
    .update(videoAssets)
    .set({ ...meta, report, status: report.ok ? "uploaded" : "failed" })
    .where(eq(videoAssets.id, assetId));
  await audit("verify", { assetId, ok: report.ok }, asset.titleId);
  return report;
}

export async function previewUrl(assetId: string) {
  const asset = await getAsset(assetId);
  if (!["uploaded", "verified"].includes(asset.status)) throw new HttpError(409, `Video is ${asset.status}`);
  return { url: await r2.presignGet(asset.r2Key, 15 * 60) };
}

/** The admin watched the test playback: make this the title's active video. */
export async function confirmAsset(assetId: string) {
  const asset = await getAsset(assetId);
  if (asset.status === "verified" && asset.isActive) return asset;
  if (asset.status !== "uploaded" || !asset.report?.ok) throw new HttpError(409, "Run verification and pass every check first");

  const db = getDb();
  const previous = await activeAsset(asset.titleId);
  await db.transaction(async (tx) => {
    await tx
      .update(videoAssets)
      .set({ isActive: false })
      .where(and(eq(videoAssets.titleId, asset.titleId), eq(videoAssets.isActive, true)));
    await tx
      .update(videoAssets)
      .set({ status: "verified", isActive: true, verifiedAt: new Date() })
      .where(eq(videoAssets.id, assetId));
  });
  await moveDraftStatus(asset.titleId, "ready");
  // A title in error because its video went missing is recoverable by a new verified upload.
  await db
    .update(titles)
    .set({ status: "ready", errorReason: null })
    .where(and(eq(titles.id, asset.titleId), eq(titles.status, "error")));
  invalidateTitle(asset.titleId);

  // Only now is the old object safe to delete.
  if (previous && previous.id !== assetId) {
    try {
      await r2.deleteObject(previous.r2Key);
      await db.delete(videoAssets).where(eq(videoAssets.id, previous.id));
    } catch {
      // Left for the health page to report as a stray object.
    }
  }
  await audit("video_activated", { assetId, replaced: previous?.id ?? null }, asset.titleId);
  return getAsset(assetId);
}

export async function publishTitle(titleId: number, publish: boolean) {
  const t = await getTitle(titleId);
  const db = getDb();
  if (!publish) {
    if (t.status !== "published") throw new HttpError(409, "Title is not published");
    await db.update(titles).set({ status: "unpublished" }).where(eq(titles.id, titleId));
    invalidateTitle(titleId);
    await audit("unpublish", null, titleId);
    return;
  }
  const asset = await activeAsset(titleId);
  const reasons = [];
  // A YouTube embed is a complete video source on its own; otherwise an uploaded, verified file is needed.
  if (!t.youtubeId && (!asset || asset.status !== "verified")) reasons.push("it needs a verified video or a YouTube link");
  if (!t.tmdbData) reasons.push("it needs TMDB data");
  if (!t.licenseConfirmed) reasons.push("the licence confirmation must be ticked");
  if (t.status === "error") reasons.push("it is in error; fix the problem first");
  if (reasons.length) throw new HttpError(409, `Cannot publish: ${reasons.join(", ")}.`, { reasons });
  await db
    .update(titles)
    .set({ status: "published", publishedAt: t.publishedAt ?? new Date() })
    .where(eq(titles.id, titleId));
  invalidateTitle(titleId);
  await audit("publish", null, titleId);
}

export async function deleteAsset(assetId: string) {
  const asset = await getAsset(assetId);
  const t = await getTitle(asset.titleId);
  if (asset.isActive && t.status === "published") throw new HttpError(409, "Unpublish the title before deleting its live video");
  const db = getDb();
  const [open] = await db
    .select()
    .from(uploads)
    .where(and(eq(uploads.assetId, assetId), eq(uploads.status, "in_progress")))
    .limit(1);
  if (open) await abortUpload(open.id, "deleted");
  else await r2.deleteObject(asset.r2Key);
  await db.delete(videoAssets).where(eq(videoAssets.id, assetId));
  const remaining = await db
    .select({ id: videoAssets.id })
    .from(videoAssets)
    .where(and(eq(videoAssets.titleId, asset.titleId), eq(videoAssets.isActive, true), ne(videoAssets.id, assetId)));
  if (asset.isActive && !remaining.length && !LIVE.has(t.status)) {
    await db.update(titles).set({ status: "draft" }).where(eq(titles.id, asset.titleId));
  }
  invalidateTitle(asset.titleId);
  await audit("video_deleted", { assetId, key: asset.r2Key }, asset.titleId);
}

/**
 * Points a title at a YouTube video (or removes it with null). Removing the link from a published
 * title that has no verified upload unpublishes it, so nothing stays live without a video.
 */
export async function setTitleYouTube(titleId: number, url: string | null) {
  const t = await getTitle(titleId);
  const db = getDb();
  if (url === null) {
    const asset = await activeAsset(titleId);
    const stillPlayable = asset?.status === "verified";
    await db
      .update(titles)
      .set({ youtubeId: null, ...(t.status === "published" && !stillPlayable ? { status: "unpublished" as const } : {}) })
      .where(eq(titles.id, titleId));
    invalidateTitle(titleId);
    await audit("youtube_removed", { videoId: t.youtubeId }, titleId);
    return { youtubeId: null };
  }
  const info = await checkYouTube(url).catch((err) => {
    throw err instanceof YouTubeError ? new HttpError(422, err.message) : err;
  });
  await db.update(titles).set({ youtubeId: info.videoId }).where(eq(titles.id, titleId));
  invalidateTitle(titleId);
  await audit("youtube_set", { videoId: info.videoId, title: info.title, channel: info.channel }, titleId);
  return info;
}

/**
 * The YouTube import flow in one step: check the link, create (or reuse) the TMDB title, attach the
 * video, record where it came from, and publish. Returns the admin title id.
 */
export async function importFromYouTube(url: string, tmdbId: number) {
  const info = await checkYouTube(url).catch((err) => {
    throw err instanceof YouTubeError ? new HttpError(422, err.message) : err;
  });
  const { title } = await createTitleFromTmdb(tmdbId);
  await getDb()
    .update(titles)
    .set({
      youtubeId: info.videoId,
      // Embedding is permitted by the video's owner (oEmbed only answers for embeddable videos).
      licenseConfirmed: true,
      licenseNote: title.licenseNote || `YouTube embed: ${youtubeWatchUrl(info.videoId)} (channel: ${info.channel})`,
    })
    .where(eq(titles.id, title.id));
  await audit("youtube_import", { videoId: info.videoId, title: info.title, channel: info.channel }, title.id);
  await publishTitle(title.id, true);
  return { titleId: title.id, info };
}

/**
 * Imports the hand-verified official films (src/lib/curated-youtube.ts). Re-checks each video's channel with
 * YouTube first, so a video that changed hands or was swapped is skipped rather than published.
 */
export async function importCuratedFilms() {
  const { CURATED_FILMS } = await import("./curated-youtube");
  const results: { title: string; status: "imported" | "already" | "skipped"; reason?: string; titleId?: number }[] = [];
  for (const f of CURATED_FILMS) {
    const [existing] = await getDb().select({ id: titles.id, youtubeId: titles.youtubeId, status: titles.status }).from(titles).where(eq(titles.tmdbId, f.tmdbId)).limit(1);
    if (existing?.youtubeId === f.videoId && existing.status === "published") {
      results.push({ title: f.title, status: "already", titleId: existing.id });
      continue;
    }
    try {
      const info = await checkYouTube(f.videoId);
      if (!f.channels.includes(info.channel)) {
        results.push({ title: f.title, status: "skipped", reason: `posted by "${info.channel}", expected ${f.channels.join(" / ")}` });
        continue;
      }
      const { titleId } = await importFromYouTube(f.videoId, f.tmdbId);
      await getDb().update(titles).set({ licenseNote: `${f.rights}: ${youtubeWatchUrl(f.videoId)}` }).where(eq(titles.id, titleId));
      results.push({ title: f.title, status: "imported", titleId });
    } catch (err) {
      results.push({ title: f.title, status: "skipped", reason: err instanceof Error ? err.message : String(err) });
    }
  }
  return results;
}
