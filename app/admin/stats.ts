import type { Film } from "@/_lib/films";

export type Title = Pick<Film, "tmdbId" | "title" | "year" | "kind" | "rating" | "runtime" | "genres" | "posterPath"> & {youtubeId?:string};

export function summarize(films: Title[]) {
  const genres = new Map<string, number>();
  const decades = new Map<number, number>();
  let minutes = 0, timed = 0, score = 0, rated = 0;
  for (const film of films) {
    for (const genre of film.genres) genres.set(genre, (genres.get(genre) ?? 0) + 1);
    if (film.year) {
      const decade = Math.floor(Number(film.year) / 10) * 10;
      decades.set(decade, (decades.get(decade) ?? 0) + 1);
    }
    if (film.runtime && film.runtime > 0) {
      minutes += film.runtime;
      timed++;
    }
    if (film.rating && film.rating > 0) {
      score += film.rating;
      rated++;
    }
  }
  return {
    genres: [...genres].sort((a, b) => b[1] - a[1]),
    decades: [...decades].sort((a, b) => a[0] - b[0]),
    minutes, timed, rated, average: rated ? (score / rated).toFixed(1) : "—",
  };
}
