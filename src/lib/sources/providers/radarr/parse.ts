// Radarr v3 API → SourceItemInput. Pure, unit tested with recorded responses.
import type { SourceItemInput } from "../../core/types";

export type RadarrMovie = {
  id: number;
  title: string;
  titleSlug?: string;
  year?: number;
  tmdbId?: number;
  imdbId?: string;
  overview?: string;
  genres?: string[];
  monitored?: boolean;
  hasFile?: boolean;
  isAvailable?: boolean;
  status?: string;
  sizeOnDisk?: number;
  runtime?: number;
  qualityProfileId?: number;
  movieFile?: {
    size?: number;
    quality?: { quality?: { name?: string; resolution?: number } };
    mediaInfo?: { videoCodec?: string; audioCodec?: string; resolution?: string; runTime?: string };
    relativePath?: string;
  };
};

export function radarrToItem(m: RadarrMovie): SourceItemInput {
  const res = m.movieFile?.mediaInfo?.resolution?.split("x").map(Number);
  return {
    externalId: String(m.id),
    kind: "movie",
    title: m.title,
    year: m.year || null,
    externalIds: { ...(m.tmdbId ? { tmdb: m.tmdbId } : {}), ...(m.imdbId && /^tt\d+$/.test(m.imdbId) ? { imdb: m.imdbId } : {}) },
    metadata: { titleSlug: m.titleSlug ?? null, overview: m.overview ?? null, genres: m.genres ?? [], status: m.status ?? null, isAvailable: m.isAvailable ?? null, qualityProfileId: m.qualityProfileId ?? null, runtime: m.runtime ?? null },
    mediaInfo: m.movieFile
      ? {
          sizeBytes: m.movieFile.size,
          quality: m.movieFile.quality?.quality?.name,
          videoCodec: m.movieFile.mediaInfo?.videoCodec,
          audioCodec: m.movieFile.mediaInfo?.audioCodec,
          width: res?.[0] || undefined,
          height: res?.[1] || undefined,
        }
      : null,
    hasMedia: !!m.hasFile,
    monitored: m.monitored ?? null,
  };
}
