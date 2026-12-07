import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { getDb, schema } from "@/db";
import { audit } from "./audit";
import { invalidateTitle, TAG_TITLES, titleTag } from "./catalog";
import { HttpError } from "./http";
import { LANGUAGES, languageLabel, toWebVtt } from "./subtitles";

const { subtitles, titles } = schema;
const MAX_BYTES = 1_500_000;

export type PublicSubtitle = { id: number; lang: string; label: string };

/** Adds or replaces the title's subtitle for one language. */
export async function saveSubtitle(titleId: number, lang: string, text: string) {
  if (!LANGUAGES.some(([c]) => c === lang)) throw new HttpError(400, "Pick a language from the list");
  if (new TextEncoder().encode(text).length > MAX_BYTES) throw new HttpError(413, "Subtitle file is too large (max 1.5 MB)");
  let vtt: string;
  try {
    vtt = toWebVtt(text);
  } catch (err) {
    throw new HttpError(422, err instanceof Error ? err.message : "Not a subtitle file");
  }
  const db = getDb();
  const [t] = await db.select({ id: titles.id }).from(titles).where(eq(titles.id, titleId)).limit(1);
  if (!t) throw new HttpError(404, "Title not found");
  const label = languageLabel(lang);
  const [row] = await db
    .insert(subtitles)
    .values({ titleId, lang, label, vtt })
    .onConflictDoUpdate({ target: [subtitles.titleId, subtitles.lang], set: { vtt, label, updatedAt: new Date() } })
    .returning({ id: subtitles.id });
  invalidateTitle(titleId);
  await audit("subtitle_saved", { lang, cues: vtt.split("-->").length - 1 }, titleId);
  return { id: row.id, lang, label, cues: vtt.split("-->").length - 1 };
}

export async function deleteSubtitle(id: number) {
  const [row] = await getDb().delete(subtitles).where(eq(subtitles.id, id)).returning({ titleId: subtitles.titleId, lang: subtitles.lang });
  if (!row) throw new HttpError(404, "Subtitle not found");
  invalidateTitle(row.titleId);
  await audit("subtitle_deleted", { lang: row.lang }, row.titleId);
}

/** Admin view: every subtitle of a title (size shown, text not sent). */
export async function adminSubtitles(titleId: number) {
  const rows = await getDb().select({ id: subtitles.id, lang: subtitles.lang, label: subtitles.label, vtt: subtitles.vtt }).from(subtitles).where(eq(subtitles.titleId, titleId)).orderBy(asc(subtitles.label));
  return rows.map((r) => ({ id: r.id, lang: r.lang, label: r.label, cues: r.vtt.split("-->").length - 1 }));
}

/** Tracks the player offers for a published title. */
export async function publicSubtitles(titleId: number): Promise<PublicSubtitle[]> {
  "use cache";
  cacheTag(TAG_TITLES, titleTag(titleId));
  cacheLife("hours");
  return getDb()
    .select({ id: subtitles.id, lang: subtitles.lang, label: subtitles.label })
    .from(subtitles)
    .innerJoin(titles, eq(titles.id, subtitles.titleId))
    .where(and(eq(subtitles.titleId, titleId), eq(titles.status, "published")))
    .orderBy(asc(subtitles.label));
}

/** The WebVTT text of one track, only while its title is published. */
export async function publicSubtitleVtt(id: number): Promise<string | null> {
  "use cache";
  cacheTag(TAG_TITLES);
  cacheLife("hours");
  const [row] = await getDb()
    .select({ vtt: subtitles.vtt })
    .from(subtitles)
    .innerJoin(titles, eq(titles.id, subtitles.titleId))
    .where(and(eq(subtitles.id, id), eq(titles.status, "published")))
    .limit(1);
  return row?.vtt ?? null;
}
