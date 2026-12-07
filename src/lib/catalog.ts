import "server-only";
import { and, eq, inArray, lt, or, isNull } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import { getDb, schema } from "@/db";
import { audit } from "./audit";
import { clearPublishedIndex } from "./published-index";
import { slugify } from "./site";
import { getGenres, getMovie, type TmdbMovie } from "./tmdb";

const { titles, genres, titleGenres } = schema;

export const TAG_TITLES = "titles";
export const titleTag = (id: number) => `title:${id}`;

/** Expire public caches now so unpublishing takes effect on the next request. */
export function invalidateTitle(id?: number) {
  clearPublishedIndex();
  revalidateTag(TAG_TITLES, { expire: 0 }); // also refreshes the Watch buttons on catalogue pages
  if (id) revalidateTag(titleTag(id), { expire: 0 });
}

async function ensureGenres(ids: number[]) {
  const db = getDb();
  if (!ids.length) return;
  const known = await db.select({ id: genres.id }).from(genres).where(inArray(genres.id, ids));
  if (known.length === ids.length) return;
  const all = await getGenres();
  if (all.length) await db.insert(genres).values(all).onConflictDoUpdate({ target: genres.id, set: { name: genres.name } });
}

function columnsFrom(m: TmdbMovie) {
  return {
    title: m.title,
    originalTitle: m.original_title,
    overview: m.overview ?? null,
    releaseDate: m.release_date || null,
    runtime: m.runtime ?? null,
    voteAverage: m.vote_average ?? null,
    popularity: m.popularity ?? null,
    posterPath: m.poster_path ?? null,
    backdropPath: m.backdrop_path ?? null,
    tmdbData: m,
    tmdbFetchedAt: new Date(),
  };
}

async function syncGenres(titleId: number, m: TmdbMovie) {
  const ids = (m.genres ?? []).map((g) => g.id);
  await ensureGenres(ids);
  const db = getDb();
  await db.delete(titleGenres).where(eq(titleGenres.titleId, titleId));
  if (ids.length) await db.insert(titleGenres).values(ids.map((genreId) => ({ titleId, genreId })));
}

async function uniqueSlug(base: string, tmdbId: number) {
  const db = getDb();
  const [clash] = await db.select({ id: titles.id }).from(titles).where(eq(titles.slug, base)).limit(1);
  return clash ? `${base}-${tmdbId}` : base;
}

/** Creates a draft from a TMDB id (or returns the existing one). Pulls the full record. */
export async function createTitleFromTmdb(tmdbId: number) {
  const db = getDb();
  const [existing] = await db.select().from(titles).where(eq(titles.tmdbId, tmdbId)).limit(1);
  if (existing) return { title: existing, created: false };

  const m = await getMovie(tmdbId);
  const year = m.release_date?.slice(0, 4);
  const slug = await uniqueSlug(slugify(`${m.title}${year ? ` ${year}` : ""}`), tmdbId);
  const [row] = await db
    .insert(titles)
    .values({ tmdbId, slug, ...columnsFrom(m) })
    .onConflictDoNothing({ target: titles.tmdbId })
    .returning();
  if (!row) {
    const [again] = await db.select().from(titles).where(eq(titles.tmdbId, tmdbId)).limit(1);
    return { title: again, created: false };
  }
  await syncGenres(row.id, m);
  await audit("title_created", { tmdbId }, row.id);
  return { title: row, created: true };
}

export async function refreshTitleFromTmdb(id: number) {
  const db = getDb();
  const [t] = await db.select().from(titles).where(eq(titles.id, id)).limit(1);
  if (!t) return null;
  const m = await getMovie(t.tmdbId);
  const [row] = await db.update(titles).set(columnsFrom(m)).where(eq(titles.id, id)).returning();
  await syncGenres(id, m);
  invalidateTitle(id);
  return row;
}

export async function staleTitleIds(olderThanDays: number, limit: number) {
  const cutoff = new Date(Date.now() - olderThanDays * 86_400_000);
  const rows = await getDb()
    .select({ id: titles.id })
    .from(titles)
    .where(or(isNull(titles.tmdbFetchedAt), lt(titles.tmdbFetchedAt, cutoff)))
    .orderBy(titles.tmdbFetchedAt)
    .limit(limit);
  return rows.map((r) => r.id);
}

export async function setTitleStatus(id: number, status: (typeof schema.titleStatus.enumValues)[number], extra: Partial<typeof titles.$inferInsert> = {}) {
  await getDb().update(titles).set({ status, ...extra }).where(eq(titles.id, id));
  invalidateTitle(id);
}

export async function activeAsset(titleId: number) {
  const [a] = await getDb()
    .select()
    .from(schema.videoAssets)
    .where(and(eq(schema.videoAssets.titleId, titleId), eq(schema.videoAssets.isActive, true)))
    .limit(1);
  return a ?? null;
}
