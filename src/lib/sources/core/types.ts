import type { ExternalIds, LicenceEvidence, MediaInfo } from "@/db/schema";

export type ProviderId = "internet_archive" | "jellyfin" | "plex" | "radarr" | "sonarr";
export type ItemKind = "movie" | "series" | "season" | "episode";

/** What a provider returns for one item. The sync runner stores it; the provider never touches the DB. */
export type SourceItemInput = {
  externalId: string;
  kind: ItemKind;
  parentExternalId?: string | null;
  title: string;
  year?: number | null;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  externalIds: ExternalIds;
  metadata: Record<string, unknown>;
  mediaInfo?: MediaInfo | null;
  hasMedia: boolean;
  monitored?: boolean | null;
  /** Licence facts the source itself states (only Internet Archive today). Never sets "verified". */
  licence?: LicenceEvidence;
};

export type ListPage = { items: SourceItemInput[]; next?: string | null };

export type HealthReport = { ok: boolean; detail: Record<string, unknown> };

/** A playback grant is a URL a browser may load directly. It must never contain a credential. */
export type PlaybackGrant = { url: string; contentType?: string; expiresAt?: number; attribution?: { text: string; href: string; licence?: string | null } };

/** Thrown when the source rejects the stored credentials (HTTP 401/403). Marks the connection auth_expired. */
export class SourceAuthError extends Error {}

export type Http = {
  json<T>(url: string, init?: { method?: string; headers?: Record<string, string>; body?: unknown }): Promise<T>;
};

export type ProviderContext<C = unknown, S = Record<string, unknown>> = {
  http: Http;
  baseUrl: string | null;
  credentials: C;
  settings: S;
  connectionId: number;
};

export type Capabilities = { media: boolean; playback: boolean; tv: boolean };

export interface Provider<C = unknown, S = Record<string, unknown>> {
  id: ProviderId;
  label: string;
  capabilities: Capabilities;
  needsBaseUrl: boolean;
  /** Form fields the admin fills in (secret ones are never echoed back). */
  fields: { name: string; label: string; secret?: boolean; optional?: boolean; help?: string }[];
  /**
   * Turns the admin's form input into stored credentials (e.g. exchanges a password for a token, so the
   * password is never stored). Throws a readable error when the server rejects it.
   */
  connect?(http: Http, baseUrl: string | null, input: Record<string, string>, connectionId: number): Promise<{ credentials: C; settings?: Partial<S> }>;
  test(ctx: ProviderContext<C, S>): Promise<HealthReport>;
  /** One page of items. `cursor` is whatever the previous page returned as `next`. */
  listItems(ctx: ProviderContext<C, S>, cursor: string | null): Promise<ListPage>;
  /** Re-check one item right before playback (still there? licence unchanged?). */
  getItem?(ctx: ProviderContext<C, S>, externalId: string): Promise<SourceItemInput | null>;
  playback?(ctx: ProviderContext<C, S>, item: SourceItemInput, playTarget: string | null): Promise<PlaybackGrant>;
  /** A link an authorised person can open in the source's own app (no credential in it). */
  openUrl?(ctx: ProviderContext<C, S>, item: { externalId: string; metadata: Record<string, unknown> }): string | null;
}
