import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { getDb, schema } from "@/db";
import { TAG_TITLES } from "@/lib/catalog";
import { errMessage, log } from "@/lib/log";
import { PROVIDERS } from "./registry";
import { VERIFIED_LICENCES } from "./playback/state";

const { sourceItems, sourceConnections, catalogEntries } = schema;

/** Providers that can play for visitors. Today: Internet Archive only (see docs). */
const PLAYABLE_PROVIDERS = Object.values(PROVIDERS).filter((p) => p.capabilities.playback && p.playback).map((p) => p.id);

const playableWhere = and(
  eq(sourceItems.playbackEnabled, true),
  eq(sourceItems.hasMedia, true),
  isNull(sourceItems.removedAt),
  inArray(sourceItems.licenceStatus, VERIFIED_LICENCES as ("verified_public_domain" | "verified_licensed")[]),
  eq(sourceConnections.enabled, true),
  inArray(sourceConnections.provider, PLAYABLE_PROVIDERS),
  inArray(sourceConnections.status, ["ok", "error"]),
);

export type SourcePlayable = {
  key: string; // `${kind}:${tmdbId}`, same keys as streamable()
  href: string;
  card: { kind: "movie" | "tv"; id: number; title: string; year: string | null; posterPath: string | null; backdropPath: string | null; rating: number | null; overview: string };
};

