import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { tmdbFetch, TmdbError } from "./tmdb";

// Public catalogue: everything TMDB knows (movies + TV), cached on our server so pages are fast
// and TMDB is called rarely. Whether a title can be *watched* is decided by app/_data/films.json.

export type Kind = "movie" | "tv";

export type MediaCard = {
  kind: Kind;
  id: number;
  title: string;
  year: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  rating: number | null;
  overview: string;
};

type RawItem = {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  overview?: string;
  adult?: boolean;
};

const EN = { language: "en-US" };

function card(r: RawItem, fallback: Kind): MediaCard | null {
  const kind = r.media_type === "movie" || r.media_type === "tv" ? r.media_type : fallback;
  if (r.media_type === "person" || r.adult) return null;
  return {
    kind,
    id: r.id,
    title: r.title ?? r.name ?? "Untitled",
    year: (r.release_date || r.first_air_date || "").slice(0, 4) || null,
    posterPath: r.poster_path ?? null,
    backdropPath: r.backdrop_path ?? null,
    rating: r.vote_average ? Math.round(r.vote_average * 10) / 10 : null,
    overview: r.overview ?? "",
  };
}

const cards = (items: RawItem[], kind: Kind) => items.map((r) => card(r, kind)).filter((c): c is MediaCard => !!c && !!c.posterPath);

async function list(path: string, kind: Kind, params: Record<string, string> = {}) {
  "use cache";
  cacheTag("tmdb");
  cacheLife("hours");
  try {
    const r = await tmdbFetch<{ results: RawItem[]; total_pages?: number; total_results?: number }>(path, { ...EN, ...params });
    return { items: cards(r.results ?? [], kind), totalPages: Math.min(r.total_pages ?? 1, 500), total: r.total_results ?? 0 };
  } catch {
    return { items: [], totalPages: 0, total: 0 }; // one failing row shouldn't break the page
  }
}

export type Row = { key: string; heading: string; href?: string; items: MediaCard[]; style?: "poster" | "wide" | "top10" };

export const ANIME = { with_genres: "16", with_original_language: "ja" };

export async function homeRows(): Promise<Row[]> {
  "use cache";
  cacheTag("tmdb");
  cacheLife("hours");
  const defs: [string, string, string, Kind, Record<string, string>?, Row["style"]?, string?][] = [
    ["trending", "Trending now", "/trending/all/day", "movie", {}, "wide"],
    ["top10tv", "Top 10 TV shows today", "/trending/tv/day", "tv", {}, "top10"],
    ["popular-movies", "Popular movies", "/movie/popular", "movie", {}, "poster", "/movies?sort=popularity.desc"],
    ["now-playing", "New in cinemas", "/movie/now_playing", "movie", {}, "wide"],
    ["popular-tv", "Popular TV shows", "/tv/popular", "tv", {}, "poster", "/tv?sort=popularity.desc"],
    ["anime", "Anime", "/discover/tv", "tv", { ...ANIME, sort_by: "popularity.desc" }, "poster", "/anime"],
    ["top-rated-movies", "Top rated movies", "/movie/top_rated", "movie", {}, "poster", "/movies?sort=vote_average.desc"],
    ["top10movies", "Top 10 movies today", "/trending/movie/day", "movie", {}, "top10"],
    ["anime-movies", "Anime films", "/discover/movie", "movie", { ...ANIME, sort_by: "popularity.desc" }, "wide", "/anime?type=movie"],
    ["top-rated-tv", "Top rated TV", "/tv/top_rated", "tv", {}, "poster", "/tv?sort=vote_average.desc"],
    ["action", "Action & adventure", "/discover/movie", "movie", { with_genres: "28", sort_by: "popularity.desc" }, "poster", "/movies?genre=28"],
    ["comedy", "Comedies", "/discover/movie", "movie", { with_genres: "35", sort_by: "popularity.desc" }, "poster", "/movies?genre=35"],
    ["crime-tv", "Crime TV", "/discover/tv", "tv", { with_genres: "80", sort_by: "popularity.desc" }, "wide", "/tv?genre=80"],
    ["horror", "Horror", "/discover/movie", "movie", { with_genres: "27", sort_by: "popularity.desc" }, "poster", "/movies?genre=27"],
    ["upcoming", "Coming soon", "/movie/upcoming", "movie", {}, "wide"],
    ["documentary", "Documentaries", "/discover/movie", "movie", { with_genres: "99", sort_by: "popularity.desc" }, "poster", "/movies?genre=99"],
  ];
  const rows = await Promise.all(
    defs.map(async ([key, heading, path, kind, params, style, href]) => {
      const r = await list(path, kind, params ?? {});
      const items = style === "top10" ? r.items.slice(0, 10) : r.items;
      return { key, heading, href, items, style: style ?? "poster" } satisfies Row;
    }),
  );
  return rows.filter((r) => r.items.length);
}

