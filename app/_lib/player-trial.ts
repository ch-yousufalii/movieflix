import movies from "@/_data/player-trial.json";
import type { Embed } from "@/_components/embedded-title";

const trialIds = new Set(movies.map(movie => movie.id));

export function trialSources(kind: "movie" | "tv", id: number, title: string): Embed[] {
  if (kind !== "movie" || !trialIds.has(id)) return [];
  const servers = [
    { provider: "VidRock", url: "https://vidrock.to/movie/" + id },
    { provider: "VidSrc", url: "https://vidsrc.sh/embed/movie/" + id },
  ];
  // VidRock reported this edition of Ray Gunn as unavailable during testing.
  if (id === 940009) servers.reverse();
  return servers.map(server => ({
    ...server, id, kind, title, trial: true, path: "/movies/" + id + "/" + server.provider,
  }));
}