/** Entries with an authorised playback source. Cached with the titles tag, so every playback change invalidates it. */
export async function sourcePlayables(): Promise<SourcePlayable[]> {
  "use cache";
  cacheTag(TAG_TITLES);
  let rows;
  try {
    rows = await getDb()
      .select({ itemId: sourceItems.id, entry: catalogEntries })
      .from(sourceItems)
      .innerJoin(sourceConnections, eq(sourceConnections.id, sourceItems.connectionId))
      .innerJoin(catalogEntries, eq(catalogEntries.id, sourceItems.catalogEntryId))
      .where(and(playableWhere, eq(sourceItems.kind, "movie"), isNotNull(catalogEntries.tmdbId)))
      .orderBy(asc(sourceItems.id));
  } catch (err) {
    log.error("db_unavailable", { where: "sourcePlayables", error: errMessage(err) });
    return [];
  }
  cacheLife("hours");
  const seen = new Set<string>();
  const out: SourcePlayable[] = [];
  for (const r of rows) {
    const key = `${r.entry.kind}:${r.entry.tmdbId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      key,
      href: `/stream/${r.itemId}`,
      card: { kind: r.entry.kind, id: r.entry.tmdbId!, title: r.entry.title, year: r.entry.year ? String(r.entry.year) : null, posterPath: r.entry.posterPath, backdropPath: r.entry.backdropPath, rating: null, overview: r.entry.overview ?? "" },
    });
  }
  return out;
}

export type StreamItem = {
  id: number;
  title: string;
  year: number | null;
  overview: string | null;
  backdropPath: string | null;
  tmdbId: number | null;
  kind: "movie" | "tv" | null;
  attribution: string | null;
  sourceLicence: string | null;
  detailsUrl: string | null;
  providerLabel: string;
};

/** Public info for /stream/<id>, or null when the item isn't authorised for playback. */
export async function getStreamItem(itemId: number): Promise<StreamItem | null> {
  "use cache";
  cacheTag(TAG_TITLES);
  cacheLife("hours");
  const [r] = await getDb()
    .select({ item: sourceItems, provider: sourceConnections.provider, entry: catalogEntries })
    .from(sourceItems)
    .innerJoin(sourceConnections, eq(sourceConnections.id, sourceItems.connectionId))
    .leftJoin(catalogEntries, eq(catalogEntries.id, sourceItems.catalogEntryId))
    .where(and(playableWhere, eq(sourceItems.id, itemId)))
    .limit(1);
  if (!r) return null;
  return {
    id: r.item.id,
    title: r.entry?.title ?? r.item.title,
    year: r.entry?.year ?? r.item.year,
    overview: r.entry?.overview ?? (r.item.metadata.overview as string | null) ?? null,
    backdropPath: r.entry?.backdropPath ?? null,
    tmdbId: r.entry?.tmdbId ?? null,
    kind: r.entry?.kind ?? null,
    attribution: r.item.licenceEvidence.attribution ?? null,
    sourceLicence: r.item.licenceEvidence.sourceLicence ?? null,
    detailsUrl: (r.item.metadata.detailsUrl as string | undefined) ?? null,
    providerLabel: PROVIDERS[r.provider].label,
  };
}

export type ClassicCard = { id: number; title: string; year: number | null; image: string | null; tmdbImage: boolean; href: string };
export type ClassicsSort = "year" | "title" | "new";

/**
 * Every film with authorised playback from a media source, matched to TMDB or not (most public-domain films
 * aren't). Powers the Classics row and page. Cached with the titles tag like the Watch buttons.
 */
export async function classics(page = 1, perPage = 48, sort: ClassicsSort = "new"): Promise<{ items: ClassicCard[]; total: number }> {
  "use cache";
  cacheTag(TAG_TITLES);
  cacheLife("hours");
  const where = and(playableWhere, eq(sourceItems.kind, "movie"));
  const order = sort === "year" ? [asc(sourceItems.year), asc(sourceItems.title)] : sort === "title" ? [asc(sourceItems.title)] : [desc(sourceItems.updatedAt), asc(sourceItems.id)];
  try {
    const [rows, [{ total }]] = await Promise.all([
      getDb()
        .select({ id: sourceItems.id, title: sourceItems.title, year: sourceItems.year, metadata: sourceItems.metadata, poster: catalogEntries.posterPath, entryTitle: catalogEntries.title })
        .from(sourceItems)
        .innerJoin(sourceConnections, eq(sourceConnections.id, sourceItems.connectionId))
        .leftJoin(catalogEntries, eq(catalogEntries.id, sourceItems.catalogEntryId))
        .where(where)
        .orderBy(...order)
        .limit(perPage)
        .offset((page - 1) * perPage),
      getDb().select({ total: sql<number>`count(*)::int` }).from(sourceItems).innerJoin(sourceConnections, eq(sourceConnections.id, sourceItems.connectionId)).where(where),
    ]);
    return {
      total,
      items: rows.map((r) => ({
        id: r.id,
        title: r.entryTitle ?? r.title,
        year: r.year,
        image: r.poster ?? ((r.metadata.thumbnail as string | undefined) ?? null),
        tmdbImage: !!r.poster,
        href: `/stream/${r.id}`,
      })),
    };
  } catch (err) {
    log.error("db_unavailable", { where: "classics", error: errMessage(err) });
    return { items: [], total: 0 };
  }
}

/** Sitemap rows for media-source films: matched → their /movie page, unmatched → their /stream page. */
export async function sourceSitemapEntries(): Promise<{ path: string; updatedAt: Date }[]> {
  "use cache";
  cacheTag(TAG_TITLES);
  cacheLife("hours");
  try {
    const rows = await getDb()
      .select({ id: sourceItems.id, updatedAt: sourceItems.updatedAt, tmdbId: catalogEntries.tmdbId, kind: catalogEntries.kind })
      .from(sourceItems)
      .innerJoin(sourceConnections, eq(sourceConnections.id, sourceItems.connectionId))
      .leftJoin(catalogEntries, eq(catalogEntries.id, sourceItems.catalogEntryId))
      .where(and(playableWhere, eq(sourceItems.kind, "movie")))
      .limit(40_000);
    const seen = new Set<string>();
    return rows
      .map((r) => ({ path: r.tmdbId ? `/${r.kind}/${r.tmdbId}` : `/stream/${r.id}`, updatedAt: r.updatedAt }))
      .filter((r) => (seen.has(r.path) ? false : (seen.add(r.path), true)));
  } catch (err) {
    log.error("db_unavailable", { where: "sourceSitemapEntries", error: errMessage(err) });
    return [];
  }
}
