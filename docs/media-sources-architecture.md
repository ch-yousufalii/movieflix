# Media Sources: Phase 1 audit and architecture

Status: Phases 1–11 implemented on 30 Nov 2026 with the recommended answers to section 6 (admin-owned connections; no visitor playback from Jellyfin or Plex; Internet Archive plays from archive.org; TV stored as catalogue data; `SOURCES_ENCRYPTION_KEY`; Plex built but not yet verified against a real server). Section 7 records what was built and how each part was tested.

## 1. What exists today

MovieFlix is one Next.js 16.4 app (App Router, `cacheComponents`, React 19.3, React Compiler). There is no separate backend. Route handlers under `src/app/api/` and server code in `src/lib/` do the backend work.

| Area | Where | Notes for this project |
| --- | --- | --- |
| Database | Postgres via Drizzle (`src/db/schema.ts`, `drizzle/0000`–`0003`) | Local Postgres on :5433 via docker. Neon in production. |
| Playable titles | `titles` + `video_assets` | One row per hosted **movie**. `media_type` enum is only `movie`. A title plays from an R2 object or a YouTube embed (`youtube_id`). |
| Publish gate | `pipeline.ts`, `licenseConfirmed`, `licenseNote` | Publishing needs a ticked licence box. This is the licence model the new sources must reuse. |
| Public catalogue | `src/lib/catalogue.ts` | Every TMDB movie and TV page is fetched live from TMDB and cached. It is **not** stored in our DB. |
| Watch button | `streamable()` → map of `movie:<tmdbId>` → title id | Shown only for `published` titles. Already keyed by TMDB id, so new sources can plug into the same map. |
| Play API | `POST /api/play/[titleId]` → `issuePlayUrl()` | Signs a 30-minute R2 URL for the active, verified asset of a published title only. Rate limited per IP. |
| TMDB | `src/lib/tmdb.ts` | Movie search, full movie record, genres, collections, retry/back-off. No TV-detail storage, no `/find` by IMDb/TVDB id. Attribution text is on `/about`; the logo is still a TODO. |
| Matching | `src/lib/matching.ts` + `match_candidates` + `/b62125458/matching` | Filename → TMDB, with a review queue for low scores. Useful pattern; the scoring itself is filename-specific. |
| Admin auth | Single owner account, bcrypt hash in env, signed cookie, `requireAdmin()`, `adminRoute()` with same-origin check | **No visitor accounts.** The PRD keeps it that way for v1. |
| Audit, rate limits | `audit_log`, `rate_limits` (Postgres fixed window), `login_attempts` | Reusable as they are. |
| Jobs | `/api/jobs/*` behind `JOBS_SECRET`, called by GitHub Actions cron (`.github/workflows/jobs.yml`) | New sync jobs follow the same pattern. |
| Security headers | `next.config.ts` | Strict CSP. `media-src` allows only self and R2. Any new video origin (e.g. archive.org) must be added there. |
| Hosting | Vercel | Functions time out at 300 s and response bodies are capped at 4.5 MB. That rules out proxying video through our server. |

Baseline checks on a clean tree: `pnpm typecheck` passes, `pnpm lint` passes, `pnpm test` 52/52 pass (7 files). Local DB and S3 stand-in containers are running.

## 2. Where the spec and the current app disagree

These need an answer before Phase 2, because they change the data model.

1. **"Users connect their own servers."** MovieFlix has no user accounts. Today only the owner can sign in. Either connections belong to the admin (small change), or we add visitor accounts with per-user connections and per-user catalogues (a large change that the PRD rules out for v1).
2. **Public playback from Jellyfin or Plex.** A visitor's browser can only play a Jellyfin or Plex stream through a URL that carries the server token (`api_key=` / `X-Plex-Token=`). That puts a credential in the browser, which section 11 of the spec forbids. The alternative, proxying the stream through our server, does not work on Vercel (300 s limit, 4.5 MB response cap, and paid bandwidth). Separately, a personal media library is almost never licensed for public distribution, and Plex's terms are written for personal use. I will check the current Plex developer terms before Phase 6 rather than guess at them here.
3. **TV series.** Sonarr, Jellyfin and Plex all carry series → seasons → episodes. Our playable model is movie-only. TV metadata pages already work (from TMDB), but storing source items for episodes needs new tables.
4. **Folder layout.** The spec suggests a top-level `backend/`. This repo keeps server code in `src/lib/` and route handlers in `src/app/api/`. I propose the same split under `src/lib/sources/` (section 3) instead of a second backend.
5. **Reachability.** Our server runs on Vercel, so it can only reach Jellyfin, Plex, Radarr or Sonarr servers that are on the public internet over HTTPS. A Radarr on `192.168.x.x` cannot be reached, and the SSRF rules block private addresses anyway. Plex is the exception: it publishes reachable `*.plex.direct` HTTPS addresses for remote access.

