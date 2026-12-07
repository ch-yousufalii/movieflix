# MovieFlix — Streaming Platform PRD

Nov 29, 2026 · @ch.yousufali

## Overview and goals

MovieFlix lets visitors watch a licensed library of about 1,000 titles, and gives the owner one dashboard to add each title: search TMDB, upload one compressed video to Cloudflare R2, publish.

The public site wraps videos the owner hosts in TMDB metadata: posters, cast, genres, ratings and trailers. The dashboard is the most important part of v1, because every title on the site gets there through it.

**Goals for v1**

1. The owner adds a title in four steps: search TMDB, pick the match, upload the compressed file, publish.
2. The file the owner uploads is the file viewers play. The system proves it with a checksum and a test playback before a title can go live.
3. The 1,000-title library runs on free tiers wherever the providers allow it. The domain is the only planned recurring cost (caveats in Cost model and Legal and compliance).
4. The app is production-ready: protected admin, expiring video URLs, error handling, backups and monitoring.

| Metric | Target | Measured by |
| --- | --- | --- |
| Titles live at launch | 1,000 | Count of published titles in the database |
| Upload integrity | 100% of published titles pass checksum and test playback | Publish gate in the dashboard |
| Playback start time | 3 s or less on a 10 Mbps connection | Player timing events |
| Playback failures | Under 1% of play attempts | Player error events |
| Recurring infrastructure cost | $0 apart from the domain | Monthly provider bills |

The targets are proposals for the owner to confirm.

## Assumptions and open questions

Three answers change this plan the most: how big the files really are, whether the anime are movies or series, and whether ads will run. Each row shows the default this PRD uses until the owner confirms.

| # | Question | Why it matters | Default in this PRD |
| --- | --- | --- | --- |
| 1 | Is the library about 7 GB in total, or about 7 GB per title? | 7 GB across 1,000 titles is about 7 MB each, far smaller than a normal film. Either the total is larger or the files are very short. In total it fits R2's 10 GB free storage; per title it does not. | Dashboard shows storage used against the 10 GB free limit. Cost section covers both cases. |
| 2 | Are the titles movies or series with episodes? | TMDB models movies and TV differently (seasons, episodes). Anime is often TV. | v1 supports movies only. The data model carries a media type so TV can follow. |
| 3 | Will ads run on the site? | TMDB's free API is for non-commercial use, and Vercel's free Hobby plan is non-commercial only. Ads change both. | Ad slots exist but stay switched off until hosting and the TMDB licence are settled. |
| 4 | Do the licences limit countries? | A country limit needs enforcement at the edge. | Worldwide in v1. Country rules are a later addition. |
| 5 | Do the anime need subtitles or several audio tracks? | Players need separate caption files for them. | Not in v1. Burned-in subtitles work as they are. |
| 6 | Who handles takedown and licence contact requests? | A public site needs a contact address. | Owner supplies an email for a contact page. |

Other decisions already made with the owner:

- No visitor accounts in v1. No login, watchlist or favourites for visitors.
- The admin dashboard still needs a login, because it can upload and delete.
- The owner compresses each video on their own machine before uploading. The dashboard does not transcode.

## Change on 29 Nov 2026: full TMDB catalogue

The owner asked for a Netflix-style site that shows the whole TMDB catalogue, not only hosted titles. This replaces the rule that search "never lists a title we do not host".

- Every movie and TV show on TMDB has a page at `/movie/<tmdb id>` or `/tv/<tmdb id>`: trailers (click to play), seasons and episodes, cast and crew with photos and person pages, user reviews, and more like this. The data is fetched from TMDB and cached on our server for hours.
- **Watch** appears only for titles the owner has uploaded, verified and published. Every other title shows "Not streaming on MovieFlix yet". The site never links to video sources it doesn't host.
- Hosting TV episodes (one verified video per episode) is still to do. TV pages show seasons and episodes from TMDB, but only movies can be uploaded today.

## Users and scope

V1 has two kinds of users: visitors who watch, and one admin (the owner) who manages the library.

| Role | What they do | Access |
| --- | --- | --- |
| Visitor | Browses, searches, opens a title page, plays the video | Public, no account |
| Admin | Searches TMDB, links titles, uploads videos, publishes, checks library health | Login required, one admin account |

**In scope for v1**

