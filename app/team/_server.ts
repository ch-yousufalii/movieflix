import "server-only";
import { randomUUID } from "node:crypto";
import {
  AbortMultipartUploadCommand, CompleteMultipartUploadCommand, CreateMultipartUploadCommand, DeleteObjectCommand, HeadObjectCommand,
  ListObjectsV2Command, ListPartsCommand, PutObjectCommand, UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { r2 } from "@/_lib/r2";

// The online half of the local admin's upload server (scripts/streams.mjs).

export const ALLOWANCE = 10_000_000_000;
export const PART_SIZE = 16 * 1024 * 1024;

export class Problem extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const fail = (status: number, message: string): never => { throw new Problem(status, message); };

export function store() {
  return r2() ?? fail(503, "Video storage isn't configured.");
}

async function tmdb(path: string, params: Record<string, string> = {}) {
  const url = new URL("https://api.themoviedb.org/3/" + path);
  const headers: Record<string, string> = {};
  if (process.env.TMDB_READ_TOKEN) headers.Authorization = "Bearer " + process.env.TMDB_READ_TOKEN;
  else if (process.env.TMDB_API_KEY) url.searchParams.set("api_key", process.env.TMDB_API_KEY);
  else fail(503, "TMDB credentials are missing.");
  url.searchParams.set("language", "en-US");
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
  if (!response.ok) fail(502, "TMDB could not load this title.");
  return response.json();
}

/* eslint-disable @typescript-eslint/no-explicit-any -- TMDB responses, narrowed to the fields used */
const titleInfo = (m: any, kind: "movie" | "tv") => ({
  kind, id: m.id as number, title: (kind === "tv" ? m.name : m.title) as string,
  year: (kind === "tv" ? m.first_air_date : m.release_date)?.slice(0, 4) as string | undefined,
  poster: m.poster_path as string | null, overview: m.overview as string,
});

export async function search(query: string, type: string, page: number) {
  if (!query) fail(400, "Enter a movie or series title.");
  if (!["movie", "tv", "multi"].includes(type)) fail(400, "Invalid media type.");
  const data = await tmdb("search/" + type, { query, include_adult: "false", page: String(page) });
  const titles = data.results.filter((m: any) => !m.adult && (type !== "multi" || ["movie", "tv"].includes(m.media_type)))
    .map((m: any) => titleInfo(m, (type === "multi" ? m.media_type : type) as "movie" | "tv"));
  return { titles, pages: Math.min(500, data.total_pages) };
}

async function details(kind: "movie" | "tv", id: string) {
  const info = await tmdb(kind + "/" + id);
  if (info.adult) fail(400, "Invalid title selection.");
  return info;
}

export async function seasons(id: string) {
  const data = await details("tv", id);
  return { seasons: data.seasons.map((s: any) => ({ id: s.id, number: s.season_number, name: s.name, count: s.episode_count }))
    .sort((a: any, b: any) => Number(a.number === 0) - Number(b.number === 0) || a.number - b.number) };
}

export async function episodes(id: string, season: string) {
  const data = await tmdb("tv/" + id + "/season/" + season);
  return { episodes: data.episodes.map((e: any) => ({ id: e.id, number: e.episode_number, name: e.name, airDate: e.air_date,
    runtime: e.runtime, still: e.still_path, overview: e.overview })).sort((a: any, b: any) => a.number - b.number) };
}

/** `/movies/1` or `/tv/1/seasons/2/episodes/3`, the paths the dashboard uses. */
export async function target(path: string) {
  const movie = path.match(/^\/movies\/(\d{1,10})$/);
  if (movie) return titleInfo(await details("movie", movie[1]), "movie");
  const tv = path.match(/^\/tv\/(\d{1,10})\/seasons\/(\d{1,6})\/episodes\/(\d{1,12})$/) ?? fail(400, "Choose a movie or episode.");
  const [, id, number, episodeId] = tv;
  const [show, season] = await Promise.all([details("tv", id), tmdb("tv/" + id + "/season/" + number)]);
  const episode = season.episodes.find((e: any) => String(e.id) === episodeId) ?? fail(400, "This episode is not part of the selected season.");
  const code = "S" + number.padStart(2, "0") + "E" + String(episode.episode_number).padStart(2, "0");
  return { ...titleInfo(show, "tv"), showTitle: show.name as string, seasonId: season.id as number, seasonNumber: season.season_number as number,
    episodeId: episode.id as number, episodeNumber: episode.episode_number as number,
    title: show.name + " · " + code + " · " + episode.name, overview: episode.overview as string };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

async function objects() {
  const { client, Bucket } = store();
  const files: { Key: string; Size: number }[] = [];
  let token: string | undefined;
  do {
    const page = await client.send(new ListObjectsV2Command({ Bucket, ContinuationToken: token }));
    for (const file of page.Contents ?? []) files.push({ Key: file.Key!, Size: file.Size ?? 0 });
    token = page.NextContinuationToken;
  } while (token);
  return files;
}

export async function usage() {
  const used = (await objects()).reduce((sum, f) => sum + f.Size, 0);
  return { state: "ready", used, allowance: ALLOWANCE, bucket: store().Bucket };
}

const MIME: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/mp4", webm: "video/webm", mkv: "video/x-matroska", avi: "video/x-msvideo" };
const videoKey = (key: string) => /^[0-9a-f-]{36}$/.test(key) ? `streams/${key}/video` : fail(400, "Unknown video.");

export async function startUpload(input: { path: string; name: string; bytes: number; duration: number; replace?: string }) {
  const { client, Bucket } = store();
  const mime = MIME[input.name.split(".").pop()?.toLowerCase() ?? ""] ?? fail(400, "Choose an MP4, MOV, WebM, MKV or AVI file.");
  if (!Number.isSafeInteger(input.bytes) || input.bytes < 1 || !(input.duration > 0)) fail(400, "Choose a non-empty video file.");
  const key = input.replace ?? randomUUID();
  const replaced = input.replace ? (await client.send(new HeadObjectCommand({ Bucket, Key: videoKey(key) }))).ContentLength ?? 0 : 0;
  const used = (await objects()).reduce((sum, f) => sum + f.Size, 0);
  if (used + input.bytes - replaced > ALLOWANCE) fail(507, "Upload exceeds the 10 GB bucket limit. Choose a smaller file or free up space.");
  const record = { ...await target(input.path), key, bytes: input.bytes, duration: input.duration, codec: "unknown", mime, created: Date.now() };
  // R2 metadata is small; the overview is the only field that can be long.
  const encode = () => Buffer.from(JSON.stringify({ ...record, overview: undefined })).toString("base64");
  const info = encode();
  if (info.length > 1900) fail(422, "Video metadata is too long for R2.");
  const { UploadId } = await client.send(new CreateMultipartUploadCommand({ Bucket, Key: videoKey(key), ContentType: mime, Metadata: { movieflix: info } }));
  const urls = await Promise.all(Array.from({ length: Math.ceil(input.bytes / PART_SIZE) }, (_, i) =>
    getSignedUrl(client, new UploadPartCommand({ Bucket, Key: videoKey(key), UploadId, PartNumber: i + 1 }), { expiresIn: 6 * 3600 })));
  return { uploadId: UploadId, partSize: PART_SIZE, urls, record };
}

export async function finishUpload(key: string, uploadId: string, bytes: number) {
  const { client, Bucket } = store();
  const Key = videoKey(key);
  const parts: { ETag?: string; PartNumber?: number; Size?: number }[] = [];
  let marker: string | undefined;
  do {
    const page = await client.send(new ListPartsCommand({ Bucket, Key, UploadId: uploadId, PartNumberMarker: marker }));
    parts.push(...page.Parts ?? []);
    marker = page.IsTruncated ? page.NextPartNumberMarker : undefined;
  } while (marker);
  if (parts.reduce((sum, p) => sum + (p.Size ?? 0), 0) !== bytes) fail(409, "The upload is incomplete. Retry it.");
  await client.send(new CompleteMultipartUploadCommand({ Bucket, Key, UploadId: uploadId,
    MultipartUpload: { Parts: parts.map(({ ETag, PartNumber }) => ({ ETag, PartNumber })) } }));
  // Smaller copies of a replaced video would show the old picture.
  await Promise.all([720, 480, 360].map((h) => client.send(new DeleteObjectCommand({ Bucket, Key: `streams/${key}/${h}p` }))));
}

export async function cancelUpload(key: string, uploadId: string) {
  const { client, Bucket } = store();
  await client.send(new AbortMultipartUploadCommand({ Bucket, Key: videoKey(key), UploadId: uploadId }));
}

export async function saveSubtitle(key: string, lang: string, body: Uint8Array) {
  const { client, Bucket } = store();
  await client.send(new HeadObjectCommand({ Bucket, Key: videoKey(key) }));
  await client.send(new PutObjectCommand({ Bucket, Key: `streams/${key}/${lang}.vtt`, Body: body, ContentType: "text/vtt; charset=utf-8", IfNoneMatch: "*" }))
    .catch((e) => { if (e.$metadata?.httpStatusCode === 412) fail(409, "This language already has subtitles."); throw e; });
}