## 3. Proposed architecture

### Modules

```
src/lib/sources/
  core/
    provider.ts        Provider interface + registry
    safe-fetch.ts      Outbound HTTP for user-supplied URLs: SSRF guard, timeouts, size cap, per-connection rate limit
    secrets.ts         AES-256-GCM encrypt/decrypt for stored credentials (key: SOURCES_ENCRYPTION_KEY)
    types.ts           SourceItem, ExternalIds, MediaInfo, LicenceStatus
  providers/
    internet-archive/  public-domain catalogue (Source A)
    jellyfin/          (B)
    plex/              (C) incl. plex.tv PIN sign-in
    radarr/            (D) inventory only
    sonarr/            (E) inventory only
  catalog/
    match.ts           identifier matching (TMDB > IMDb > TVDB), never title-only merges
    entries.ts         unified catalogue reads/writes
  sync/
    run.ts             one sync run per connection, resumable cursor, removed-item handling
  playback/
    authorize.ts       decides playability per entry; issues play responses
src/lib/tmdb.ts        extended: TV details, /find/{external_id}
src/app/api/admin/sources/...        connection CRUD, test, sync, logs
src/app/api/jobs/source-sync         scheduled sync (GitHub Actions, same as today)
src/app/b62125458/(dashboard)/sources/  admin "Media sources" section
```

### Provider interface

```ts
interface Provider {
  id: "internet_archive" | "jellyfin" | "plex" | "radarr" | "sonarr";
  capabilities: { metadata: true; media: boolean; playback: boolean; tv: boolean };
  configSchema: z.ZodType;                       // what the admin form collects
  test(conn): Promise<ConnectionStatus>;         // reachability + credentials
  listItems(conn, cursor?): Promise<{ items: SourceItem[]; next?: string }>;
  getItem?(conn, externalId): Promise<SourceItem | null>;   // re-check one item (removed? still licensed?)
  playback?(conn, item): Promise<PlaybackGrant>;            // only providers with playback capability
}
```

Each provider only knows its own API. The sync runner, matcher and catalogue never import a provider directly; they go through the registry. Disabling a connection stops its syncs and removes its items from playback without deleting anything.

### Data model (new tables; existing tables untouched except one nullable FK)

| Table | Purpose | Key columns |
| --- | --- | --- |
| `source_connections` | One configured source | `provider`, `name`, `enabled`, `base_url`, `credentials_enc`, `status` (ok / error / auth_expired / disabled), `last_checked_at`, `last_error`, `settings` |
| `catalog_entries` | The unified identity of a movie or series | `kind` (movie / tv), `tmdb_id`, `imdb_id`, `tvdb_id`, cached title/year/poster. Unique on `(kind, tmdb_id)` when TMDB id is known. `titles.catalog_entry_id` links an existing hosted title to its entry. |
| `source_items` | One record per item per connection | `connection_id`, `external_id` (unique together), `kind` (movie / series / season / episode), `parent_id`, `external_ids` (tmdb/imdb/tvdb as the source reports them), `metadata`, `media_info` (container, codecs, size, quality), flags below, `catalog_entry_id`, `match_status`, `removed_at` |
| `sync_runs` | Sync history and logs | `connection_id`, `trigger` (manual / scheduled), `status`, counts (seen / added / updated / removed / failed), `cursor`, `error`, timings |
| `sync_failures` | Failed imports for inspection | `sync_run_id`, `external_id`, `stage`, `error` |
| `audit_log` (existing) | Connection added / removed / tested / synced / credentials rotated | Reused with `detail` JSON |

The five playback states in spec section 9 are stored as separate facts on each `source_item`, not one status, so they can't contradict each other:

- `has_metadata`: we have a title and identifiers.
- `has_media`: the source reports a real file (Radarr `hasFile`, Jellyfin `MediaSources`, IA video file present).
- `licence_status`: `unknown` / `unverified` / `verified_public_domain` / `verified_licensed` / `rejected`, with `licence_evidence` (licence URL, note, who verified, when).
- `playback_enabled`: an admin decision, only allowed when the item is from a playback-capable provider, has media, and has a verified licence.
- Playback unavailable is the absence of the above, shown with the reason.

