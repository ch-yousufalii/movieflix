# MovieFlix

Streaming site for a licensed library at **movieflix.xyz**, plus the owner's dashboard. The spec is [PRD.md](PRD.md).

The public site shows the whole TMDB catalogue (movies, TV shows with seasons and episodes, trailers, cast and person pages) in a Netflix-style layout. **Watch** appears only on titles the owner has uploaded and published.

The owner adds a playable title in four steps: **search TMDB → pick the match → upload the compressed MP4 → verify, tick the licence, publish.** Video goes straight from the browser to Cloudflare R2. The Next.js server never handles video bytes; it only signs URLs.

## Local setup

Needs Node 24, pnpm and Docker.

```bash
pnpm install
cp .env.example .env
pnpm hash-password '<password>'   # paste the ".env line" it prints into .env
openssl rand -hex 32              # → SESSION_SECRET, and again → JOBS_SECRET
# put your TMDB key in TMDB_API_KEY
pnpm db:up                        # Postgres :5433 + an S3-compatible stand-in for R2 on :9000
pnpm db:migrate
pnpm storage:setup                # creates local buckets + CORS
pnpm dev
```

For local storage, set `R2_ENDPOINT=http://localhost:9000`, `R2_ACCESS_KEY_ID=movieflix`, `R2_SECRET_ACCESS_KEY=movieflix-local-secret` and `R2_BUCKET=movieflix-videos`.

> Next.js expands `$` in `.env` files even inside quotes, so the bcrypt hash needs every `$` written as `\$`. `pnpm hash-password` prints it that way. In a hosting dashboard, paste the raw hash.

## Going live on movieflix.xyz

1. **Database:** create a Neon project, then run `DATABASE_URL=<neon url> pnpm db:migrate`.
2. **R2:** in Cloudflare, create the private bucket `movieflix-videos`. Keep public access and `r2.dev` off. Create an API token scoped to that bucket with *Object Read & Write*. Then run `pnpm storage:setup` with those values to apply CORS: PUT from your site, ETag exposed. Create a second bucket, `movieflix-backups`, with its own token for backups.
3. **Hosting:** import the repo in Vercel and set every variable from `.env.example` with production values. Leave `R2_ENDPOINT` empty; it's only for the local stand-in. Use `NEXT_PUBLIC_SITE_URL=https://movieflix.xyz`.
4. **Domain:** add `movieflix.xyz` to the Vercel project and point the registrar's DNS at Vercel as instructed there.
5. **Scheduled jobs:** in GitHub repository secrets set `SITE_URL`, `JOBS_SECRET`, and the backup secrets listed in `.github/workflows/backup.yml`.
6. **Before launch:** add the approved TMDB logo and your final terms and privacy text to `/about` (marked `TODO`), and read TMDB's API terms and Cloudflare's service terms (see PRD → Legal).

