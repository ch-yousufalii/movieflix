import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const mediaType = pgEnum("media_type", ["movie"]);

export const titleStatus = pgEnum("title_status", [
  "draft",
  "uploading",
  "verifying",
  "ready",
  "published",
  "unpublished",
  "error",
]);

export const assetStatus = pgEnum("asset_status", [
  "uploading",
  "uploaded",
  "verified",
  "failed",
  "deleted",
]);

export const uploadStatus = pgEnum("upload_status", [
  "in_progress",
  "completed",
  "aborted",
]);

export const matchStatus = pgEnum("match_status", [
  "auto",
  "needs_review",
  "confirmed",
  "rejected",
]);

export const playEvent = pgEnum("play_event", [
  "play_start",
  "play_error",
  "url_refresh",
]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/** Fields an admin may override; they win over TMDB values. */
export type TitleOverrides = {
  title?: string;
  overview?: string;
  posterPath?: string;
};

export const titles = pgTable(
  "titles",
  {
    id: serial("id").primaryKey(),
    tmdbId: integer("tmdb_id").notNull().unique(),
    mediaType: mediaType("media_type").notNull().default("movie"),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    originalTitle: text("original_title"),
    overview: text("overview"),
    releaseDate: text("release_date"),
    runtime: integer("runtime"),
    voteAverage: real("vote_average"),
    popularity: real("popularity"),
    posterPath: text("poster_path"),
    backdropPath: text("backdrop_path"),
    status: titleStatus("status").notNull().default("draft"),
    licenseConfirmed: boolean("license_confirmed").notNull().default(false),
    licenseNote: text("license_note"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    tmdbFetchedAt: timestamp("tmdb_fetched_at", { withTimezone: true }),
    tmdbData: jsonb("tmdb_data"),
    overrides: jsonb("overrides").$type<TitleOverrides>().notNull().default({}),
    /** Why the title is in `error` (set by the nightly check). */
    errorReason: text("error_reason"),
    /** When set, the title plays this YouTube video (embedded) instead of an uploaded file. */
    youtubeId: text("youtube_id"),
    ...timestamps,
  },
  (t) => [
    index("titles_status_published_idx").on(t.status, t.publishedAt.desc()),
    index("titles_title_trgm_idx").using("gin", sql`${t.title} gin_trgm_ops`),
    index("titles_original_title_trgm_idx").using(
      "gin",
      sql`${t.originalTitle} gin_trgm_ops`,
    ),
  ],
);

export const genres = pgTable("genres", {
  id: integer("id").primaryKey(), // TMDB genre id
  name: text("name").notNull(),
});

export const titleGenres = pgTable(
  "title_genres",
  {
    titleId: integer("title_id")
      .notNull()
      .references(() => titles.id, { onDelete: "cascade" }),
    genreId: integer("genre_id")
      .notNull()
      .references(() => genres.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.titleId, t.genreId] })],
);

export const videoAssets = pgTable(
  "video_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    titleId: integer("title_id")
      .notNull()
      .references(() => titles.id, { onDelete: "cascade" }),
    r2Key: text("r2_key").notNull().unique(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    contentType: text("content_type").notNull().default("video/mp4"),
    durationSeconds: real("duration_seconds"),
    width: integer("width"),
    height: integer("height"),
    videoCodec: text("video_codec"),
    audioCodec: text("audio_codec"),
    sha256: text("sha256"),
    etag: text("etag"),
    faststart: boolean("faststart"),
    status: assetStatus("status").notNull().default("uploading"),
    isActive: boolean("is_active").notNull().default(false),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    /** Last verification report (see src/lib/verify.ts). */
    report: jsonb("report").$type<VerifyReport>(),
    ...timestamps,
  },
  (t) => [
    // A title has at most one active asset.
    uniqueIndex("video_assets_one_active_idx")
      .on(t.titleId)
      .where(sql`${t.isActive}`),
  ],
);

export type VerifyCheck = { id: string; label: string; ok: boolean; detail?: string; warn?: boolean };
export type VerifyReport = { ok: boolean; checks: VerifyCheck[]; at: string };

export type UploadedPart = { partNumber: number; etag: string };

