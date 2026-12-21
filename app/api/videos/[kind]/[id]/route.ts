import { GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// Lists a title's uploaded videos and hands out temporary links, so the browser streams straight from R2.

const TYPES = new Set(["video/mp4", "video/webm", "video/x-matroska", "video/x-msvideo"]);
type Video = {
  key: string; uploaded: number; mime: string; tracks: string[];
  kind: string; id: number; title: string; seasonNumber?: number; episodeId?: number; episodeNumber?: number;
};

let cache: { expires: number; videos: Promise<Video[]> } | undefined;

function r2() {
  const { R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
  if (!R2_ACCOUNT_ID || !R2_BUCKET || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) return null;
  const client = new S3Client({
    region: "auto", endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED",
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });
  return { client, Bucket: R2_BUCKET };
}

async function inventory({ client, Bucket }: NonNullable<ReturnType<typeof r2>>) {
  const files: { key: string; uploaded: number }[] = [];
  const tracks = new Map<string, string[]>();
  let token: string | undefined;
  do {
    const page = await client.send(new ListObjectsV2Command({ Bucket, Prefix: "streams/", ContinuationToken: token }));
    for (const file of page.Contents ?? []) {
      const match = file.Key?.match(/^streams\/([0-9a-f-]{36})\/(video|([a-z]{2,3})\.vtt)$/);
      if (!match || !file.Size) continue;
      if (match[3]) tracks.set(match[1], [...(tracks.get(match[1]) ?? []), match[3]]);
      else files.push({ key: match[1], uploaded: file.LastModified?.getTime() ?? 0 });
    }
    token = page.NextContinuationToken;
  } while (token);

  const videos = await Promise.all(files.map(async ({ key, uploaded }) => {
    const head = await client.send(new HeadObjectCommand({ Bucket, Key: `streams/${key}/video` }));
    try {
      const item = JSON.parse(Buffer.from(head.Metadata!.movieflix, "base64").toString("utf8"));
      return TYPES.has(item.mime) ? { ...item, key, uploaded, tracks: tracks.get(key) ?? [] } as Video : null;
    } catch {
      return null;
    }
  }));
  return videos.filter((v) => v !== null).sort((a, b) => a.uploaded - b.uploaded);
}

export async function GET(request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const store = r2();
  if (!store || (kind !== "movie" && kind !== "tv") || !/^\d{1,10}$/.test(id)) return new Response(null, { status: 404 });

  if (!cache || cache.expires < Date.now()) {
    const videos = inventory(store);
    videos.catch(() => { cache = undefined; });
    cache = { expires: Date.now() + 300_000, videos };
  }
  // Later uploads replace earlier ones for the same movie or episode.
  const entries = new Map<string, Video>();
  for (const v of await cache.videos) {
    if (v.kind !== kind || v.id !== Number(id)) continue;
    entries.set(kind === "movie" ? `/movie/${id}` : `/tv/${id}/${v.seasonNumber}/${v.episodeId}`, v);
  }

  // Subtitles are served from this site, so the bucket needs no CORS rules.
  const query = new URL(request.url).searchParams;
  const track = query.get("track"), lang = query.get("lang");
  if (track) {
    const video = [...entries.values()].find((v) => v.key === track);
    if (!video || !lang || !video.tracks.includes(lang)) return new Response(null, { status: 404 });
    const file = await store.client.send(new GetObjectCommand({ Bucket: store.Bucket, Key: `streams/${track}/${lang}.vtt` }));
    return new Response(await file.Body!.transformToString(), {
      headers: { "Content-Type": "text/vtt; charset=utf-8", "Cache-Control": "public, s-maxage=3600" },
    });
  }

  const list = await Promise.all([...entries].map(async ([path, v]) => ({
    path, kind, id: v.id, title: v.title, seasonNumber: v.seasonNumber, episodeId: v.episodeId,
    episodeNumber: v.episodeNumber, provider: "Movieflix",
    // Links outlive the one-hour page cache below by several hours.
    url: await getSignedUrl(store.client, new GetObjectCommand({
      Bucket: store.Bucket, Key: `streams/${v.key}/video`, ResponseContentType: v.mime,
    }), { expiresIn: 6 * 3600 }),
    tracks: v.tracks,
    trackUrls: Object.fromEntries(v.tracks.map((l) => [l, `/api/videos/${kind}/${id}?track=${v.key}&lang=${l}`])),
  })));
  return Response.json(list, { headers: { "Cache-Control": "public, max-age=0, s-maxage=3600" } });
}
