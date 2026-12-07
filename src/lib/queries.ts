import "server-only";
import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { getDb, schema } from "@/db";
import { TAG_TITLES, titleTag } from "./catalog";
import { pickCertification, pickDirector, pickLogo, pickTrailer, type TmdbMovie } from "./tmdb";

const { titles, genres, titleGenres } = schema;
const published = eq(titles.status, "published");

export type Card = {
  id: number;
  slug: string;
  title: string;
  originalTitle: string | null;
  year: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  voteAverage: number | null;
  overview: string | null;
};

const cardCols = {
  id: titles.id,
  slug: titles.slug,
  title: sql<string>`coalesce(${titles.overrides}->>'title', ${titles.title})`,
  originalTitle: titles.originalTitle,
  releaseDate: titles.releaseDate,
  posterPath: sql<string | null>`coalesce(${titles.overrides}->>'posterPath', ${titles.posterPath})`,
  backdropPath: titles.backdropPath,
  voteAverage: titles.voteAverage,
  overview: sql<string | null>`coalesce(${titles.overrides}->>'overview', ${titles.overview})`,
};

type CardRow = { [K in keyof typeof cardCols]: unknown } & { releaseDate: string | null };
const toCard = (r: CardRow): Card => ({
  id: r.id as number,
  slug: r.slug as string,
  title: r.title as string,
  originalTitle: r.originalTitle as string | null,
  year: r.releaseDate?.slice(0, 4) ?? null,
  posterPath: r.posterPath as string | null,
  backdropPath: r.backdropPath as string | null,
  voteAverage: r.voteAverage as number | null,
  overview: r.overview as string | null,
});

async function cards(where: SQL | undefined, order: SQL[], limit: number, offset = 0) {
  const rows = await getDb()
    .select(cardCols)
    .from(titles)
    .where(where ? and(published, where) : published)
    .orderBy(...order)
    .limit(limit)
    .offset(offset);
  return rows.map(toCard);
}

export type TitleDetail = Card & {
  tmdbId: number;
  /** Set when the title plays an embedded YouTube video instead of an uploaded file. */
  youtubeId: string | null;
  mediaType: "movie";
  tagline: string | null;
  runtime: number | null;
  releaseDate: string | null;
  genres: { id: number; name: string }[];
  cast: { id: number; name: string; character?: string; profilePath: string | null }[];
  director: string | null;
  trailerKey: string | null;
  certification: string | null;
  logoPath: string | null;
  imdbId: string | null;
  similar: Card[];
  collection: { name: string; titles: Card[] } | null;
};

export async function getPublishedTitle(id: number): Promise<TitleDetail | null> {
  "use cache";
  cacheTag(TAG_TITLES, titleTag(id));
  cacheLife("hours");
  const db = getDb();
  const [row] = await db
    .select({ ...cardCols, tagline: sql<string | null>`${titles.tmdbData}->>'tagline'`, runtime: titles.runtime, tmdbData: titles.tmdbData, tmdbId: titles.tmdbId, youtubeId: titles.youtubeId })
    .from(titles)
    .where(and(eq(titles.id, id), published))
    .limit(1);
  if (!row) return null;
  const m = (row.tmdbData ?? {}) as TmdbMovie;

  const g = await db
    .select({ id: genres.id, name: genres.name })
    .from(titleGenres)
    .innerJoin(genres, eq(genres.id, titleGenres.genreId))
    .where(eq(titleGenres.titleId, id));

  // Similar titles, limited to ones we host so no link dead-ends.
  const relatedIds = [...new Set([...(m.similar?.results ?? []), ...(m.recommendations?.results ?? [])].map((r) => r.id))].filter((x) => x !== row.tmdbId);
  const similar = relatedIds.length ? await cards(inArray(titles.tmdbId, relatedIds.slice(0, 100)), [desc(titles.popularity)], 12) : [];

  let collection: TitleDetail["collection"] = null;
  if (m.belongs_to_collection) {
    const parts = await cards(
      sql`(${titles.tmdbData}->'belongs_to_collection'->>'id')::int = ${m.belongs_to_collection.id} and ${titles.id} <> ${id}`,
      [asc(titles.releaseDate)],
      12,
    );
    if (parts.length) collection = { name: m.belongs_to_collection.name, titles: parts };
  }

  return {
    ...toCard(row),
    tmdbId: row.tmdbId,
    youtubeId: row.youtubeId,
    mediaType: "movie",
    tagline: row.tagline || null,
    runtime: row.runtime,
    releaseDate: row.releaseDate,
    genres: g,
    cast: (m.credits?.cast ?? [])
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .slice(0, 12)
      .map((c) => ({ id: c.id, name: c.name, character: c.character, profilePath: c.profile_path ?? null })),
    director: pickDirector(m),
    trailerKey: pickTrailer(m),
    certification: pickCertification(m),
    logoPath: pickLogo(m),
    imdbId: m.external_ids?.imdb_id ?? null,
    similar,
    collection,
  };
}

export async function sitemapEntries() {
  "use cache";
  cacheTag(TAG_TITLES);
  try {
    const rows = await getDb().select({ id: titles.id, tmdbId: titles.tmdbId, mediaType: titles.mediaType, updatedAt: titles.updatedAt }).from(titles).where(published);
    cacheLife("hours");
    return rows;
  } catch (err) {
    // Same reasoning as streamable() in catalogue.ts: degrade, don't fail the build or request.
    console.error("[db] sitemap entries failed:", err instanceof Error ? err.message : err);
    cacheLife("minutes");
    return [];
  }
}
