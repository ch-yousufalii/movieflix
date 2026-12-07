// Jellyfin → SourceItemInput. Pure, unit tested with recorded responses.
import type { ExternalIds, MediaInfo } from "@/db/schema";
import type { ItemKind, SourceItemInput } from "../../core/types";

export type JfStream = { Type?: string; Codec?: string; Width?: number; Height?: number };
export type JfMediaSource = { Container?: string; Size?: number; RunTimeTicks?: number; MediaStreams?: JfStream[] };
export type JfItem = {
  Id: string;
  Name: string;
  Type: string;
  ProductionYear?: number;
  PremiereDate?: string;
  Overview?: string;
  Genres?: string[];
  ProviderIds?: Record<string, string>;
  SeriesId?: string;
  SeasonId?: string;
  ParentId?: string;
  IndexNumber?: number;
  ParentIndexNumber?: number;
  LocationType?: string;
  MediaSources?: JfMediaSource[];
  RunTimeTicks?: number;
  Status?: string;
};

const KIND: Record<string, ItemKind> = { Movie: "movie", Series: "series", Season: "season", Episode: "episode" };

/** Provider ids as Jellyfin reports them (keys vary in case between versions). */
export function externalIdsOf(p: Record<string, string> = {}): ExternalIds {
  const get = (k: string) => Object.entries(p).find(([key]) => key.toLowerCase() === k)?.[1];
  const tmdb = Number(get("tmdb"));
  const tvdb = Number(get("tvdb"));
  const imdb = get("imdb");
  return { ...(tmdb > 0 ? { tmdb } : {}), ...(imdb && /^tt\d+$/.test(imdb) ? { imdb } : {}), ...(tvdb > 0 ? { tvdb } : {}) };
}

export function mediaInfoOf(it: JfItem): MediaInfo | null {
  const src = it.MediaSources?.[0];
  if (!src) return null;
  const video = src.MediaStreams?.find((s) => s.Type === "Video");
  const audio = src.MediaStreams?.find((s) => s.Type === "Audio");
  const ticks = src.RunTimeTicks ?? it.RunTimeTicks;
  return {
    container: src.Container,
    sizeBytes: src.Size,
    videoCodec: video?.Codec,
    audioCodec: audio?.Codec,
    width: video?.Width,
    height: video?.Height,
    durationSeconds: ticks ? Math.round(ticks / 1e7) : undefined,
  };
}

export function jfToItem(it: JfItem): SourceItemInput | null {
  const kind = KIND[it.Type];
  if (!kind) return null;
  const parent = kind === "season" ? it.SeriesId ?? it.ParentId : kind === "episode" ? it.SeasonId ?? it.SeriesId : null;
  const hasFile = (it.MediaSources?.length ?? 0) > 0 && it.LocationType !== "Virtual";
  return {
    externalId: it.Id,
    kind,
    parentExternalId: parent ?? null,
    title: it.Name,
    year: it.ProductionYear ?? (it.PremiereDate ? Number(it.PremiereDate.slice(0, 4)) : null),
    seasonNumber: kind === "season" ? it.IndexNumber ?? null : kind === "episode" ? it.ParentIndexNumber ?? null : null,
    episodeNumber: kind === "episode" ? it.IndexNumber ?? null : null,
    // Seasons and episodes carry the episode's own ids; only movies and series are matched to TMDB.
    externalIds: kind === "movie" || kind === "series" ? externalIdsOf(it.ProviderIds) : {},
    metadata: { overview: it.Overview ?? null, genres: it.Genres ?? [], status: it.Status ?? null, providerIds: it.ProviderIds ?? {} },
    mediaInfo: kind === "movie" || kind === "episode" ? mediaInfoOf(it) : null,
    hasMedia: kind === "movie" || kind === "episode" ? hasFile : false,
  };
}