**Watch appears only when** at least one source for the entry passes `playback_enabled`. Today's R2 uploads and YouTube titles keep working through the existing path. Radarr and Sonarr items can never pass, because those providers have no playback capability.

### Matching rules

1. The item reports a TMDB id → match on `(kind, tmdb_id)`.
2. Otherwise an IMDb or TVDB id → resolve through TMDB `/find/{id}?external_source=…` → match on the resulting TMDB id.
3. Otherwise (common on Internet Archive) → TMDB search by title + year goes to the review queue as a suggestion. It is never merged automatically.
4. Two items with different TMDB ids are never merged, whatever their titles.

### Security

- Credentials are encrypted with AES-256-GCM before they reach the DB. The key lives only in env. The admin UI shows "set" / "not set", never the value. API responses never include credentials.
- Outbound requests to admin-supplied URLs: `https:` only in production; resolve DNS and reject loopback, private, link-local, CGNAT, multicast and cloud-metadata addresses (IPv4 and IPv6), then connect to the checked IP so a DNS change can't swap it (no TOCTOU); no redirects to other hosts; 15 s timeout; response size cap.
- Every source route sits behind the existing `adminRoute()` (session + same-origin).
- Outbound rate limit per connection, reusing `rate_limits`.
- Playback is re-authorised on every play request from the DB, as `issuePlayUrl()` does today.

## 4. What each source can realistically do

| Source | Metadata | Media info | Playback for visitors | Licence check |
| --- | --- | --- | --- | --- |
| Internet Archive | Yes (`advancedsearch` + `metadata/{id}` APIs, no key needed) | Yes (file list with formats and sizes) | Yes, from archive.org URLs after licence verification and admin approval. Needs `archive.org` in CSP `media-src`. | Item `licenseurl` must be a Public Domain Mark, CC0, or a CC licence we can honour, **and** the admin confirms. Items with no licence field stay unplayable; being in a "public domain" collection is not enough. |
| TMDB | Yes, already integrated | No | No | n/a |
| Jellyfin | Yes (`/Items`, `ProviderIds` give TMDB/IMDb/TVDB) | Yes (`MediaSources`) | See decision 2 | Admin attestation per item, like uploads today |
| Plex | Yes (`/library/sections/*/all?includeGuids=1`) | Yes | See decision 2 | Same |
| Radarr | Yes (`/api/v3/movie`: tmdbId, imdbId, monitored, hasFile, quality) | File and quality info only | Never | n/a |
| Sonarr | Yes (`/api/v3/series`, `/api/v3/episode`) | Episode file info only | Never | n/a |

## 5. Test and evidence plan

The spec rules out mock data as evidence. Unit tests will still use recorded API responses to check parsing, but I will label them as parser tests and not cite them as proof that an integration works.

| Source | Real-system evidence I can produce myself |
| --- | --- |
| Internet Archive | Live API calls against archive.org |
| TMDB | Live API calls with the key already in `.env` |
| Jellyfin, Radarr, Sonarr | Run the real server software in local Docker containers, put one public-domain film in the library, and sync against it. For local testing only, the SSRF guard gets an explicit dev-only allowlist for `localhost`. |
| Plex | Needs your Plex account. A Plex Media Server has to be claimed with a plex.tv account, and sign-in goes through plex.tv. Without that, I can build it but can't prove it works. |

## 6. Decisions needed before Phase 2

1. **Who owns connections?** (a) The admin only, matching the PRD; recommended. (b) Add visitor accounts with their own connections and private catalogues. That is a separate, large project.
2. **Jellyfin and Plex playback.** (a) Catalogue and inventory only for visitors, plus admin-only preview in the dashboard; recommended. (b) A local `pnpm import-from-jellyfin` / `-plex` script that copies a licensed file into R2 through the existing verify-and-publish pipeline, so visitors play our copy. (c) Public streaming straight from your server with a token in the URL. I advise against (c): it exposes the token and breaks spec section 11.
3. **Internet Archive playback.** (a) Play from archive.org after verification; recommended, no storage cost. (b) Copy approved files into R2.
4. **TV scope.** Store series, seasons and episodes from Sonarr, Jellyfin and Plex as catalogue data now (recommended), and leave hosted TV episode playback for later?
5. **Encryption key.** Add `SOURCES_ENCRYPTION_KEY` (32 random bytes) to `.env` and to Vercel. Rotating it means re-entering the stored credentials.
6. **Plex test account.** Can you provide a Plex account and server for Phase 6 testing, or should Plex be built and left marked "not verified against a real server"?

## 7. What was built (Phases 2–11)