/** Logo paths for the streaming services, keyed by TMDB provider id. */
export async function serviceLogos(): Promise<Record<number, string>> {
  "use cache";
  cacheTag("tmdb");
  cacheLife("days");
  const all = await Promise.all((["movie", "tv"] as const).map((kind) =>
    tmdbFetch<{ results: { provider_id: number; logo_path: string }[] }>(`/watch/providers/${kind}`, { ...EN, watch_region: "US" })
      .then((r) => r.results).catch(() => [])));
  return Object.fromEntries(all.flat().map((p) => [p.provider_id, p.logo_path]));
}

export async function byService(kind: Kind, provider: number, page: number) {
  "use cache";
  cacheTag("tmdb");
  cacheLife("hours");
  return list(`/discover/${kind}`, kind, {
    with_watch_providers: String(provider), watch_region: "US", sort_by: "popularity.desc", include_adult: "false", page: String(page),
  });
}

/** A page of well-rated titles for the random picker. Callers pass only fixed, allow-listed parameters. */
export async function spinPool(kind: Kind, params: Record<string, string>) {
  "use cache";
  cacheTag("tmdb");
  cacheLife("hours");
  return list(`/discover/${kind}`, kind, { sort_by: "popularity.desc", include_adult: "false", "vote_count.gte": "100", ...params });
}

/** This year's released films, most popular first. */
export async function latestReleases(): Promise<MediaCard[]> {
  "use cache";
  cacheTag("tmdb");
  cacheLife("hours");
  const today = new Date().toISOString().slice(0, 10);
  const r = await list("/discover/movie", "movie", {
    primary_release_year: today.slice(0, 4), "primary_release_date.lte": today, with_original_language: "en",
    sort_by: "popularity.desc", include_adult: "false",
  });
  return r.items.slice(0, 12);
}

/**
 * Recent US films in English for the home carousel: at least one animated and one Marvel title among them,
 * in a different order each time the cache is rebuilt.
 */
export async function latestHollywood(): Promise<MediaCard[]> {
  "use cache";
  cacheTag("tmdb");
  cacheLife("hours");
  const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
  const recent = (days: number, extra: Record<string, string> = {}) => list("/discover/movie", "movie", {
    with_original_language: "en", with_origin_country: "US", sort_by: "popularity.desc", include_adult: "false",
    "primary_release_date.gte": day(days), "primary_release_date.lte": day(0), "vote_count.gte": "20", ...extra,
  });
  const [all, animated, marvel] = await Promise.all([recent(180), recent(365, { with_genres: "16" }), recent(540, { with_companies: "420" })]);
  const shuffle = <T,>(items: T[]) => items.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  const wide = (items: MediaCard[]) => shuffle(items.filter((m) => m.backdropPath).slice(0, 14));
  const picked = new Map<number, MediaCard>();
  for (const m of [wide(animated.items)[0], wide(marvel.items)[0], ...wide(all.items)]) {
    if (m && picked.size < 7) picked.set(m.id, m);
  }
  return shuffle([...picked.values()]);
}

export type TrailerCard = MediaCard & { videoKey: string; videoName: string; publishedAt: string };