export const uploads = pgTable("uploads", {
  id: uuid("id").primaryKey().defaultRandom(),
  assetId: uuid("asset_id")
    .notNull()
    .references(() => videoAssets.id, { onDelete: "cascade" }),
  r2UploadId: text("r2_upload_id").notNull(),
  partSize: integer("part_size").notNull(),
  totalParts: integer("total_parts").notNull(),
  /** Identify the local file so a reopened tab can resume with the same file. */
  fileName: text("file_name").notNull(),
  fileSize: bigint("file_size", { mode: "number" }).notNull(),
  fileLastModified: bigint("file_last_modified", { mode: "number" }),
  parts: jsonb("parts").$type<UploadedPart[]>().notNull().default([]),
  status: uploadStatus("status").notNull().default("in_progress"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ...timestamps,
});

export const matchCandidates = pgTable("match_candidates", {
  id: serial("id").primaryKey(),
  sourceName: text("source_name").notNull(),
  cleanedTitle: text("cleaned_title").notNull(),
  cleanedYear: integer("cleaned_year"),
  tmdbId: integer("tmdb_id"),
  score: real("score"),
  status: matchStatus("status").notNull().default("needs_review"),
  titleId: integer("title_id").references(() => titles.id, { onDelete: "set null" }),
  candidates: jsonb("candidates"),
  ...timestamps,
});

/** Subtitle tracks for a title, one per language. Stored as WebVTT text (files are small). */
export const subtitles = pgTable(
  "subtitles",
  {
    id: serial("id").primaryKey(),
    titleId: integer("title_id")
      .notNull()
      .references(() => titles.id, { onDelete: "cascade" }),
    /** BCP 47 language code, e.g. "en", "hi". */
    lang: text("lang").notNull(),
    label: text("label").notNull(),
    vtt: text("vtt").notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("subtitles_title_lang_idx").on(t.titleId, t.lang)],
);

export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  action: text("action").notNull(),
  titleId: integer("title_id").references(() => titles.id, { onDelete: "set null" }),
  detail: jsonb("detail"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const playEvents = pgTable(
  "play_events",
  {
    id: serial("id").primaryKey(),
    titleId: integer("title_id")
      .notNull()
      .references(() => titles.id, { onDelete: "cascade" }),
    event: playEvent("event").notNull(),
    detail: jsonb("detail"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("play_events_created_idx").on(t.createdAt)],
);

/** Login attempts, so the 5-per-minute limit holds across serverless instances. */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: serial("id").primaryKey(),
    ip: text("ip").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("login_attempts_ip_created_idx").on(t.ip, t.createdAt)],
);

/** Fixed-window counters for rate limits (e.g. the play API). */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: bigint("window_start", { mode: "number" }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);

// ─── Media sources (see docs/media-sources-architecture.md) ───────────────────────────────────

export const sourceProvider = pgEnum("source_provider", ["internet_archive", "jellyfin", "plex", "radarr", "sonarr"]);

export const connectionStatus = pgEnum("connection_status", ["pending", "ok", "error", "auth_expired", "disabled"]);

export const sourceItemKind = pgEnum("source_item_kind", ["movie", "series", "season", "episode"]);

export const catalogKind = pgEnum("catalog_kind", ["movie", "tv"]);

export const licenceStatus = pgEnum("licence_status", [
  "unknown",
  "unverified",
  "verified_public_domain",
  "verified_licensed",
  "rejected",
]);

/** matched = by identifier (re-checked when the source's ids change); confirmed = by the admin (sync never undoes it). */
export const sourceMatchStatus = pgEnum("source_match_status", ["unmatched", "matched", "confirmed", "needs_review", "rejected", "inherited"]);

export const syncStatus = pgEnum("sync_status", ["running", "partial", "completed", "failed"]);

/** Non-secret settings per provider (library filters, search query, chosen Plex server…). */
export type ConnectionSettings = Record<string, unknown>;

export const sourceConnections = pgTable("source_connections", {
  id: serial("id").primaryKey(),
  provider: sourceProvider("provider").notNull(),
  name: text("name").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  baseUrl: text("base_url"),
  /** AES-256-GCM ciphertext of the provider credentials JSON (src/lib/sources/core/secrets.ts). Never sent to browsers. */
  credentialsEnc: text("credentials_enc"),
  settings: jsonb("settings").$type<ConnectionSettings>().notNull().default({}),
  status: connectionStatus("status").notNull().default("pending"),
  statusDetail: jsonb("status_detail"),
  lastError: text("last_error"),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  ...timestamps,
});

/** One movie or TV series across all sources, identified by TMDB id when known. */
export const catalogEntries = pgTable(
  "catalog_entries",
  {
    id: serial("id").primaryKey(),
    kind: catalogKind("kind").notNull(),
    tmdbId: integer("tmdb_id"),
    imdbId: text("imdb_id"),
    tvdbId: integer("tvdb_id"),
    title: text("title").notNull(),
    year: integer("year"),
    overview: text("overview"),
    posterPath: text("poster_path"),
    backdropPath: text("backdrop_path"),
    genres: jsonb("genres").$type<{ id: number; name: string }[]>().notNull().default([]),
    /** Full TMDB record (with credits and external ids), refreshed by the metadata job. */
    tmdbData: jsonb("tmdb_data"),
    tmdbFetchedAt: timestamp("tmdb_fetched_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("catalog_entries_kind_tmdb_idx").on(t.kind, t.tmdbId).where(sql`${t.tmdbId} is not null`),
    index("catalog_entries_imdb_idx").on(t.imdbId),
  ],
);

export type ExternalIds = { tmdb?: number; imdb?: string; tvdb?: number };
export type MediaInfo = {
  container?: string;
  videoCodec?: string;
  audioCodec?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  durationSeconds?: number;
  quality?: string;
  formats?: string[];
};
export type LicenceEvidence = {
  /** What the source itself states, e.g. an Internet Archive licenseurl. */
  sourceLicence?: string | null;
  /** Automatic reading of sourceLicence: public_domain, cc_by, cc_restricted, none. */
  hint?: string;
  attribution?: string;
  /** Source-side note written by the sync (what the source states and why it is or isn't enough). */
  note?: string;
  /** The admin's own evidence: who granted the rights, a reference, research done. Sync never touches it. */
  adminNote?: string;
  verifiedBy?: string;
  verifiedAt?: string;
};
export type MatchCandidate = { tmdbId: number; title: string; year: number | null };

/** One item as one connection reports it. The five playback facts are separate columns on purpose. */
export const sourceItems = pgTable(
  "source_items",
  {
    id: serial("id").primaryKey(),
    connectionId: integer("connection_id")
      .notNull()
      .references(() => sourceConnections.id, { onDelete: "cascade" }),
    externalId: text("external_id").notNull(),
    kind: sourceItemKind("kind").notNull(),
    parentExternalId: text("parent_external_id"),
    title: text("title").notNull(),
    year: integer("year"),
    seasonNumber: integer("season_number"),
    episodeNumber: integer("episode_number"),
    externalIds: jsonb("external_ids").$type<ExternalIds>().notNull().default({}),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    mediaInfo: jsonb("media_info").$type<MediaInfo>(),
    hasMetadata: boolean("has_metadata").notNull().default(true),
    hasMedia: boolean("has_media").notNull().default(false),
    monitored: boolean("monitored"),
    licenceStatus: licenceStatus("licence_status").notNull().default("unknown"),
    licenceEvidence: jsonb("licence_evidence").$type<LicenceEvidence>().notNull().default({}),
    /** Admin decision. Only honoured when the provider can play, media exists and the licence is verified. */
    playbackEnabled: boolean("playback_enabled").notNull().default(false),
    /** Which file/stream to play (e.g. an Internet Archive file name), chosen by the admin. Sync never overwrites it. */
    playTarget: text("play_target"),
    catalogEntryId: integer("catalog_entry_id").references(() => catalogEntries.id, { onDelete: "set null" }),
    matchStatus: sourceMatchStatus("match_status").notNull().default("unmatched"),
    matchCandidates: jsonb("match_candidates").$type<MatchCandidate[]>(),
    lastSeenRunId: integer("last_seen_run_id"),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("source_items_conn_ext_idx").on(t.connectionId, t.externalId),
    index("source_items_entry_idx").on(t.catalogEntryId),
    index("source_items_match_idx").on(t.matchStatus),
    index("source_items_playable_idx").on(t.playbackEnabled).where(sql`${t.playbackEnabled}`),
  ],
);

export type SyncCounts = { seen: number; added: number; updated: number; removed: number; failed: number; matched: number };

export const syncRuns = pgTable(
  "sync_runs",
  {
    id: serial("id").primaryKey(),
    connectionId: integer("connection_id")
      .notNull()
      .references(() => sourceConnections.id, { onDelete: "cascade" }),
    trigger: text("trigger").notNull(), // manual | scheduled
    status: syncStatus("status").notNull().default("running"),
    counts: jsonb("counts").$type<SyncCounts>().notNull().default({ seen: 0, added: 0, updated: 0, removed: 0, failed: 0, matched: 0 }),
    /** Provider cursor to resume a run that ran out of time. Null when the pass finished. */
    cursor: text("cursor"),
    /** First run of the current full pass; items not seen since then are removed when the pass completes. */
    passStartedRunId: integer("pass_started_run_id"),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("sync_runs_conn_started_idx").on(t.connectionId, t.startedAt.desc())],
);

export const syncFailures = pgTable("sync_failures", {
  id: serial("id").primaryKey(),
  syncRunId: integer("sync_run_id")
    .notNull()
    .references(() => syncRuns.id, { onDelete: "cascade" }),
  externalId: text("external_id"),
  stage: text("stage").notNull(), // fetch | parse | store | match
  error: text("error").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
