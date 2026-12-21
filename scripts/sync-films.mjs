// Builds app/_data/films.json with the TMDB details for every playable film.
// Edit app/_data/youtube-films.json, then run pnpm sync-films with TMDB_API_KEY or TMDB_READ_TOKEN.
// Films TMDB no longer knows are dropped and listed at the end.
import { readFileSync, writeFileSync } from "node:fs";

const key = process.env.TMDB_API_KEY;
const token = process.env.TMDB_READ_TOKEN;
if (!key && !token) throw new Error("Set TMDB_API_KEY or TMDB_READ_TOKEN");

const dataDir = new URL("../app/_data/", import.meta.url);
const embeds = process.argv[2] === "--embeds";
const sourceFile = embeds ? "embed-sources.json" : "youtube-films.json";
const outputFile = embeds ? "embed-films.json" : "films.json";
const list = JSON.parse(readFileSync(new URL(sourceFile, dataDir), "utf8"));

async function verifyEmbed({ kind, tmdbId, playback }) {
  if (!Number.isSafeInteger(tmdbId) || tmdbId < 1 || !["movie", "tv"].includes(kind)) {
    throw new Error(`Invalid TMDB reference: ${kind}/${tmdbId}`);
  }
  if (playback?.provider === "youtube-playlists") {
    const seasons = playback.seasons ?? [];
    if (kind !== "tv" || !seasons.length || new Set(seasons.map((s) => s.number)).size !== seasons.length ||
        seasons.some(({ number, playlistId }) => !Number.isSafeInteger(number) || number < 1 || !/^[\w-]{10,80}$/.test(playlistId))) {
      throw new Error(`Invalid YouTube seasons for TMDB ${tmdbId}`);
    }
    return;
  }
  if (playback?.provider !== "internet-archive" || !/^[\w.-]+$/.test(playback.identifier)) {
    throw new Error(`Invalid Internet Archive source for TMDB ${tmdbId}`);
  }
  const response = await fetch(`https://archive.org/metadata/${encodeURIComponent(playback.identifier)}`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Internet Archive ${playback.identifier}: HTTP ${response.status}`);
  const item = await response.json();
  if (item.metadata?.mediatype !== "movies" || !item.files?.some((file) => /\.(mp4|webm)$/i.test(file.name) && file.private !== "true")) {
    throw new Error(`Internet Archive ${playback.identifier} has no public video files`);
  }
}

async function tmdb(path) {
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  url.searchParams.set("language", "en-US");
  if (!token) url.searchParams.set("api_key", key);
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: AbortSignal.timeout(20_000) });
    } catch (err) {
      if (attempt < 5) {
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
        continue;
      }
      throw err;
    }
    if (res.ok) return res.json();
    if (res.status === 404) return null;
    if ((res.status === 429 || res.status >= 500) && attempt < 5) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      continue;
    }
    throw new Error(`TMDB ${path}: HTTP ${res.status}`);
  }
}

const films = [];
const missing = [];
for (let i = 0; i < list.length; i += 10) {
  const batch = list.slice(i, i + 10);
  if (embeds) await Promise.all(batch.map(verifyEmbed));
  const details = await Promise.all(batch.map((f) => tmdb(`/${f.kind}/${f.tmdbId}`)));
  batch.forEach((f, j) => {
    const m = details[j];
    if (!m) return missing.push(f.tmdbId);
    films.push({
      tmdbId: f.tmdbId,
      kind: f.kind,
      ...(embeds ? { playback: f.playback } : { youtubeId: f.youtubeId }),
      title: m.title ?? m.name ?? "Untitled",
      year: (m.release_date || m.first_air_date || "").slice(0, 4) || null,
      posterPath: m.poster_path ?? null,
      backdropPath: m.backdrop_path ?? null,
      rating: m.vote_average ? Math.round(m.vote_average * 10) / 10 : null,
      overview: m.overview ?? "",
      runtime: m.runtime ?? null,
      genres: (m.genres ?? []).map((g) => g.name),
    });
  });
  process.stdout.write(`\r${Math.min(i + 10, list.length)}/${list.length}`);
}

if (embeds && missing.length) throw new Error(`Missing TMDB titles: ${missing.join(", ")}`);
writeFileSync(new URL(outputFile, dataDir), JSON.stringify(films, null, embeds ? 2 : undefined) + "\n");
console.log(`\nWrote ${films.length} titles to app/_data/${outputFile}`);
if (missing.length) console.log(`Not on TMDB (dropped): ${missing.join(", ")}`);
