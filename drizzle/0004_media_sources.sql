CREATE TYPE "public"."catalog_kind" AS ENUM('movie', 'tv');--> statement-breakpoint
CREATE TYPE "public"."connection_status" AS ENUM('pending', 'ok', 'error', 'auth_expired', 'disabled');--> statement-breakpoint
CREATE TYPE "public"."licence_status" AS ENUM('unknown', 'unverified', 'verified_public_domain', 'verified_licensed', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."source_item_kind" AS ENUM('movie', 'series', 'season', 'episode');--> statement-breakpoint
CREATE TYPE "public"."source_match_status" AS ENUM('unmatched', 'matched', 'confirmed', 'needs_review', 'rejected', 'inherited');--> statement-breakpoint
CREATE TYPE "public"."source_provider" AS ENUM('internet_archive', 'jellyfin', 'plex', 'radarr', 'sonarr');--> statement-breakpoint
CREATE TYPE "public"."sync_status" AS ENUM('running', 'partial', 'completed', 'failed');--> statement-breakpoint
CREATE TABLE "catalog_entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" "catalog_kind" NOT NULL,
	"tmdb_id" integer,
	"imdb_id" text,
	"tvdb_id" integer,
	"title" text NOT NULL,
	"year" integer,
	"overview" text,
	"poster_path" text,
	"backdrop_path" text,
	"genres" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tmdb_data" jsonb,
	"tmdb_fetched_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source_connections" (
	"id" serial PRIMARY KEY NOT NULL,
	"provider" "source_provider" NOT NULL,
	"name" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"base_url" text,
	"credentials_enc" text,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "connection_status" DEFAULT 'pending' NOT NULL,
	"status_detail" jsonb,
	"last_error" text,
	"last_checked_at" timestamp with time zone,
	"last_synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"connection_id" integer NOT NULL,
	"external_id" text NOT NULL,
	"kind" "source_item_kind" NOT NULL,
	"parent_external_id" text,
	"title" text NOT NULL,
	"year" integer,
	"season_number" integer,
	"episode_number" integer,
	"external_ids" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"media_info" jsonb,
	"has_metadata" boolean DEFAULT true NOT NULL,
	"has_media" boolean DEFAULT false NOT NULL,
	"monitored" boolean,
	"licence_status" "licence_status" DEFAULT 'unknown' NOT NULL,
	"licence_evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"playback_enabled" boolean DEFAULT false NOT NULL,
	"play_target" text,
	"catalog_entry_id" integer,
	"match_status" "source_match_status" DEFAULT 'unmatched' NOT NULL,
	"match_candidates" jsonb,
	"last_seen_run_id" integer,
	"removed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_failures" (
	"id" serial PRIMARY KEY NOT NULL,
	"sync_run_id" integer NOT NULL,
	"external_id" text,
	"stage" text NOT NULL,
	"error" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"connection_id" integer NOT NULL,
	"trigger" text NOT NULL,
	"status" "sync_status" DEFAULT 'running' NOT NULL,
	"counts" jsonb DEFAULT '{"seen":0,"added":0,"updated":0,"removed":0,"failed":0,"matched":0}'::jsonb NOT NULL,
	"cursor" text,
	"pass_started_run_id" integer,
	"error" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "source_items" ADD CONSTRAINT "source_items_connection_id_source_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."source_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_items" ADD CONSTRAINT "source_items_catalog_entry_id_catalog_entries_id_fk" FOREIGN KEY ("catalog_entry_id") REFERENCES "public"."catalog_entries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_failures" ADD CONSTRAINT "sync_failures_sync_run_id_sync_runs_id_fk" FOREIGN KEY ("sync_run_id") REFERENCES "public"."sync_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_connection_id_source_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."source_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_entries_kind_tmdb_idx" ON "catalog_entries" USING btree ("kind","tmdb_id") WHERE "catalog_entries"."tmdb_id" is not null;--> statement-breakpoint
CREATE INDEX "catalog_entries_imdb_idx" ON "catalog_entries" USING btree ("imdb_id");--> statement-breakpoint
CREATE UNIQUE INDEX "source_items_conn_ext_idx" ON "source_items" USING btree ("connection_id","external_id");--> statement-breakpoint
CREATE INDEX "source_items_entry_idx" ON "source_items" USING btree ("catalog_entry_id");--> statement-breakpoint
CREATE INDEX "source_items_match_idx" ON "source_items" USING btree ("match_status");--> statement-breakpoint
CREATE INDEX "source_items_playable_idx" ON "source_items" USING btree ("playback_enabled") WHERE "source_items"."playback_enabled";--> statement-breakpoint
CREATE INDEX "sync_runs_conn_started_idx" ON "sync_runs" USING btree ("connection_id","started_at" DESC NULLS LAST);