import "server-only";
import { env } from "./env";
import { log } from "./log";

export type TmdbSearchResult = {
  id: number;
  title: string;
  original_title: string;
  release_date?: string;
  overview?: string;
  poster_path?: string | null;
  popularity?: number;
};

export type TmdbVideo = { key: string; site: string; type: string; official?: boolean; iso_639_1?: string };
export type TmdbCast = { id: number; name: string; character?: string; profile_path?: string | null; order?: number };
export type TmdbCrew = { id: number; name: string; job: string };

/** The subset of the full `GET /movie/{id}` record we read. The whole response is stored. */
export type TmdbMovie = {
  id: number;
  title: string;
  original_title: string;
  original_language?: string;
  tagline?: string;
  overview?: string;
  release_date?: string;
  runtime?: number | null;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  poster_path?: string | null;
  backdrop_path?: string | null;
  genres?: { id: number; name: string }[];
  belongs_to_collection?: { id: number; name: string } | null;
  videos?: { results: TmdbVideo[] };
  credits?: { cast: TmdbCast[]; crew: TmdbCrew[] };
  images?: { logos?: { file_path: string; iso_639_1?: string | null }[] };
  similar?: { results: { id: number }[] };
  recommendations?: { results: { id: number }[] };
  release_dates?: {
    results: { iso_3166_1: string; release_dates: { certification: string; type: number }[] }[];
  };
  external_ids?: { imdb_id?: string | null };
};

const APPEND = [
  "videos",
  "credits",
  "images",
  "keywords",
  "recommendations",
  "similar",
  "release_dates",
  "external_ids",
  "reviews",
  "watch/providers",
].join(",");

export class TmdbError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function tmdbFetch<T>(path: string, params: Record<string, string | undefined> = {}): Promise<T> {
  const { TMDB_READ_TOKEN, TMDB_API_KEY, TMDB_API_BASE } = env();
  if (!TMDB_READ_TOKEN && !TMDB_API_KEY) throw new Error("Missing environment variables: TMDB_API_KEY or TMDB_READ_TOKEN");
  const url = new URL(TMDB_API_BASE + path);
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
  const headers: Record<string, string> = { Accept: "application/json" };
  if (TMDB_READ_TOKEN) headers.Authorization = `Bearer ${TMDB_READ_TOKEN}`;
  else url.searchParams.set("api_key", TMDB_API_KEY!);

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return (await res.json()) as T;
    // Back off on rate limiting and transient errors.
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      const retryAfter = Number(res.headers.get("retry-after"));
      const wait = retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt;
      log.warn("tmdb_retry", { path, status: res.status, wait }); // never log the URL: it may hold the key
      await sleep(wait);
      continue;
    }
    throw new TmdbError(`TMDB ${path} failed with HTTP ${res.status}`, res.status);
  }
}

export async function searchMovies(query: string, year?: number) {
  const r = await tmdbFetch<{ results: TmdbSearchResult[] }>("/search/movie", {
    query,
    year: year ? String(year) : undefined,
    include_adult: "false",
    language: "en-US",
  });
  return r.results;
}

export function getMovie(id: number) {
  return tmdbFetch<TmdbMovie>(`/movie/${id}`, { append_to_response: APPEND, language: "en-US", include_image_language: "en,null" });
}

export async function getGenres() {
  return (await tmdbFetch<{ genres: { id: number; name: string }[] }>("/genre/movie/list", { language: "en-US" })).genres;
}

export function getCollection(id: number) {
  return tmdbFetch<{ id: number; name: string; parts: { id: number }[] }>(`/collection/${id}`);
}

/** Fields of the stored record that pages display. */
export function pickTrailer(m: TmdbMovie) {
  const vids = (m.videos?.results ?? []).filter((v) => v.site === "YouTube");
  const rank = (v: TmdbVideo) => (v.type === "Trailer" ? 0 : v.type === "Teaser" ? 1 : 2) - (v.official ? 0.5 : 0);
  return [...vids].sort((a, b) => rank(a) - rank(b))[0]?.key ?? null;
}

export function pickDirector(m: TmdbMovie) {
  return m.credits?.crew.find((c) => c.job === "Director")?.name ?? null;
}

export function pickCertification(m: TmdbMovie, country = "US") {
  const r = m.release_dates?.results.find((x) => x.iso_3166_1 === country);
  return r?.release_dates.find((d) => d.certification)?.certification ?? null;
}

export function pickLogo(m: TmdbMovie) {
  return m.images?.logos?.find((l) => l.iso_639_1 === "en")?.file_path ?? m.images?.logos?.[0]?.file_path ?? null;
}

// ─── Media sources: catalogue enrichment and identifier matching ─────────────────────────────

export type TmdbFindResult = { movie_results: { id: number; title?: string; release_date?: string }[]; tv_results: { id: number; name?: string; first_air_date?: string }[] };

/** Resolve an IMDb or TVDB id to TMDB ids (GET /find). */
export function findByExternalId(id: string, source: "imdb_id" | "tvdb_id") {
  return tmdbFetch<TmdbFindResult>(`/find/${encodeURIComponent(id)}`, { external_source: source, language: "en-US" });
}

export type TmdbTvSearchResult = { id: number; name: string; original_name: string; first_air_date?: string; overview?: string; poster_path?: string | null; popularity?: number };

export async function searchTv(query: string, year?: number) {
  const r = await tmdbFetch<{ results: TmdbTvSearchResult[] }>("/search/tv", {
    query,
    first_air_date_year: year ? String(year) : undefined,
    include_adult: "false",
    language: "en-US",
  });
  return r.results;
}

/** Light record for the unified catalogue: details, credits and external ids. */
export type TmdbCatalogRecord = {
  id: number;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  genres?: { id: number; name: string }[];
  imdb_id?: string | null;
  number_of_seasons?: number;
  credits?: { cast: TmdbCast[]; crew: TmdbCrew[] };
  /** TV only: cast and crew across every season (plain `credits` covers just the latest season). */
  aggregate_credits?: {
    cast: { id: number; name: string; profile_path?: string | null; order?: number; roles?: { character?: string }[] }[];
    crew: { id: number; name: string; jobs?: { job: string }[] }[];
  };
  created_by?: { id: number; name: string }[];
  external_ids?: { imdb_id?: string | null; tvdb_id?: number | null };
};

export async function getCatalogRecord(kind: "movie" | "tv", id: number) {
  const r = await tmdbFetch<TmdbCatalogRecord>(`/${kind}/${id}`, { append_to_response: kind === "tv" ? "aggregate_credits,external_ids" : "credits,external_ids", language: "en-US" });
  if (kind === "tv" && r.aggregate_credits) {
    const a = r.aggregate_credits;
    r.credits = {
      cast: a.cast.map((c) => ({ id: c.id, name: c.name, character: c.roles?.[0]?.character, profile_path: c.profile_path ?? null, order: c.order })),
      crew: [...(r.created_by ?? []).map((c) => ({ id: c.id, name: c.name, job: "Creator" })), ...a.crew.flatMap((c) => (c.jobs ?? []).map((j) => ({ id: c.id, name: c.name, job: j.job })))],
    };
    delete r.aggregate_credits;
  }
  return r;
}