| Phase | Where |
| --- | --- |
| 2. Database and provider architecture | Migration `drizzle/0004_media_sources.sql` (5 tables, 7 enums; existing tables untouched). Provider interface `src/lib/sources/core/types.ts`, registry `src/lib/sources/registry.ts`, credential encryption `core/secrets.ts`, SSRF guard `core/net-guard.ts` + `core/safe-fetch.ts`, JSON client with retries and per-connection rate limit `core/http.ts`, `connections.ts`. |
| 3. Internet Archive | `providers/internet-archive/`. Scrape API for the catalogue, metadata API per item. Licence field is read as a hint only; the admin verifies with written evidence. Taken-down ("dark") and deleted items are detected. |
| 4. TMDB | `src/lib/tmdb.ts`: `/find` by IMDb/TVDB id, TV search, catalogue records with credits (TV uses aggregate credits) and external ids. Enrichment job `enrichEntries()`. |
| 5. Jellyfin | `providers/jellyfin/`. Username + password is exchanged for a token (password not stored), or an API key. Movies, series, seasons, episodes, provider ids, media streams. |
| 6. Plex | `providers/plex/`. Official plex.tv PIN sign-in, server and remote https address chosen from the account's resources, server token kept server-side. Sections paged per type. |
| 7. Radarr | `providers/radarr/`. `/api/v3/movie`: ids, monitored, hasFile, quality, media info. |
| 8. Sonarr | `providers/sonarr/`. Series, seasons, episodes with file and monitoring state; episodes fetched 10 series per page. |
| 9. Unified catalogue | `catalog/match.ts` (rules), `catalog/entries.ts` (entries, matching, review, enrichment), `sync/run.ts` (resumable sync, removals confirmed per item, admin decisions preserved). |
| 10. Playback and frontend | `playback/state.ts` (the five facts), `playback/authorize.ts` (re-checked with the source on every play), `public.ts`, `/stream/[id]`, `/api/sources/play/[itemId]`, Watch links via `streamable()` in `src/lib/catalogue.ts`, CSP for archive.org. Admin: `/b62125458/sources`, `/sources/[id]`, `/sources/review`. |
| 11. Testing and deployment | Unit tests below; scheduled jobs `/api/jobs/source-sync` and `/api/jobs/source-metadata` in `.github/workflows/jobs.yml`. |

### Evidence (30 Nov 2026, local dev server)

| Source | Tested against | Result |
| --- | --- | --- |
| Internet Archive | Live archive.org | 7,668 items synced. A 1916 film matched to TMDB, licence verified, playback on; its Watch button appeared, `/stream/28` played the archive.org file in Chrome (no CSP errors). Unverified items: 404. Disabling the connection removed the Watch button at once. |
| TMDB | Live API | `/find`, search and catalogue records for 3 movies and 1 series (cast, crew, ids, posters). |
| Jellyfin | Real Jellyfin server (Docker), placeholder video files | Password sign-in (password not stored), movie + series + season + episode synced with TMDB/IMDb/TVDB ids. Revoked session → `auth_expired`; replacing credentials → `ok`. |
| Radarr | Real Radarr 7.0.3 (Docker) | 2 movies (one with file, one monitored without). Wrong key and wrong app refused. Movie deleted in Radarr → marked removed after its own API confirmed the 404. |
| Sonarr | Real Sonarr 4.0.20 (Docker) | 1 series, 6 seasons, 195 episodes, file state per episode. Server stopped → `error` "Could not reach the server: ECONNREFUSED". |
| Plex | Not tested | Needs a Plex account and server. Code follows Plex's documented PIN flow and library endpoints; parser tests only. |

De-duplication on real data: Nosferatu from Jellyfin and Radarr share one catalogue entry (TMDB 653); The Twilight Zone from Jellyfin and Sonarr share one (TMDB 6357).

Problems found by these tests and fixed: archive.org's scrape API returns wrong totals for small pages and is sometimes slow (page size 250, 30 s timeout, retries, resumable runs, and removals confirmed per item); a manual match was undone by the next sync (new `confirmed` status); connections that failed their first test were being saved (now refused); retired CC public-domain URLs weren't recognised.

### Known limits

- Visitor playback exists only for Internet Archive items. Jellyfin and Plex items show "open in source" links for people with their own access.
- Matching 7,000+ archive titles by TMDB search takes many runs; it continues on each scheduled sync.
- Servers must be reachable from the internet over https. `SOURCES_ALLOW_PRIVATE_HOSTS=true` lets local development reach localhost and is ignored in production.