const TRAILER_WINDOW_DAYS = 7;

/**
 * Trailers and teasers published on YouTube in the last 7 days for movies TMDB lists as upcoming,
 * in cinemas, trending or popular. Newest first, one per movie. Rebuilt daily, so the row always
 * shows "this week". About 80 small TMDB calls per rebuild.
 */
export async function newTrailers(): Promise<TrailerCard[]> {
  "use cache";
  cacheTag("tmdb");
  cacheLife("days");
  const sources = await Promise.all(
    [["/movie/upcoming", {}], ["/movie/now_playing", {}], ["/trending/movie/week", {}], ["/movie/popular", {}], ["/movie/upcoming", { page: "2" }]].map(
      ([path, params]) => list(path as string, "movie", params as Record<string, string>),
    ),
  );
  const movies = [...new Map(sources.flatMap((r) => r.items).filter((m) => m.backdropPath).map((m) => [m.id, m])).values()];
  const since = Date.now() - TRAILER_WINDOW_DAYS * 86_400_000;

  type RawVideo = { key: string; name: string; site: string; type: string; official: boolean; published_at: string };
  const found: TrailerCard[] = [];
  for (let i = 0; i < movies.length; i += 10) {
    const batch = await Promise.all(
      movies.slice(i, i + 10).map(async (m) => {
        try {
          const v = await tmdbFetch<{ results: RawVideo[] }>(`/movie/${m.id}/videos`, EN);
          const fresh = (v.results ?? [])
            .filter((x) => x.site === "YouTube" && (x.type === "Trailer" || x.type === "Teaser") && Date.parse(x.published_at) >= since)
            .sort((a, b) => Number(b.type === "Trailer") - Number(a.type === "Trailer") || Date.parse(b.published_at) - Date.parse(a.published_at));
          const pick = fresh[0];
          return pick ? { ...m, videoKey: pick.key, videoName: pick.name, publishedAt: pick.published_at } : null;
        } catch {
          return null; // one movie failing shouldn't drop the row
        }
      }),
    );
    found.push(...batch.filter((x): x is TrailerCard => !!x));
  }
  return found.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 20);
}

export type Video = { key: string; name: string; type: string; official: boolean };
export type Person = { id: number; name: string; role: string; profilePath: string | null; episodes?: number };
export type Review = { id: string; author: string; avatarPath: string | null; rating: number | null; content: string; createdAt: string; url: string };
export type SeasonSummary = { number: number; name: string; episodeCount: number; airDate: string | null; posterPath: string | null; overview: string };
export type Episode = { number: number; name: string; overview: string; airDate: string | null; runtime: number | null; stillPath: string | null; rating: number | null };

