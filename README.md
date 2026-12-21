# MovieFlix

MovieFlix is a Next.js site for browsing movies, TV shows, and anime. TMDB provides search results, title details, trailers, and credits. Watch pages embed the YouTube videos listed in the playable catalogue.

## Local setup

Use Node.js 24 and pnpm.

```bash
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm dev
```

In `.env.local`, set `TMDB_READ_TOKEN` to your TMDB Read Access Token or `TMDB_API_KEY` to your v3 API key. When both are set, the app uses the read token. Open http://localhost:3000 and try searching for a title.

For production, configure the TMDB credential in the hosting dashboard and set `NEXT_PUBLIC_SITE_URL` to the canonical site URL. The current app runs with TMDB credentials and the checked-in catalogue.

## Playable catalogue

Edit `app/_data/youtube-films.json` to change which titles have a Watch page. Run `pnpm sync-films` to regenerate `app/_data/films.json` from TMDB. Review the changes to both files before committing them.

## Project layout

| Path | Purpose |
| --- | --- |
| `app/(site)/` | Public pages, including search, title details, and Watch pages |
| `app/_components/` | Shared UI |
| `app/_lib/catalogue.ts` | Cached TMDB searches, listings, and detail queries |
| `app/_lib/tmdb.ts` | Server-side TMDB client |
| `app/_lib/films.ts` | Playable catalogue and Watch links |
| `scripts/sync-films.mjs` | Playable catalogue sync |

## Checks

Run `pnpm lint`, `pnpm typecheck`, and `pnpm test` before submitting changes. Run `pnpm build` to verify the production build.

## Local admin

Set `LOCAL_ADMIN_ENABLED=true` in the ignored `.env.local`, run `pnpm build`, then `pnpm start:local`. Open http://127.0.0.1:3000/admin. This password-free build must stay on loopback. Do not publish its build directory. Vercel builds disable the page. Catalogue figures come from the build and change after a rebuild.

For visitor reports, enable the Google Analytics Data API and give a service account Viewer access to the Movieflix GA4 property. Set `GA4_PROPERTY_ID` to the numeric property ID and `GOOGLE_APPLICATION_CREDENTIALS` to an absolute path outside the project containing the service account JSON. Never put the key under public or in a NEXT_PUBLIC variable.

Local production writes an aggregate report at startup and every 18 hours while running. Run `pnpm admin:reports` to refresh immediately after setup. Insights shows the previous 14 complete days in the property's timezone. The Refresh button reloads the saved report. Open tabs reload every 18 hours and may pause while the device sleeps. No scheduled Vercel function is used.

### Encrypted scheduled reports

The Movieflix GA4 workflow on main checks every six hours and produces one encrypted snapshot per 18-hour UTC window. Manual dispatch always generates a new snapshot. Scheduled jobs can be delayed by GitHub. The private service account is stored in the Actions secret `GA4_VIEWER_JSON`. The public recipient certificate in `.github/ga4` encrypts reports before upload. Artifacts expire after three days. Keep the matching private key outside the repository at `~/.config/movieflix/report.key`.

With `GA4_EXTERNAL_REPORTS=true`, local production uses gh, unzip and OpenSSL to download and decrypt the latest report at startup and every 18 hours. If that fails or the snapshot is over 20 hours old, local production requests GA4 directly. The local server must stay bound to loopback. Never commit or deploy the decrypted JSON. Running `pnpm admin:reports` still fetches directly from GA4.

### Upload Streams

With FFmpeg's ffprobe installed, open http://127.0.0.1:3000/admin?view=upload-streams after starting local production. The static admin uses a separate loopback service on port 3011 to search TMDB and receive a selected video. For TV shows, choose View seasons, select a season (including Specials if present), then find the episode row. Each upload stores the TMDB series, season and episode IDs alongside the season and episode numbers. Use Browse video on the movie or episode row, optionally choose Browse subtitles and set its language, then click Upload. If automatic retries fail, Retry keeps the file selection until you leave the results. The R2 percentage updates as each part completes. Continue a season from Uploaded streams after reopening the dashboard. Replace video preserves existing subtitle tracks. The service stages the video under `.media-import/streams/` for validation and removes the temporary copy after transfer. It stores the private video and TMDB metadata in R2. Browser previews depend on codec support. Expand Subtitles to add one UTF-8 SRT or WebVTT file per language (2 MB maximum). The preview player reads the converted WebVTT tracks from R2. Use View title to test local playback. Select CC to choose a language or turn captions off. The local player gives R2 priority over a saved link for the same movie or episode. Private uploads do not change the public catalogue.

### Embed links and storage

Use Admin → Embed Links to add or edit a YouTube, Google Drive or Vimeo URL for a movie or individual TV episode. The local helper writes public/stream-links.json. Title pages read that static file. To publish new links after deploying the player, include the updated catalogue in a new deployment. All links in this file are public. Use shareable video URLs only. Removing an override restores the original title controls.

Green Edit link buttons identify existing catalogue movies and saved links. Reopen the editor to view or change a URL. Embedded players manage their own captions.

For local uploads, set R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY in `.media-import/r2.env` with file permissions 600. Restrict the R2 credentials to Object Read & Write for the private bucket. Restart local production after rotating keys. The meter counts current object sizes in this bucket and refreshes every five minutes and after uploads. The service rejects uploads exceeding 10 GB in this bucket. This guard cannot cap account billing, other writers, pending multipart uploads, or requests.
