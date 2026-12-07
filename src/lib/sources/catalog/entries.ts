import "server-only";
import { and, asc, eq, inArray, isNull, lt, notInArray, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { MatchCandidate } from "@/db/schema";
import { errMessage, log } from "@/lib/log";
import { findByExternalId, getCatalogRecord, searchMovies, searchTv, type TmdbCatalogRecord } from "@/lib/tmdb";
import { catalogKindOf, matchPlan, pickFound, rankCandidates, type CatalogKind } from "./match";

const { catalogEntries, sourceItems } = schema;

/** Finds or creates the catalogue entry for a TMDB id. Unique on (kind, tmdb_id), so concurrent syncs can't duplicate it. */
export async function entryFor(kind: CatalogKind, tmdbId: number, fallback: { title: string; year: number | null; imdb?: string; tvdb?: number }) {
  const db = getDb();
  const [found] = await db.select({ id: catalogEntries.id }).from(catalogEntries).where(and(eq(catalogEntries.kind, kind), eq(catalogEntries.tmdbId, tmdbId))).limit(1);
  if (found) return found.id;
  const [row] = await db
    .insert(catalogEntries)
    .values({ kind, tmdbId, title: fallback.title, year: fallback.year, imdbId: fallback.imdb ?? null, tvdbId: fallback.tvdb ?? null })
    .onConflictDoNothing()
    .returning({ id: catalogEntries.id });
  if (row) return row.id;
  const [again] = await db.select({ id: catalogEntries.id }).from(catalogEntries).where(and(eq(catalogEntries.kind, kind), eq(catalogEntries.tmdbId, tmdbId))).limit(1);
  return again.id;
}

type Item = typeof sourceItems.$inferSelect;
export type MatchOutcome = "matched" | "needs_review" | "unmatched" | "failed";

/** Matches one movie/series item. Identifiers only; title search produces suggestions, never a merge. */
export async function matchItem(item: Item, findCache = new Map<string, number | null>()): Promise<MatchOutcome> {
  const kind = catalogKindOf(item.kind);
  if (!kind) return "unmatched";
  const db = getDb();
  const plan = matchPlan(item.externalIds, kind);
  let tmdbId: number | null = null;
  try {
    if (plan.by === "tmdb") tmdbId = plan.tmdbId;
    else if (plan.by === "imdb" || plan.by === "tvdb") {
      const k = `${kind}:${plan.by}:${plan.by === "imdb" ? plan.imdb : plan.tvdb}`;
      if (!findCache.has(k)) {
        const r = await findByExternalId(plan.by === "imdb" ? plan.imdb : String(plan.tvdb), plan.by === "imdb" ? "imdb_id" : "tvdb_id");
        findCache.set(k, pickFound(r, kind));
      }
      tmdbId = findCache.get(k)!;
    }
    if (tmdbId) {
      const entryId = await entryFor(kind, tmdbId, { title: item.title, year: item.year, imdb: item.externalIds.imdb, tvdb: item.externalIds.tvdb });
      await db.update(sourceItems).set({ catalogEntryId: entryId, matchStatus: "matched", matchCandidates: null }).where(eq(sourceItems.id, item.id));
      return "matched";
    }
    // No usable identifier: suggest by title + year for the admin to confirm.
    const results =
      kind === "movie"
        ? (await searchMovies(item.title, item.year ?? undefined)).map((r) => ({ id: r.id, title: r.title, year: r.release_date ? Number(r.release_date.slice(0, 4)) : null }))
        : (await searchTv(item.title, item.year ?? undefined)).map((r) => ({ id: r.id, title: r.name, year: r.first_air_date ? Number(r.first_air_date.slice(0, 4)) : null }));
    const candidates: MatchCandidate[] = rankCandidates(results, item.title, item.year);
    await db.update(sourceItems).set({ matchStatus: candidates.length ? "needs_review" : "unmatched", matchCandidates: candidates }).where(eq(sourceItems.id, item.id));
    return candidates.length ? "needs_review" : "unmatched";
  } catch (err) {
    log.warn("source_match_failed", { itemId: item.id, error: errMessage(err) });
    return "failed";
  }
}

/** Seasons and episodes join their series' entry (same connection, via parent ids). */
export async function inheritEntries(connectionId: number) {
  const db = getDb();
  for (const kind of ["season", "episode"] as const) {
    await db.execute(sql`
      update ${sourceItems} as c
         set catalog_entry_id = p.catalog_entry_id, match_status = 'inherited'
        from ${sourceItems} as p
       where c.connection_id = ${connectionId} and p.connection_id = ${connectionId}
         and c.kind = ${kind} and c.parent_external_id = p.external_id
         and p.catalog_entry_id is not null
         and c.catalog_entry_id is distinct from p.catalog_entry_id`);
  }
}

/** Runs matching for unmatched movies/series of a connection until the deadline. */
export async function matchPending(connectionId: number, deadline: number) {
  const db = getDb();
  const counts = { matched: 0, needs_review: 0, unmatched: 0, failed: 0 };
  const cache = new Map<string, number | null>();
  const failedIds: number[] = [];
  while (Date.now() < deadline) {
    const batch = await db
      .select()
      .from(sourceItems)
      .where(and(eq(sourceItems.connectionId, connectionId), eq(sourceItems.matchStatus, "unmatched"), inArray(sourceItems.kind, ["movie", "series"]), isNull(sourceItems.removedAt), failedIds.length ? notInArray(sourceItems.id, failedIds) : undefined, sql`${sourceItems.matchCandidates} is null`))
      .orderBy(asc(sourceItems.id))
      .limit(25);
    if (!batch.length) break;
    for (const item of batch) {
      if (Date.now() >= deadline) break;
      const r = await matchItem(item, cache);
      counts[r]++;
      if (r === "failed" || r === "unmatched") failedIds.push(item.id);
    }
  }
  await inheritEntries(connectionId);
  return counts;
}

/** Admin confirms a suggestion (or any TMDB id) for an item. */
export async function confirmMatch(itemId: number, tmdbId: number) {
  const db = getDb();
  const [item] = await db.select().from(sourceItems).where(eq(sourceItems.id, itemId)).limit(1);
  const kind = item && catalogKindOf(item.kind);
  if (!item || !kind) throw new Error("Only movies and series can be matched");
  const entryId = await entryFor(kind, tmdbId, { title: item.title, year: item.year });
  // The source's own ids stay as the source reports them; the admin's choice lives in the status.
  await db.update(sourceItems).set({ catalogEntryId: entryId, matchStatus: "confirmed", matchCandidates: null }).where(eq(sourceItems.id, itemId));
  await inheritEntries(item.connectionId);
  return entryId;
}

export async function rejectMatch(itemId: number) {
  await getDb().update(sourceItems).set({ matchStatus: "rejected", catalogEntryId: null }).where(eq(sourceItems.id, itemId));
}

function columnsFrom(kind: CatalogKind, r: TmdbCatalogRecord) {
  const date = kind === "movie" ? r.release_date : r.first_air_date;
  return {
    title: (kind === "movie" ? r.title : r.name) ?? "Untitled",
    year: date ? Number(date.slice(0, 4)) : null,
    overview: r.overview ?? null,
    posterPath: r.poster_path ?? null,
    backdropPath: r.backdrop_path ?? null,
    genres: r.genres ?? [],
    imdbId: r.external_ids?.imdb_id ?? r.imdb_id ?? null,
    tvdbId: r.external_ids?.tvdb_id ?? null,
    // Keep the payload small: top-billed cast and key crew.
    tmdbData: {
      ...r,
      credits: r.credits && {
        cast: r.credits.cast.slice(0, 20),
        crew: r.credits.crew.filter((c) => ["Director", "Screenplay", "Writer", "Creator", "Executive Producer", "Original Music Composer"].includes(c.job)).slice(0, 20),
      },
    },
    tmdbFetchedAt: new Date(),
  };
}

const STALE_MS = 30 * 24 * 3600 * 1000; // same 30-day refresh as titles (PRD → TMDB integration)

/** Metadata job: fills new entries and refreshes stale ones from TMDB until the deadline. */
export async function enrichEntries(deadline: number, limit = 200) {
  const db = getDb();
  const rows = await db
    .select({ id: catalogEntries.id, kind: catalogEntries.kind, tmdbId: catalogEntries.tmdbId })
    .from(catalogEntries)
    .where(and(sql`${catalogEntries.tmdbId} is not null`, or(isNull(catalogEntries.tmdbFetchedAt), lt(catalogEntries.tmdbFetchedAt, new Date(Date.now() - STALE_MS)))))
    .orderBy(sql`${catalogEntries.tmdbFetchedAt} asc nulls first`)
    .limit(limit);
  let done = 0;
  const failed: { id: number; error: string }[] = [];
  for (const e of rows) {
    if (Date.now() >= deadline) break;
    try {
      const r = await getCatalogRecord(e.kind, e.tmdbId!);
      await db.update(catalogEntries).set(columnsFrom(e.kind, r)).where(eq(catalogEntries.id, e.id));
      done++;
    } catch (err) {
      failed.push({ id: e.id, error: errMessage(err) });
    }
  }
  return { refreshed: done, failed, remaining: rows.length - done - failed.length };
}
