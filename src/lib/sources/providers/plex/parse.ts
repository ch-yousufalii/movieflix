// Plex Media Server / plex.tv JSON → SourceItemInput. Pure, unit tested with recorded responses.
import type { ExternalIds } from "@/db/schema";
import type { ItemKind, SourceItemInput } from "../../core/types";

export type PlexMeta = {
  ratingKey: string;
  type: string;
  title: string;
  year?: number;
  summary?: string;
  index?: number;
  parentIndex?: number;
  parentRatingKey?: string;
  grandparentRatingKey?: string;
  originallyAvailableAt?: string;
  Guid?: { id: string }[];
  Genre?: { tag: string }[];
  Media?: { container?: string; videoCodec?: string; audioCodec?: string; width?: number; height?: number; duration?: number; videoResolution?: string; Part?: { size?: number }[] }[];
};

export type PlexConnection = { protocol: string; address: string; port: number; uri: string; local: boolean; relay?: boolean };
export type PlexResource = { name: string; clientIdentifier: string; provides: string; owned?: boolean; accessToken?: string; productVersion?: string; connections?: PlexConnection[] };

const KIND: Record<string, ItemKind> = { movie: "movie", show: "series", season: "season", episode: "episode" };
/** Plex library search `type` numbers. */
export const PLEX_TYPE = { movie: 1, show: 2, season: 3, episode: 4 } as const;

export function plexGuids(guids: { id: string }[] = []): ExternalIds {
  const out: ExternalIds = {};
  for (const { id } of guids) {
    const [scheme, value] = id.split("://");
    if (scheme === "tmdb" && Number(value) > 0) out.tmdb = Number(value);
    else if (scheme === "imdb" && /^tt\d+$/.test(value ?? "")) out.imdb = value;
    else if (scheme === "tvdb" && Number(value) > 0) out.tvdb = Number(value);
  }
  return out;
}

export function plexToItem(m: PlexMeta): SourceItemInput | null {
  const kind = KIND[m.type];
  if (!kind) return null;
  const media = m.Media?.[0];
  const playableKind = kind === "movie" || kind === "episode";
  return {
    externalId: m.ratingKey,
    kind,
    parentExternalId: kind === "season" ? m.parentRatingKey ?? null : kind === "episode" ? m.parentRatingKey ?? null : null,
    title: m.title,
    year: m.year ?? (m.originallyAvailableAt ? Number(m.originallyAvailableAt.slice(0, 4)) : null),
    seasonNumber: kind === "season" ? m.index ?? null : kind === "episode" ? m.parentIndex ?? null : null,
    episodeNumber: kind === "episode" ? m.index ?? null : null,
    externalIds: kind === "movie" || kind === "series" ? plexGuids(m.Guid) : {},
    metadata: { overview: m.summary ?? null, genres: (m.Genre ?? []).map((g) => g.tag), guids: (m.Guid ?? []).map((g) => g.id) },
    mediaInfo:
      playableKind && media
        ? { container: media.container, videoCodec: media.videoCodec, audioCodec: media.audioCodec, width: media.width, height: media.height, durationSeconds: media.duration ? Math.round(media.duration / 1000) : undefined, sizeBytes: media.Part?.[0]?.size, quality: media.videoResolution }
        : null,
    hasMedia: playableKind && !!media?.Part?.length,
  };
}

/** Servers the account can use, with only connections a cloud server can reach (no LAN addresses). */
export function usableServers(resources: PlexResource[]) {
  return resources
    .filter((r) => r.provides.split(",").includes("server"))
    .map((r) => ({
      name: r.name,
      clientIdentifier: r.clientIdentifier,
      owned: !!r.owned,
      version: r.productVersion ?? null,
      connections: (r.connections ?? []).filter((c) => !c.local && c.protocol === "https").map((c) => ({ uri: c.uri, relay: !!c.relay })),
    }));
}
