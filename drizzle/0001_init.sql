CREATE TYPE "public"."asset_status" AS ENUM('uploading', 'uploaded', 'verified', 'failed', 'deleted');--> statement-breakpoint
CREATE TYPE "public"."match_status" AS ENUM('auto', 'needs_review', 'confirmed', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."media_type" AS ENUM('movie');--> statement-breakpoint
CREATE TYPE "public"."play_event" AS ENUM('play_start', 'play_error', 'url_refresh');--> statement-breakpoint
CREATE TYPE "public"."title_status" AS ENUM('draft', 'uploading', 'verifying', 'ready', 'published', 'unpublished', 'error');--> statement-breakpoint
CREATE TYPE "public"."upload_status" AS ENUM('in_progress', 'completed', 'aborted');--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"action" text NOT NULL,
	"title_id" integer,
	"detail" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "genres" (
	"id" integer PRIMARY KEY NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "login_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"ip" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "match_candidates" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_name" text NOT NULL,
	"cleaned_title" text NOT NULL,
	"cleaned_year" integer,
	"tmdb_id" integer,
	"score" real,
	"status" "match_status" DEFAULT 'needs_review' NOT NULL,
	"title_id" integer,
	"candidates" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "play_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"title_id" integer NOT NULL,
	"event" "play_event" NOT NULL,
	"detail" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text NOT NULL,
	"window_start" bigint NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "rate_limits_key_window_start_pk" PRIMARY KEY("key","window_start")
);
--> statement-breakpoint
CREATE TABLE "title_genres" (
	"title_id" integer NOT NULL,
	"genre_id" integer NOT NULL,
	CONSTRAINT "title_genres_title_id_genre_id_pk" PRIMARY KEY("title_id","genre_id")
);
--> statement-breakpoint
CREATE TABLE "titles" (
	"id" serial PRIMARY KEY NOT NULL,
	"tmdb_id" integer NOT NULL,
	"media_type" "media_type" DEFAULT 'movie' NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"original_title" text,
	"overview" text,
	"release_date" text,
	"runtime" integer,
	"vote_average" real,
	"popularity" real,
	"poster_path" text,
	"backdrop_path" text,
	"status" "title_status" DEFAULT 'draft' NOT NULL,
	"license_confirmed" boolean DEFAULT false NOT NULL,
	"license_note" text,
	"published_at" timestamp with time zone,
	"tmdb_fetched_at" timestamp with time zone,
	"tmdb_data" jsonb,
	"overrides" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"error_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "titles_tmdb_id_unique" UNIQUE("tmdb_id"),
	CONSTRAINT "titles_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "uploads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"asset_id" uuid NOT NULL,
	"r2_upload_id" text NOT NULL,
	"part_size" integer NOT NULL,
	"total_parts" integer NOT NULL,
	"file_name" text NOT NULL,
	"file_size" bigint NOT NULL,
	"file_last_modified" bigint,
	"parts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "upload_status" DEFAULT 'in_progress' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "video_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title_id" integer NOT NULL,
	"r2_key" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"content_type" text DEFAULT 'video/mp4' NOT NULL,
	"duration_seconds" real,
	"width" integer,
	"height" integer,
	"video_codec" text,
	"audio_codec" text,
	"sha256" text,
	"etag" text,
	"faststart" boolean,
	"status" "asset_status" DEFAULT 'uploading' NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"verified_at" timestamp with time zone,
	"report" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "video_assets_r2_key_unique" UNIQUE("r2_key")
);
--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_candidates" ADD CONSTRAINT "match_candidates_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "play_events" ADD CONSTRAINT "play_events_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "title_genres" ADD CONSTRAINT "title_genres_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "title_genres" ADD CONSTRAINT "title_genres_genre_id_genres_id_fk" FOREIGN KEY ("genre_id") REFERENCES "public"."genres"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "uploads" ADD CONSTRAINT "uploads_asset_id_video_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."video_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_assets" ADD CONSTRAINT "video_assets_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "login_attempts_ip_created_idx" ON "login_attempts" USING btree ("ip","created_at");--> statement-breakpoint
CREATE INDEX "play_events_created_idx" ON "play_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "titles_status_published_idx" ON "titles" USING btree ("status","published_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "titles_title_trgm_idx" ON "titles" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "titles_original_title_trgm_idx" ON "titles" USING gin ("original_title" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "video_assets_one_active_idx" ON "video_assets" USING btree ("title_id") WHERE "video_assets"."is_active";