- Public site: home, browse by genre, search, title page, watch page, about and contact page.
- Admin dashboard: TMDB search and link, direct browser upload to R2 with resume, verification, publish and unpublish, bulk filename matching, library health.
- A full TMDB data pull for every linked title, stored in our database.
- Expiring signed video URLs that only the server can issue.
- Ad slots in the layout, switched off by default.
- SEO basics, TMDB attribution, takedown contact page.

**Out of scope for v1**

- Visitor accounts, watchlists, favourites, comments, ratings by visitors.
- Server-side transcoding and adaptive bitrate streaming. The owner uploads one finished MP4 per title.
- TV series and episodes, subtitle tracks, multiple audio tracks (see open questions 2 and 5).
- Country restrictions, DRM, payments, mobile apps.

## Public website requirements

The public site shows only titles that are published, and every page works without JavaScript except the player.

| Page | Route | Content | Requirements |
| --- | --- | --- | --- |
| Home | `/` | Featured title, rows for Recently added, Top rated, and one row per popular genre | Server-rendered. Rows list published titles only. |
| Browse | `/browse` | Grid of titles with filters for genre, year, rating and sort order | Filters live in the URL so results can be shared. 24 titles per page. |
| Search | `/search?q=` | Results from our own library only | Matches English and original titles, tolerates small typos, never lists a title we do not host. |
| Title | `/title/[id]-[slug]` | Poster, backdrop, overview, genres, runtime, rating, cast, trailer, similar titles | Similar titles are filtered to ones in our library, so no link leads to a dead end. Unpublished titles return 404. |
| Watch | `/watch/[id]` | Player and a short title summary | Published titles only. Requests a signed URL when the viewer presses play. |
| About | `/about` | TMDB attribution, contact and takedown email, terms, privacy | Required before launch. |

**Player behaviour**

1. The player calls the play API when the viewer presses play, never on page load, so a signed URL is only issued for real viewing.
2. It uses the browser's native video element on a single MP4, with `preload="metadata"` to keep R2 reads low. Seeking works through HTTP range requests.
3. The player stores the last position per title in the browser and offers to resume.
4. If the viewer seeks or the stream errors after the URL has expired, the player asks the play API for a new URL and continues from the same time, without a page reload. It checks the URL's age before a seek, because a media element cannot read the HTTP status of a failed request.
5. It supports keyboard control, fullscreen and a visible loading state. A failed load shows a message and a retry button.
6. The trailer is a click-to-load YouTube embed using the no-cookie domain, so nothing from YouTube loads until the viewer clicks.

## Admin dashboard requirements

The dashboard is the owner's only tool: every title enters the site by searching TMDB here, attaching one compressed MP4, and publishing.

| Screen | Route | What the admin does |
| --- | --- | --- |
| Login | `/admin/login` | Signs in with the single admin account. |
| Library | `/admin` | Sees every title with its status (draft, uploading, verifying, ready, published, unpublished, error), file size, TMDB id and last update. Filters by status. Sees storage used against the 10 GB free limit. |
| Add title | `/admin/titles/new` | Types a name (and optional year), sees TMDB results with poster, year and overview, picks one. The system creates a draft and pulls the full TMDB record. |
| Title editor | `/admin/titles/[id]` | Reviews TMDB data, overrides title, overview or poster, uploads or replaces the video, runs verification and test playback, records the licence note, publishes or unpublishes, refreshes from TMDB. |
| Bulk import | `/admin/import` | Selects many files or pastes a list of file names. The system cleans each name, searches TMDB and proposes a match with a confidence score. |
| Review queue | `/admin/matching` | Fixes low-confidence and unmatched files: each row has a TMDB search box and a confirm button. |
| Health | `/admin/health` | Sees missing objects, database rows without a video, stray objects in R2, stale TMDB data and failed uploads. |

**Upload requirements**

1. The browser uploads straight to R2 using presigned multipart URLs. The video never passes through the Next.js server.
2. Accepted file: `.mp4` with H.264 video and AAC audio. Anything else is rejected with a reason before upload starts.
3. Uploads are resumable. The upload id and finished parts are saved in the database, so a closed tab or a lost connection resumes from the last finished part.
4. The dashboard shows progress, speed and time left, and offers pause, resume and cancel. Cancel aborts the multipart upload so unfinished parts do not stay in storage.
5. Each upload writes to a new object key, `videos/<tmdb id>/<random id>.mp4`. The key is chosen by the server, never by the browser, and an existing object is never overwritten.
6. When an upload finishes, the dashboard runs verification (see Upload and playback pipeline) and shows a plain pass or fail report.
7. Replacing a video uploads and verifies the new object first. The old object is deleted only after the new one is verified and active.

