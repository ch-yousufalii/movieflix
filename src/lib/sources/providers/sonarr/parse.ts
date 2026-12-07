// Sonarr v3/v4 API → SourceItemInput. Pure, unit tested with recorded responses.
import type { SourceItemInput } from "../../core/types";

export type SonarrSeason = { seasonNumber: number; monitored?: boolean; statistics?: { episodeFileCount?: number; episodeCount?: number; totalEpisodeCount?: number; sizeOnDisk?: number } };
export type SonarrSeries = {
  id: number;
  title: string;
  titleSlug?: string;
  year?: number;
  tvdbId?: number;
  tmdbId?: number;
  imdbId?: string;
  overview?: string;
  genres?: string[];
  network?: string;
  status?: string;
  monitored?: boolean;
  seasons?: SonarrSeason[];
  statistics?: { episodeFileCount?: number; episodeCount?: number; sizeOnDisk?: number };
};
export type SonarrEpisode = {
  id: number;
  seriesId: number;
  seasonNumber: number;
  episodeNumber: number;
  title?: string;
  airDateUtc?: string;
  overview?: string;
  hasFile?: boolean;
  monitored?: boolean;
  episodeFile?: { size?: number; quality?: { quality?: { name?: string } }; mediaInfo?: { videoCodec?: string; audioCodec?: string; resolution?: string } };
};

export const seriesExt = (id: number) => `series:${id}`;
export const seasonExt = (seriesId: number, n: number) => `season:${seriesId}:${n}`;
export const episodeExt = (id: number) => `episode:${id}`;

export function seriesToItems(s: SonarrSeries): SourceItemInput[] {
  const series: SourceItemInput = {
    externalId: seriesExt(s.id),
    kind: "series",
    title: s.title,
    year: s.year || null,
    externalIds: {
      ...(s.tmdbId ? { tmdb: s.tmdbId } : {}),
      ...(s.imdbId && /^tt\d+$/.test(s.imdbId) ? { imdb: s.imdbId } : {}),
      ...(s.tvdbId ? { tvdb: s.tvdbId } : {}),
    },
    metadata: { titleSlug: s.titleSlug ?? null, overview: s.overview ?? null, genres: s.genres ?? [], network: s.network ?? null, status: s.status ?? null, statistics: s.statistics ?? null },
    mediaInfo: s.statistics?.sizeOnDisk ? { sizeBytes: s.statistics.sizeOnDisk } : null,
    hasMedia: false, // files belong to episodes
    monitored: s.monitored ?? null,
  };
  const seasons = (s.seasons ?? []).map<SourceItemInput>((se) => ({
    externalId: seasonExt(s.id, se.seasonNumber),
    kind: "season",
    parentExternalId: series.externalId,
    title: se.seasonNumber === 0 ? "Specials" : `Season ${se.seasonNumber}`,
    seasonNumber: se.seasonNumber,
    externalIds: {},
    metadata: { statistics: se.statistics ?? null },
    hasMedia: false,
    monitored: se.monitored ?? null,
  }));
  return [series, ...seasons];
}

export function episodeToItem(e: SonarrEpisode): SourceItemInput {
  const res = e.episodeFile?.mediaInfo?.resolution?.split("x").map(Number);
  return {
    externalId: episodeExt(e.id),
    kind: "episode",
    parentExternalId: seasonExt(e.seriesId, e.seasonNumber),
    title: e.title || `Episode ${e.episodeNumber}`,
    year: e.airDateUtc ? Number(e.airDateUtc.slice(0, 4)) : null,
    seasonNumber: e.seasonNumber,
    episodeNumber: e.episodeNumber,
    externalIds: {},
    metadata: { airDateUtc: e.airDateUtc ?? null, overview: e.overview ?? null },
    mediaInfo: e.episodeFile
      ? { sizeBytes: e.episodeFile.size, quality: e.episodeFile.quality?.quality?.name, videoCodec: e.episodeFile.mediaInfo?.videoCodec, audioCodec: e.episodeFile.mediaInfo?.audioCodec, width: res?.[0] || undefined, height: res?.[1] || undefined }
      : null,
    hasMedia: !!e.hasFile,
    monitored: e.monitored ?? null,
  };
}