Vercel Hobby is for non-commercial use only. Keep `NEXT_PUBLIC_ADS_ENABLED=false` until you have a TMDB commercial licence and a host plan that allows ads.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` / `pnpm build` / `pnpm start` | Next.js |
| `pnpm typecheck` · `pnpm lint` · `pnpm test` | TypeScript, ESLint, Vitest unit tests |
| `pnpm test:e2e` | Builds must exist (`pnpm build`). Runs Playwright against a separate `movieflix_test` database, local storage and real TMDB. Needs `E2E_ADMIN_PASSWORD` and `JOBS_SECRET` in the shell. |
| `pnpm db:up` / `pnpm db:down` | Local Postgres + S3 stand-in |
| `pnpm db:generate` / `pnpm db:migrate` / `pnpm db:studio` | Drizzle migrations |
| `pnpm storage:setup` | Bucket CORS (and local buckets) |
| `pnpm hash-password '<pw>'` | Admin password hash |
| `pnpm prepare-video <file\|folder\|zip> [--lang hin]` | Converts any video (HEVC, MKV, AC3/DTS audio, a .zip) to an upload-ready MP4 in `./ready`: H.264 + AAC, fast start. Copies streams that are already right. Needs ffmpeg and unzip. |

## How it fits together

| Area | Where |
| --- | --- |
| Schema (all PRD tables + rate limits) | `src/db/schema.ts`, migrations in `drizzle/` |
| Upload pipeline: init, parts, complete, verify, confirm, publish | `src/lib/pipeline.ts`, browser side `src/lib/uploader.ts` |
| MP4 inspection (same code in browser and server) | `src/lib/mp4.ts` |
| TMDB client, file-name matching | `src/lib/tmdb.ts`, `src/lib/matching.ts`, `src/lib/importer.ts` |
| Signed play URLs, rate limit, play events | `src/lib/play.ts`, `src/app/api/play/` |
| Public catalogue pages (TMDB data cached on our server) | `src/app/(site)/`, data in `src/lib/catalogue.ts`, UI in `src/components/` |
| Admin dashboard | `src/app/b62125458/` (served at `/b62125458`), components in `src/components/admin/` |
| 404 for unpublished titles, admin gate | `src/proxy.ts` |
| Health report, nightly check | `src/lib/health.ts`, `/api/jobs/*`, `.github/workflows/jobs.yml` |
| Security headers (CSP, HSTS) | `next.config.ts` |
| Media sources: Internet Archive, Jellyfin, Plex, Radarr, Sonarr, unified catalogue | `src/lib/sources/`, admin at `/b62125458/sources`, design and test record in [docs/media-sources-architecture.md](docs/media-sources-architecture.md) |
| Google Tag Manager, GA4, Google Ads (public pages only) | `src/components/google-tags.tsx`, ids in `src/lib/site.ts` |

## Media sources

Set `SOURCES_ENCRYPTION_KEY` (`openssl rand -hex 32`) in `.env` and in Vercel, then add sources at `/b62125458/sources`.

- **Internet Archive:** no key. Sync, then for each film: confirm the TMDB match (review queue), check the licence yourself and write down the evidence, choose the video file, switch playback on. archive.org's licence field is what the uploader typed; it is never enough on its own.
- **Jellyfin:** server URL plus a username and password (exchanged for a token) or an API key.
- **Plex:** "Sign in with Plex" opens plex.tv; approve, then pick the server's remote address.
- **Radarr / Sonarr:** server URL and API key (Settings → General).

Servers must be reachable from the internet over https. For local testing against servers on your machine, set `SOURCES_ALLOW_PRIVATE_HOSTS=true` (ignored in production). Only Internet Archive items can play for visitors; Jellyfin, Plex, Radarr and Sonarr add catalogue and inventory data.

## Runbook

**Nightly check went red.** Open `/b62125458/health`. A title in *error* had its active object go missing or change size, and it is hidden from the site. Upload the original file again on that title's page, verify it, confirm the test playback, and publish. Activating a verified video clears the error.

**Replace a video.** On the title page, choose the new MP4. The current video keeps playing while the new one uploads and verifies. When you confirm the test playback, the new object becomes active and the old object is deleted. Objects are never overwritten.

**Rotate the R2 token.** Create a new bucket-scoped token in Cloudflare, update `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` in Vercel, and redeploy. Then delete the old token. Play URLs signed with the old token stop working, and the player fetches fresh ones on its own.

**Rotate the TMDB key.** Put the new key in `TMDB_API_KEY` (or `TMDB_READ_TOKEN`) and redeploy. Stored data keeps the site running while you do this.

**Restore the database.** Download a dump from the backup bucket (`db/movieflix-<date>.dump`) and run `pg_restore --clean --no-owner -d "$DATABASE_URL" movieflix-<date>.dump`. Then run the nightly check from the Actions tab to confirm every object is still there.

**Stray objects** on the health page are files in R2 with no database record, for example from a failed replacement. Delete them in the Cloudflare dashboard once you're sure.

**A media source shows "auth expired".** Its token or API key was revoked or changed. Open the source and use *Replace credentials* (Plex: *Restart sign-in*).

**A media source sync stays "partial".** Large libraries take several runs; each run continues where the last stopped. Failed items are listed on the source's page.

**Rotate `SOURCES_ENCRYPTION_KEY`.** Stored credentials become unreadable: after changing it, replace credentials on every connection.

**Locked out of the admin.** Generate a new hash with `pnpm hash-password`, set `ADMIN_PASSWORD_HASH`, and redeploy. Changing `SESSION_SECRET` signs out every session.