**Publishing rules**

- A title can be published only when it has a verified video, TMDB data, and the admin has ticked the licence confirmation.
- Unpublishing hides the title from the site and from the play API immediately. The video stays in R2.

## Upload and playback pipeline

The file the admin uploads is the only file a viewer can ever play, and four rules make that true.

1. **One key per upload.** The server picks a fresh object key for every upload and saves it on the video record only after verification passes.
2. **Signed keys only.** The play API signs the key saved on the title's active, verified video and nothing else. Browsers never send a key.
3. **Immutable objects.** Replacing a video means a new key. An object is never overwritten, so a cached or half-written file cannot be served in place of the new one.
4. **Nightly check.** A scheduled job reads the size of every active object. A missing object or a size mismatch sets the title to error and hides it. 1,000 titles means about 30,000 reads a month, inside R2's free 10 million.

&#91;embedded content: upload and playback flow · 2 gates, 2 loops\]

A file reaches viewers only after the five checks pass and the admin publishes it. Every play request is signed for the stored key, and the player asks again when the URL expires.

**Compression (done by the owner before upload)**

The dashboard does not re-encode. The owner exports each file once with a command like the one below, then uploads the result. `+faststart` moves the index to the front of the file so playback starts without downloading the whole thing. `-tune animation` suits anime. Lower `-crf` keeps more quality and makes a bigger file, and 18 to 23 is the usual range, so test three titles by eye before running the whole library.

```bash
ffmpeg -i input.mkv -c:v libx264 -preset slow -crf 22 -tune animation -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart output.mp4
```

**Verification after each upload**

1. The object size in R2 equals the size of the file on the admin's computer.
2. The content type is `video/mp4`. The type is part of the signed upload request, so a different type fails.
3. The first 64 KiB starts with a valid MP4 header, and the index (`moov`) comes before the media data (`mdat`). If not, the report warns that playback will start slowly and shows the ffmpeg flag to fix it.
4. Duration, resolution and codecs are read from the file and saved on the video record. Anything other than H.264 and AAC fails.
5. A SHA-256 of the local file, computed in the browser, is saved with the record for audit. The server cannot cheaply re-hash a multi-gigabyte object, so size, header and test playback are the proof of a good copy.
6. The admin presses Test playback, watches the start and a seek to the middle through a real signed URL, and confirms.

**Signed URLs**

