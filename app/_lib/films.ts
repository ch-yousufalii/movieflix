import "server-only";
import type { MediaCard } from "./catalogue";
import films from "@/_data/films.json";

// Legacy admin catalogue: an embedded YouTube video, with the TMDB details captured when the list was
// last synced. Edit app/_data/youtube-films.json, then run pnpm sync-films to rebuild the catalogue.

export type Film = {
  tmdbId: number;
  kind: "movie" | "tv";
  youtubeId: string;
  title: string;
  year: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  rating: number | null;
  overview: string;
  runtime: number | null;
  genres: string[];
};

export const FILMS = films as Film[];

const byTmdbId = new Map(FILMS.map((f) => [f.tmdbId, f]));

export const getFilm = (tmdbId: number) => byTmdbId.get(tmdbId) ?? null;

export const watchHref = (tmdbId: number) => `/movie/${tmdbId}?watch=1`;

/** Watch links keyed by media kind and TMDB ID. */
export type WatchLinks = Readonly<Partial<Record<string, string>>>;

export const watchLinks: WatchLinks = Object.fromEntries(
  FILMS.map((film) => [`${film.kind}:${film.tmdbId}`, watchHref(film.tmdbId)]),
);

export function playableCards(): MediaCard[] {
  return FILMS.map((film) => ({
    kind: film.kind,
    id: film.tmdbId,
    title: film.title,
    year: film.year,
    posterPath: film.posterPath,
    backdropPath: film.backdropPath,
    rating: film.rating,
    overview: film.overview,
  }));
}
