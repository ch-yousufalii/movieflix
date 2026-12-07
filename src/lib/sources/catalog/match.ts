// Identifier matching rules (docs/media-sources-architecture.md §3). Pure, unit tested.
// Only identifiers merge records. A similar title only ever produces suggestions for the admin.
import type { ExternalIds, MatchCandidate } from "@/db/schema";

export type CatalogKind = "movie" | "tv";

export function catalogKindOf(itemKind: string): CatalogKind | null {
  return itemKind === "movie" ? "movie" : itemKind === "series" ? "tv" : null;
}

/** Which identifier to resolve, strongest first: TMDB, then IMDb, then TVDB. */
export function matchPlan(ids: ExternalIds, kind: CatalogKind): { by: "tmdb"; tmdbId: number } | { by: "imdb"; imdb: string } | { by: "tvdb"; tvdb: number } | { by: "none" } {
  if (ids.tmdb && Number.isInteger(ids.tmdb) && ids.tmdb > 0) return { by: "tmdb", tmdbId: ids.tmdb };
  if (ids.imdb && /^tt\d{5,10}$/.test(ids.imdb)) return { by: "imdb", imdb: ids.imdb };
  if (kind === "tv" && ids.tvdb && ids.tvdb > 0) return { by: "tvdb", tvdb: ids.tvdb };
  return { by: "none" };
}

/** A /find result counts only when it names exactly one title of the right kind. */
export function pickFound(r: { movie_results?: { id: number }[]; tv_results?: { id: number }[] }, kind: CatalogKind): number | null {
  const list = (kind === "movie" ? r.movie_results : r.tv_results) ?? [];
  return list.length === 1 ? list[0].id : null;
}

const norm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/^(the|a|an) /, "")
    .trim();

/** Token overlap (Dice coefficient) between two titles, 0..1. */
export function titleSimilarity(a: string, b: string) {
  const x = new Set(norm(a).split(" ").filter(Boolean));
  const y = new Set(norm(b).split(" ").filter(Boolean));
  if (!x.size || !y.size) return 0;
  let common = 0;
  for (const t of x) if (y.has(t)) common++;
  return (2 * common) / (x.size + y.size);
}

/** Ranked title-search suggestions for the review queue. Never applied automatically. */
export function rankCandidates(results: { id: number; title: string; year: number | null }[], title: string, year: number | null, max = 5): (MatchCandidate & { score: number })[] {
  return results
    .map((r) => {
      let score = titleSimilarity(title, r.title);
      if (year && r.year) score *= Math.abs(year - r.year) === 0 ? 1 : Math.abs(year - r.year) === 1 ? 0.9 : 0.6;
      return { tmdbId: r.id, title: r.title, year: r.year, score: Math.round(score * 100) / 100 };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, max);
}