The play API issues an R2 presigned GET URL that expires after 30 minutes. The lifetime is a setting, with the owner's 30 minutes as the default. Per [Cloudflare's presigned URL documentation](https://developers.cloudflare.com/r2/api/s3/presigned-urls/), a URL can expire between 1 second and 7 days, can be reused until it expires, and works only on the account's S3 API domain, not on a custom domain. Authenticated access on a custom domain needs WAF validation, which that page says requires a Pro plan or higher.

So v1 plays video from the S3 endpoint with no CDN cache. [R2 egress is free](https://developers.cloudflare.com/r2/pricing/) on that path. Load testing in milestone 5 must confirm the endpoint holds up under real viewing, and a custom domain with token validation is the planned upgrade if it does not.

A signed URL is a bearer token: anyone holding it can download the file until it expires. Expiry limits link sharing, not copying. A viewer can still screen-record or save a file while a URL is valid, and stopping that takes DRM, which is out of scope.

## TMDB integration

When the admin links a title, the system pulls everything TMDB has for it in one request and stores the whole response, so public pages never wait on TMDB and keep working if TMDB is down.

| Data | TMDB endpoint | Shown on the site in v1 |
| --- | --- | --- |
| Search | `GET /search/movie` | Admin only |
| Full record: details, videos, credits, images, keywords, recommendations, similar, release dates, external ids, reviews, watch providers | `GET /movie/{id}` with `append_to_response` | Title, original title, tagline, overview, date, runtime, genres, rating, poster, backdrop, logo, top 12 cast and the director, trailer, content rating, similar titles |
| Franchise | `GET /collection/{id}` | Other parts of a franchise that are in our library |
| Genre list | `GET /genre/movie/list` | Genre filters |
| Image sizes and base URL | `GET /configuration` | Used to build image URLs |

Everything else in the stored record (reviews, keywords, watch providers, recommendations) is kept for later use but not displayed in v1.

**Storage and refresh**

- The full response is saved as JSON on the title, with a fetched-at time.
- A scheduled job refreshes any title whose data is older than 30 days, and the admin can refresh one title by hand. Bulk jobs throttle themselves and back off when TMDB answers HTTP 429.
- TMDB's terms may limit how long data can be kept without refreshing. Third-party sources cite six months, but I could not open TMDB's [API terms](https://themoviedb.org/api-terms-of-use) to confirm, so the owner must read them before launch. A 30-day refresh sits well inside that.
- Images are loaded from TMDB's image CDN at the sizes TMDB offers. The site does not copy them into R2, and it skips Next.js image optimisation so image traffic does not use up a host's transformation quota.
- Titles show the English name with the original-language name beside it, and search matches both.

**Matching files to TMDB**

Bulk import turns a file name like `Some.Movie.2019.1080p.BluRay.x264.mp4` into a TMDB match in four steps.

1. Clean the name: drop the extension, release tags, group names and resolution, turn dots and underscores into spaces, and read a four-digit year if there is one.
2. Search TMDB with the cleaned title and year.
3. Score each result by how closely its English and original titles match the cleaned title, with a bonus when the year agrees.
4. Auto-match only when the best score clears a high threshold and leads the runner-up by a clear margin. Everything else goes to the review queue with its top candidates.

Auto-matched files still show in the queue as "auto" for a spot check, and no title is ever published by matching alone. The targets are at least 85% auto-matched with at least 99% of those correct on a 100-file sample, which the owner should confirm once real file names are known.

TMDB's [API FAQ](https://developer.themoviedb.org/docs/faq) sets attribution and commercial-use rules. They are covered in Legal and compliance.

## Architecture and tech stack

&#91;embedded content: architecture · 6 components, 2 direct video paths\]

The Next.js server never handles video bytes. It signs URLs, and the browsers talk to R2 directly, so heavy video traffic cannot overload the host.

| Layer | Choice | Why |
| --- | --- | --- |
| App | Next.js (App Router) with TypeScript | Pages and API routes in one codebase, with server rendering for SEO. |
| Styling | Tailwind CSS | Fast, consistent interface work. |
| Database | Postgres on Neon's free plan | The checked free allowance covers this library. Any Postgres works. |
| ORM | Drizzle | Schema written in TypeScript, close to SQL, small. Prisma is an acceptable alternative, decided in milestone 0. |
| Video storage | Cloudflare R2, private bucket, used through the S3 API with the AWS SDK for JavaScript | Free egress, presigned multipart uploads and signed downloads. |
| Admin login | One account, hashed password, session cookie | No visitor accounts are needed in v1. |
| Validation | Zod | One schema for every request body. |
| Jobs | Scheduled calls to the `/api/jobs/*` routes from a scheduler such as GitHub Actions | No separate worker process to run. |
| Hosting | Vercel Hobby while non-commercial. A plan that allows commercial use once ads run. | See Cost model and Legal and compliance. |
| Quality | Vitest, Playwright, ESLint and TypeScript checks in CI | Covers the acceptance criteria. |

## Data model

Postgres holds seven tables. The link between TMDB and Cloudflare is the `tmdb_id` on `titles` and the `r2_key` on `video_assets`.

| Table | Key fields | Rules |
| --- | --- | --- |
| `titles` | id, tmdb\_id (unique), media\_type (`movie`), slug (unique), title, original\_title, overview, release\_date, runtime, vote\_average, popularity, poster\_path, backdrop\_path, status, license\_confirmed, license\_note, published\_at, tmdb\_fetched\_at, tmdb\_data (full TMDB JSON), overrides (admin edits as JSON) | One row per TMDB movie. Admin overrides win over TMDB values. Public queries always filter on `status = published`. |
| `genres` | id (TMDB genre id), name | Filled from the TMDB genre list. |
| `title_genres` | title\_id, genre\_id | Many-to-many link. |
| `video_assets` | id, title\_id, r2\_key (unique), size\_bytes, content\_type, duration\_seconds, width, height, video\_codec, audio\_codec, sha256, etag, faststart, status, is\_active, verified\_at | A title has at most one active asset, enforced by a partial unique index. Only a verified asset can be active. |
| `uploads` | id, asset\_id, r2\_upload\_id, part\_size, total\_parts, parts (finished part numbers and ETags), status, expires\_at | Resume state for multipart uploads. A cleanup job aborts open uploads older than 7 days. |
| `match_candidates` | id, source\_name, cleaned\_title, cleaned\_year, tmdb\_id, score, status, title\_id | Created by bulk import. Status is `auto`, `needs_review`, `confirmed` or `rejected`. |
| `audit_log` | id, action, title\_id, detail (JSON), created\_at | One row for every admin change. |
| `play_events` | id, title\_id, event, detail, created\_at | Events are `play_start`, `play_error` and `url_refresh`. They feed the playback failure metric and are kept 90 days. |

**Title status flow**

`draft` to `uploading` to `verifying` to `ready` to `published`, with `published` and `unpublished` switching both ways. Any status can move to `error`, which hides the title until the admin fixes it.

**Indexes**

- `titles(status, published_at desc)` for the home and browse pages.
- A trigram index on `title` and `original_title` for typo-tolerant search.
- `video_assets(title_id) where is_active` for the play API.

## API surface

Public pages read the database directly in server components, so the only public API is the play endpoint. Every admin route needs a valid admin session.

| Route | Method | Who | Purpose |
| --- | --- | --- | --- |
| `/api/play/[titleId]` | POST | Public, rate limited | Returns `{ url, expiresAt }` for a published title. Signs only the key on the active verified video. |
| `/api/admin/tmdb/search` | GET | Admin | Searches TMDB by name and optional year. |
| `/api/admin/titles` | POST | Admin | Creates a draft from a TMDB id and pulls the full record. |
| `/api/admin/titles/[id]/refresh` | POST | Admin | Re-pulls TMDB data for one title. |
| `/api/admin/titles/[id]/upload/init` | POST | Admin | Takes file name, size and content type. Creates the asset and the R2 multipart upload and returns the part size. |
| `/api/admin/uploads/[id]/parts` | POST | Admin | Returns presigned URLs for the requested part numbers. |
| `/api/admin/uploads/[id]/complete` | POST | Admin | Takes the part numbers and ETags and completes the upload. |
| `/api/admin/uploads/[id]/abort` | POST | Admin | Cancels the upload and frees unfinished parts. |
| `/api/admin/assets/[id]/verify` | POST | Admin | Runs the verification checks and returns the report. |
| `/api/admin/assets/[id]/preview` | POST | Admin | Returns a short-lived signed URL for test playback, even before publishing. |
| `/api/admin/titles/[id]/publish` | POST | Admin | Publishes or unpublishes. Enforces the publishing rules. |
| `/api/admin/assets/[id]` | DELETE | Admin | Deletes a video object and its record. |
| `/api/admin/import/scan` | POST | Admin | Cleans file names and proposes TMDB matches. |
| `/api/admin/matching/[id]/confirm` | POST | Admin | Confirms or rejects one match. |
| `/api/admin/health` | GET | Admin | Returns library health findings. |
| `/api/jobs/refresh-tmdb` and `/api/jobs/nightly-check` | POST | Scheduler only | Protected by a secret header. Refresh stale TMDB data and check every active object. |

**R2 bucket settings that the browser upload depends on**

- Public access stays off. The bucket has no public domain and `r2.dev` access is disabled.
- CORS allows only the admin site's origin, the `PUT` method, and exposes the `ETag` response header, because the browser must collect each part's ETag to complete the upload.
- Part size is fixed per upload at 16 MiB, so a file up to about 156 GiB fits within the 10,000-part limit. R2 expects every part but the last to be the same size, and the limits come from [R2's documentation](https://developers.cloudflare.com/r2/platform/limits/).

## Security

Removing visitor accounts does not remove the need for a locked admin: anyone who reaches the dashboard can upload and delete, so the admin login is the most important control in v1.

| Area | Requirement |
| --- | --- |
| Admin login | One admin account. Password stored as a strong hash (argon2 or bcrypt). Session in an HttpOnly, Secure, SameSite cookie that expires after 8 hours. Login limited to 5 attempts a minute per IP. Optional one-time-code second factor in a later release. |
| Admin requests | Every `/admin` page and `/api/admin` route checks the session on the server. State-changing routes also check the request origin. |
| R2 credentials | A bucket-scoped API token with object read and write only, kept in server environment variables. Never in the browser and never with a `NEXT_PUBLIC_` prefix. |
| Bucket | Private. No custom public domain and no `r2.dev` access. A plain request for an object key without a signature must fail. |
| Upload URLs | Keys are chosen by the server. The content type is part of the signature, so only `video/mp4` uploads succeed. Part URLs expire in one hour. CORS lists only the admin origin. |
| Play URLs | Issued only for published titles, only for the stored key, 30-minute lifetime, and rate limited per IP (30 requests a minute). |
| TMDB token | Server-side only, used in route handlers and jobs. |
| Input and database | All input validated with a schema library. Database access through the ORM with parameters, never string-built SQL. |
| Browser protections | Content Security Policy that allows media only from the R2 S3 host and frames only from the YouTube no-cookie domain. HSTS. No inline scripts without a nonce. |
| Audit and recovery | Every admin action logged. Nightly database export saved to a separate R2 bucket. The owner keeps the original uncompressed files, so videos can be rebuilt. |

Cloudflare's documentation tells readers to [treat presigned URLs as bearer tokens](https://developers.cloudflare.com/r2/api/s3/presigned-urls/), to restrict the content type and to limit browser origins with CORS, and the rules above follow that advice.

## Non-functional requirements

The site must feel fast on a phone, rank in search, and keep working when TMDB or the database is slow.

| Area | Requirement |
| --- | --- |
| Page speed | Largest Contentful Paint of 2.5 s or less at the 75th percentile on a mid-range phone over 4G, for home and title pages. |
| Caching | Home, browse and title pages are cached and rebuilt when the admin publishes, unpublishes or edits a title, so most visits never touch the database. |
| Playback | Playback starts within 3 s on a 10 Mbps connection. A seek resumes within 3 s. |
| Browsers | Latest two versions of Chrome, Edge, Firefox and Safari, including iOS Safari. H.264 with AAC is required because every one of them plays it. |
| SEO | Unique title and description per page, Open Graph images, `Movie` structured data, sitemap listing every published title, robots file, canonical URLs. |
| Accessibility | WCAG 2.2 AA basics: keyboard-operable player and menus, visible focus, alt text for posters, sufficient contrast. |
| Resilience | TMDB outage: pages render from stored data. Database cold start: Neon's free plan suspends compute after 5 minutes idle and wakes within a few hundred milliseconds, which cached pages hide. Every route has an error page. |
| Observability | Structured server logs, an error tracker, an uptime check on the home page and the play API, and the `play_events` table for failures. |
| Privacy | No tracking cookies in v1. If ads are switched on, a consent banner is required first. |
| Maintainability | TypeScript throughout, lint and type checks in CI, migrations in version control, a README with setup and a runbook for the nightly check. |

Neon's free-plan behaviour is from [Neon's plan limits page](https://neon.com/faqs/free-plan-limits-and-quotas).

## Cost model

MovieFlix can run on free tiers while it stays non-commercial and small. Turning on ads moves both TMDB and hosting off their free paths, and a library larger than 10 GB moves storage off it too. Figures below are from the providers' own pages, checked on 29 November 2026.

| Service | Free allowance | Beyond free | Note for MovieFlix |
| --- | --- | --- | --- |
| [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/) storage | 10 GB-month | $0.015 per GB-month | Depends on the compressed library size (open question 1). |
| R2 writes (Class A) | 1 million a month | $4.50 per million | One write per 16 MiB part. A 1 TB library is about 60,000 writes, once. |
| R2 reads (Class B) | 10 million a month | $0.36 per million | Each viewing makes many range reads. The nightly check adds about 30,000 a month. Measure real viewing in milestone 5. |
| R2 egress | Free | Free | Applies to the S3 API, Workers API and `r2.dev`. Other metered services connected to the bucket can still charge. |
| [Neon Postgres](https://neon.com/faqs/free-plan-limits-and-quotas) | 1 GB storage and 100 CU-hours per project | $0.35 per GB-month and $0.106 per CU-hour on the Launch plan | The stored TMDB records for 1,000 titles are estimated at 0.1 to 0.3 GB. |
| [Vercel Hobby](https://vercel.com/docs/limits/fair-use-guidelines) | Non-commercial personal use only | Pro or Enterprise plan for any commercial use | Hobby includes 5,000 image transformations a month, which the site avoids by loading TMDB images directly. |
| [Cloudflare Workers](https://developers.cloudflare.com/workers/platform/pricing/) | 100,000 requests a day and 10 ms CPU per request | Paid plan, shown with a $5.00 subscription in Cloudflare's example | Alternative host through the OpenNext adapter. 10 ms of CPU is tight for server rendering, so caching is essential. I did not check whether its free plan allows commercial use. |
| [TMDB API](https://developer.themoviedb.org/docs/faq) | Free for non-commercial use with attribution | Commercial licence by request, no public price | Needed if ads or other revenue make the project commercial. |
| Domain | None | Yearly registrar fee | The one planned cost. |

**R2 storage cost by compressed library size**

| Library size | Storage cost per month |
| --- | --- |
| 7 GB | $0.00 |
| 100 GB | $1.35 |
| 500 GB | $7.35 |
| 1,000 GB (1 TB) | $14.85 |
| 2,000 GB (2 TB) | $29.85 |
| 3,000 GB (3 TB) | $44.85 |

Each figure is (size minus 10 GB) times $0.015. The 1 TB row matches Cloudflare's own worked example. Storage is billed on the average of daily peaks over 30 days, so replacing a video briefly holds both copies.

**What changes the bill**

- Storage passing 10 GB, or reads passing 10 million a month.
- Neon storage nearing 1 GB, or compute passing 100 CU-hours.
- Ads or any revenue: this needs a TMDB commercial licence and a paid hosting plan. I have no price for either, so the owner must ask TMDB and check current hosting prices.
- Hobby usage guidelines of 100 GB of transfer and 1 million function calls a month, which cached pages and direct video URLs keep far below.

## Legal and compliance

The owner states that every title is licensed. The product records that claim per title, and the third-party terms below decide whether ads can run. This section is a checklist, not legal advice.

**Licences**

- Each title carries a licence confirmation tickbox and a free-text licence note (who granted it, a reference or link, an end date if there is one). Publishing is blocked until the box is ticked.
- The admin can unpublish any title in one click, which removes it from the site and the play API at once.
- The About page lists a contact email for rights and takedown requests, and the owner commits to a response process.

**TMDB**

- TMDB's [API FAQ](https://developer.themoviedb.org/docs/faq) says a project is commercial if its primary purpose is to create revenue for the owner. The API is free only for non-commercial use, and commercial use needs a licence from TMDB. An ad-supported streaming site is likely to count as commercial, so the owner should contact TMDB before ads go live.
- Attribution is required. The site must show the notice "This product uses the TMDB API but is not endorsed or certified by TMDB." and an approved TMDB logo, in the About or Credits section, less prominent than MovieFlix's own logo. The site refers to the source only as "TMDB" or "The Movie Database". The footer carries a short form of the notice on every page.
- Data retention: read TMDB's API terms on caching before launch (see TMDB integration). The 30-day refresh is designed to stay inside any such limit.

**Hosting**

- Vercel's [fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines) restrict the Hobby plan to non-commercial personal use, and require a Pro or Enterprise plan for commercial use. If ads run, host on a paid plan or on another provider whose terms allow it.
- The plan relies on R2 for storing and serving video. I did not review Cloudflare's service terms on video delivery, so the owner should read them before launch.

**Site policies**

- Terms of use, privacy policy and a contact page are live before launch.
- If ads are switched on, a consent banner appears before any ad or tracking script loads.
- Trailer embeds use YouTube's no-cookie domain and load only after a click.

## Milestones

&#91;embedded content: roadmap · 6 phases, 6 gates\]

The weeks are estimates for one developer and assume the open questions are answered in week 1. A phase starts only when the previous gate has passed. The upload pipeline carries the most risk, so it gets its own phase before the public site depends on it.

## Acceptance criteria and test plan

V1 is done when every row below passes on the staging site with real files, not only in automated tests.

| ID | Scenario | Pass condition |
| --- | --- | --- |
| AC-1 | Admin adds a title: searches TMDB, picks a result, uploads a compressed MP4, verifies, publishes | Title appears on the public site with TMDB data, and its watch page plays the uploaded file. |
| AC-2 | Upload integrity | Object size in R2 equals the local file size. The verification report shows size, header, codec and duration checks as passed. |
| AC-3 | Resume | Closing the tab at about 50% and reopening continues from the last finished part, without re-sending finished parts. |
| AC-4 | Slow-start file | An MP4 with its index at the end is flagged with the ffmpeg fix before it can be published. |
| AC-5 | Wrong file type | A non-MP4 file, or an MP4 with a codec other than H.264 and AAC, is rejected with a clear reason. |
| AC-6 | Publish gate | Publishing fails without a verified video, TMDB data or the licence tick. |
| AC-7 | Unpublish | After unpublishing, the title page and watch page return 404 and the play API refuses within one minute. |
| AC-8 | Signed URL expiry | A play URL older than 30 minutes is refused by R2. The player gets a new URL and resumes from the same time within 5 s. |
| AC-9 | Private bucket | A request to an object key without a signature fails. |
| AC-10 | Seeking | Seeking to 90% of a one-hour file resumes playback within 3 s on a 10 Mbps connection. |
| AC-11 | TMDB outage | With TMDB unreachable, public pages still render from stored data. |
| AC-12 | Matching accuracy | On a 100-file sample of real names, at least 85 files auto-match, and at least 99% of auto-matches are correct. |
| AC-13 | Admin access | Every admin page and route returns a redirect or 401 without a session. Upload URLs fail from another origin. |
| AC-14 | Attribution | The TMDB notice and approved logo appear in About, and the notice appears in the footer. |
| AC-15 | Devices | A published title plays on desktop Chrome, Android Chrome and iOS Safari. |
| AC-16 | Performance | Largest Contentful Paint of 2.5 s or less for home and title pages in a mobile Lighthouse run. |

**Test approach**

- Unit tests for the file name cleaner, match scoring, MP4 header parser and URL signing.
- Integration tests against a separate test bucket and test database.
- End-to-end browser tests for AC-1, AC-3, AC-6, AC-7 and AC-8.
- A load test of the play endpoint and R2 reads before launch.

**Definition of done**

All rows pass, 20 real titles are uploaded and watched on the three devices, the nightly check has run at least three nights without a false alarm, and the runbook covers rotating the R2 token, restoring the database and replacing a video.

## Risks and mitigations

The biggest risk is not technical: ads make the project commercial, and that changes the TMDB and hosting terms the zero-cost plan depends on.

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Ads make the site commercial | TMDB access could be withdrawn, and Vercel Hobby would no longer be allowed | Keep ads off until the owner has a TMDB commercial licence and a paid or otherwise permitted host. Ad slots exist but are disabled. |
| Library is larger than 7 GB | Storage cost rises above $0 (about $14.85 a month at 1 TB) | Confirm the real size now. The dashboard shows storage used against the free limit. |
| Presigned S3 endpoint is not cached by a CDN and its throughput is unproven | Slow starts or throttling under many viewers | Load test in milestone 5. Upgrade path is a custom domain with token validation, which Cloudflare says needs a Pro plan or higher. |
| Wrong TMDB matches in bulk import | Wrong poster or synopsis on a title | Score threshold with a clear-lead rule, review queue, no publishing by matching alone. |
| Flaky connection breaks a multi-gigabyte upload | Wasted time and half-written objects | Multipart upload with per-part retry, saved progress, resume and automatic cleanup of stale uploads. |
| File not optimised for streaming, or unsupported codec | Slow start or no playback in some browsers | Verification rejects non-H.264 and non-AAC files and warns when the index is at the end. |
| Admin account compromised | Attacker can upload or delete | Strong hash, login rate limit, short sessions, audit log, optional second factor later, original files kept offline. |
| Neon cold start after idle | First uncached request is a few hundred milliseconds slower | Cached pages serve most traffic. Accept the delay on the rest. |
| Cloudflare terms on video delivery not reviewed | Account action or forced plan change | Owner reads the terms before launch. Video is served from R2 only. |
| TMDB retention limits | Stored data becomes non-compliant | Read the terms, refresh every 30 days, support a full re-pull. |
| A licence is disputed | Takedown request | Per-title licence record, one-click unpublish, contact page, defined response process. |
