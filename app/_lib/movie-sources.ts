import type { Embed } from "@/_components/embedded-title";

// Resolve movies on demand so newly added TMDB titles need no catalogue import.
export function movieSources(kind: "movie" | "tv", id: number, title: string): Embed[] {
  if (kind !== "movie" || !Number.isSafeInteger(id) || id < 1) return [];
  return [
    { provider: "VidSrc", url: "https://vidsrc.sh/embed/movie/" + id },
    { provider: "VidRock", url: "https://vidrock.to/movie/" + id },
  ].map(server => ({
    ...server, id, kind, title, path: "/movies/" + id + "/" + server.provider,
  }));
}