export type Detail = {
  kind: Kind;
  id: number;
  title: string;
  originalTitle: string | null;
  tagline: string | null;
  overview: string;
  year: string | null;
  date: string | null;
  endYear: string | null;
  runtime: number | null;
  rating: number | null;
  voteCount: number;
  certification: string | null;
  countries: string[];
  languages: string[];
  genres: { id: number; name: string }[];
  posterPath: string | null;
  backdropPath: string | null;
  logoPath: string | null;
  status: string | null;
  networks: { name: string; logoPath: string | null }[];
  seasons: SeasonSummary[];
  seasonCount: number;
  episodeCount: number;
  nextEpisode: { name: string; airDate: string | null; season: number; episode: number } | null;
  videos: Video[];
  trailer: Video | null;
  cast: Person[];
  crew: Person[];
  reviews: Review[];
  related: MediaCard[];
  imdbId: string | null;
  homepage: string | null;
  collection: { id: number; name: string } | null;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
function pickVideos(v: any): Video[] {
  const all: Video[] = (v?.results ?? [])
    .filter((x: any) => x.site === "YouTube")
    .map((x: any) => ({ key: x.key, name: x.name, type: x.type, official: !!x.official }));
  const rank = (x: Video) => (x.type === "Trailer" ? 0 : x.type === "Teaser" ? 1 : x.type === "Clip" ? 2 : 3) - (x.official ? 0.5 : 0);
  return all.sort((a, b) => rank(a) - rank(b));
}

function pickReviews(r: any): Review[] {
  return (r?.results ?? []).slice(0, 8).map((x: any) => ({
    id: x.id,
    author: x.author_details?.name || x.author,
    avatarPath: x.author_details?.avatar_path?.startsWith("/http") ? null : (x.author_details?.avatar_path ?? null),
    rating: x.author_details?.rating ?? null,
    content: x.content,
    createdAt: x.created_at,
    url: x.url,
  }));
}

function pickLogo(images: any) {
  const logos = images?.logos ?? [];
  return logos.find((l: any) => l.iso_639_1 === "en")?.file_path ?? logos[0]?.file_path ?? null;
}

const KEY_JOBS = ["Director", "Screenplay", "Writer", "Novel", "Original Music Composer", "Director of Photography", "Producer", "Story", "Characters", "Creator"];

function topCrew(crew: any[]): Person[] {
  const seen = new Map<number, Person>();
  for (const c of crew ?? []) {
    const job = c.job ?? c.jobs?.[0]?.job;
    if (!KEY_JOBS.includes(job)) continue;
    const prev = seen.get(c.id);
    if (prev) {
      if (!prev.role.includes(job)) prev.role += `, ${job}`;
    } else seen.set(c.id, { id: c.id, name: c.name, role: job, profilePath: c.profile_path ?? null });
  }
  return [...seen.values()].sort((a, b) => KEY_JOBS.indexOf(a.role.split(",")[0]) - KEY_JOBS.indexOf(b.role.split(",")[0])).slice(0, 12);
}

export async function getDetail(kind: Kind, id: number): Promise<Detail | null> {
  "use cache";
  cacheTag("tmdb", `tmdb:${kind}:${id}`);
  cacheLife("hours");
  const append =
    kind === "movie"
      ? "videos,credits,images,recommendations,similar,release_dates,reviews,external_ids"
      : "videos,aggregate_credits,credits,images,recommendations,similar,content_ratings,reviews,external_ids";
  let d: any;
  try {
    d = await tmdbFetch<any>(`/${kind}/${id}`, { ...EN, append_to_response: append, include_image_language: "en,null" });
  } catch (err) {
    if (err instanceof TmdbError && err.status === 404) return null;
    throw err;
  }
  if (d.adult) return null;

  const usCert =
    kind === "movie"
      ? (d.release_dates?.results ?? []).find((r: any) => r.iso_3166_1 === "US")?.release_dates?.find((x: any) => x.certification)?.certification
      : (d.content_ratings?.results ?? []).find((r: any) => r.iso_3166_1 === "US")?.rating;

  const cast: Person[] =
    kind === "tv"
      ? (d.aggregate_credits?.cast ?? []).slice(0, 30).map((c: any) => ({
          id: c.id,
          name: c.name,
          role: c.roles?.[0]?.character || "",
          profilePath: c.profile_path ?? null,
          episodes: c.total_episode_count,
        }))
      : (d.credits?.cast ?? []).slice(0, 30).map((c: any) => ({ id: c.id, name: c.name, role: c.character || "", profilePath: c.profile_path ?? null }));

  const crew = kind === "tv"
    ? [...(d.created_by ?? []).map((c: any) => ({ id: c.id, name: c.name, role: "Creator", profilePath: c.profile_path ?? null })), ...topCrew(d.aggregate_credits?.crew ?? []).filter((p) => !(d.created_by ?? []).some((c: any) => c.id === p.id))].slice(0, 12)
    : topCrew(d.credits?.crew ?? []);

  const related = cards([...(d.recommendations?.results ?? []), ...(d.similar?.results ?? [])], kind).filter(
    (c, i, a) => a.findIndex((x) => x.id === c.id && x.kind === c.kind) === i && !(c.id === id && c.kind === kind),
  );

  const seasons: SeasonSummary[] = (d.seasons ?? []).map((s: any) => ({
    number: s.season_number,
    name: s.name,
    episodeCount: s.episode_count ?? 0,
    airDate: s.air_date ?? null,
    posterPath: s.poster_path ?? null,
    overview: s.overview ?? "",
  }));
  const regular = seasons.filter((s) => s.number > 0);
  const videos = pickVideos(d.videos);
  const date = d.release_date || d.first_air_date || null;

  return {
    kind,
    id,
    title: d.title ?? d.name,
    originalTitle: (d.original_title ?? d.original_name) !== (d.title ?? d.name) ? (d.original_title ?? d.original_name) : null,
    tagline: d.tagline || null,
    overview: d.overview ?? "",
    year: date?.slice(0, 4) ?? null,
    date,
    endYear: kind === "tv" && d.last_air_date && d.status === "Ended" ? d.last_air_date.slice(0, 4) : null,
    runtime: d.runtime ?? d.episode_run_time?.[0] ?? null,
    rating: d.vote_average ? Math.round(d.vote_average * 10) / 10 : null,
    voteCount: d.vote_count ?? 0,
    certification: usCert || null,
    countries: (d.production_countries ?? []).map((c: any) => c.name).concat(kind === "tv" && !d.production_countries?.length ? (d.origin_country ?? []) : []),
    languages: (d.spoken_languages ?? []).map((l: any) => l.english_name).slice(0, 3),
    genres: d.genres ?? [],
    posterPath: d.poster_path ?? null,
    backdropPath: d.backdrop_path ?? null,
    logoPath: pickLogo(d.images),
    status: d.status ?? null,
    networks: (d.networks ?? []).slice(0, 3).map((n: any) => ({ name: n.name, logoPath: n.logo_path ?? null })),
    seasons,
    seasonCount: d.number_of_seasons ?? regular.length,
    episodeCount: d.number_of_episodes ?? regular.reduce((n, s) => n + s.episodeCount, 0),
    nextEpisode: d.next_episode_to_air
      ? { name: d.next_episode_to_air.name, airDate: d.next_episode_to_air.air_date, season: d.next_episode_to_air.season_number, episode: d.next_episode_to_air.episode_number }
      : null,
    videos,
    trailer: videos[0] ?? null,
    cast,
    crew,
    reviews: pickReviews(d.reviews),
    related: related.slice(0, 18),
    imdbId: d.external_ids?.imdb_id ?? null,
    homepage: d.homepage || null,
    collection: d.belongs_to_collection ? { id: d.belongs_to_collection.id, name: d.belongs_to_collection.name } : null,
  };
}

export async function getSeason(tvId: number, season: number): Promise<{ name: string; overview: string; episodes: Episode[] } | null> {
  "use cache";
  cacheTag("tmdb", `tmdb:tv:${tvId}`);
  cacheLife("hours");
  try {
    const s = await tmdbFetch<any>(`/tv/${tvId}/season/${season}`, EN);
    return {
      name: s.name,
      overview: s.overview ?? "",
      episodes: (s.episodes ?? []).map((e: any) => ({
        number: e.episode_number,
        name: e.name,
        overview: e.overview ?? "",
        airDate: e.air_date ?? null,
        runtime: e.runtime ?? null,
        stillPath: e.still_path ?? null,
        rating: e.vote_average ? Math.round(e.vote_average * 10) / 10 : null,
      })),
    };
  } catch {
    return null;
  }
}

export type PersonDetail = {
  id: number;
  name: string;
  biography: string;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
  knownFor: string | null;
  profilePath: string | null;
  photos: string[];
  credits: (MediaCard & { role: string })[];
};

export async function getPerson(id: number): Promise<PersonDetail | null> {
  "use cache";
  cacheTag("tmdb", `tmdb:person:${id}`);
  cacheLife("days");
  let p: any;
  try {
    p = await tmdbFetch<any>(`/person/${id}`, { ...EN, append_to_response: "combined_credits,images" });
  } catch (err) {
    if (err instanceof TmdbError && err.status === 404) return null;
    throw err;
  }
  if (p.adult) return null;
  const raw = [...(p.combined_credits?.cast ?? []), ...(p.combined_credits?.crew ?? [])];
  const credits = new Map<string, MediaCard & { role: string; pop: number }>();
  for (const r of raw) {
    // Guest spots on talk/news/reality shows bury the real filmography.
    if ((r.genre_ids ?? []).some((g: number) => [10767, 10763, 10764].includes(g))) continue;
    const c = card(r, r.media_type === "tv" ? "tv" : "movie");
    if (!c || !c.posterPath) continue;
    const k = `${c.kind}:${c.id}`;
    const role = r.character || r.job || "";
    const prev = credits.get(k);
    if (prev) {
      if (role && !prev.role.includes(role)) prev.role += `, ${role}`;
    } else credits.set(k, { ...c, role, pop: (r.vote_count ?? 0) + (r.popularity ?? 0) * 10 });
  }
  return {
    id: p.id,
    name: p.name,
    biography: p.biography ?? "",
    birthday: p.birthday ?? null,
    deathday: p.deathday ?? null,
    placeOfBirth: p.place_of_birth ?? null,
    knownFor: p.known_for_department ?? null,
    profilePath: p.profile_path ?? null,
    photos: (p.images?.profiles ?? []).slice(0, 8).map((i: any) => i.file_path),
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    credits: [...credits.values()].sort((a, b) => b.pop - a.pop).slice(0, 60).map(({ pop, ...c }) => c),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export const SORTS: Record<string, string> = {
  "popularity.desc": "Most popular",
  "vote_average.desc": "Top rated",
  "primary_release_date.desc": "Newest",
  "revenue.desc": "Box office",
};
export const TV_SORTS: Record<string, string> = {
  "popularity.desc": "Most popular",
  "vote_average.desc": "Top rated",
  "first_air_date.desc": "Newest",
};

export async function discover(kind: Kind, f: { genre?: number; year?: number; sort: string; page: number; anime?: boolean }) {
  "use cache";
  cacheTag("tmdb");
  cacheLife("hours");
  const params: Record<string, string> = { sort_by: f.sort, page: String(f.page), include_adult: "false" };
  if (f.sort.startsWith("vote_average")) params["vote_count.gte"] = kind === "movie" ? "300" : "150";
  if (f.genre) params.with_genres = String(f.genre);
  if (f.anime) Object.assign(params, ANIME, f.genre ? { with_genres: `16,${f.genre}` } : {});
  if (f.year) params[kind === "movie" ? "primary_release_year" : "first_air_date_year"] = String(f.year);
  if (f.sort.endsWith("date.desc")) params[kind === "movie" ? "primary_release_date.lte" : "first_air_date.lte"] = new Date().toISOString().slice(0, 10);
  return list(`/discover/${kind}`, kind, params);
}

export async function genres(kind: Kind) {
  "use cache";
  cacheTag("tmdb");
  cacheLife("days");
  try {
    return (await tmdbFetch<{ genres: { id: number; name: string }[] }>(`/genre/${kind}/list`, EN)).genres;
  } catch {
    return [];
  }
}

export type PersonHit = { id: number; name: string; profilePath: string | null; knownFor: string };

export async function searchAll(q: string, page: number) {
  "use cache";
  cacheTag("tmdb");
  cacheLife("hours");
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const r = await tmdbFetch<{ results: any[]; total_pages: number; total_results: number }>("/search/multi", { ...EN, query: q, page: String(page), include_adult: "false" });
  const people: PersonHit[] = r.results
    .filter((x) => x.media_type === "person" && !x.adult)
    .map((x) => ({ id: x.id, name: x.name, profilePath: x.profile_path ?? null, knownFor: (x.known_for ?? []).map((k: any) => k.title ?? k.name).slice(0, 2).join(", ") }));
  /* eslint-enable @typescript-eslint/no-explicit-any */
  return { items: cards(r.results, "movie"), people, totalPages: Math.min(r.total_pages, 500), total: r.total_results };
}
