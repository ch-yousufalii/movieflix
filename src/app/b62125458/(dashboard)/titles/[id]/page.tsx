import { and, desc, eq, ne } from "drizzle-orm";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb, schema } from "@/db";
import { TitleEditor, type EditorData } from "@/components/admin/title-editor";
import { requireAdmin } from "@/lib/auth/session";
import { adminSubtitles } from "@/lib/subtitle-store";

export default function TitleEditorPage(props: PageProps<"/b62125458/titles/[id]">) {
  return (
    <Suspense fallback={<p className="text-white/50">Loading…</p>}>
      <Editor params={props.params} />
    </Suspense>
  );
}

async function Editor({ params }: { params: PageProps<"/b62125458/titles/[id]">["params"] }) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const db = getDb();
  const { titles, videoAssets, uploads, auditLog } = schema;
  const [t] = await db.select().from(titles).where(eq(titles.id, id)).limit(1);
  if (!t) notFound();
  const assets = await db
    .select()
    .from(videoAssets)
    .where(and(eq(videoAssets.titleId, id), ne(videoAssets.status, "deleted")))
    .orderBy(desc(videoAssets.createdAt));
  const [open] = await db
    .select({ upload: uploads })
    .from(uploads)
    .innerJoin(videoAssets, eq(videoAssets.id, uploads.assetId))
    .where(and(eq(videoAssets.titleId, id), eq(uploads.status, "in_progress")))
    .orderBy(desc(uploads.createdAt))
    .limit(1);
  const history = await db.select().from(auditLog).where(eq(auditLog.titleId, id)).orderBy(desc(auditLog.createdAt)).limit(15);

  const data: EditorData = {
    id: t.id,
    tmdbId: t.tmdbId,
    slug: t.slug,
    title: t.title,
    originalTitle: t.originalTitle,
    year: t.releaseDate?.slice(0, 4) ?? null,
    overview: t.overview,
    posterPath: t.posterPath,
    status: t.status,
    errorReason: t.errorReason,
    overrides: t.overrides,
    licenseConfirmed: t.licenseConfirmed,
    licenseNote: t.licenseNote,
    youtubeId: t.youtubeId,
    subtitles: await adminSubtitles(t.id),
    tmdbFetchedAt: t.tmdbFetchedAt?.toISOString() ?? null,
    hasTmdbData: !!t.tmdbData,
    assets: assets.map((a) => ({
      id: a.id,
      status: a.status,
      isActive: a.isActive,
      sizeBytes: a.sizeBytes,
      durationSeconds: a.durationSeconds,
      width: a.width,
      height: a.height,
      videoCodec: a.videoCodec,
      audioCodec: a.audioCodec,
      faststart: a.faststart,
      sha256: a.sha256,
      report: a.report,
      createdAt: a.createdAt.toISOString(),
    })),
    openUpload: open
      ? { id: open.upload.id, fileName: open.upload.fileName, fileSize: open.upload.fileSize, done: open.upload.parts.length, total: open.upload.totalParts }
      : null,
    history: history.map((h) => ({ action: h.action, at: h.createdAt.toISOString() })),
  };
  return <TitleEditor data={data} />;
}
