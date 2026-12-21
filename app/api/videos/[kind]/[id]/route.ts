import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { r2, uploads, type Video } from "@/_lib/r2";

// Lists a title's uploaded videos and hands out temporary links, so the browser streams straight from R2.

export async function GET(request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const store = r2();
  if (!store || (kind !== "movie" && kind !== "tv") || !/^\d{1,10}$/.test(id)) return new Response(null, { status: 404 });

  // Later uploads replace earlier ones for the same movie or episode.
  const entries = new Map<string, Video>();
  for (const v of await uploads(store)) {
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
    qualityUrls: Object.fromEntries(await Promise.all(v.qualities.map(async (h) => [h, await getSignedUrl(store.client, new GetObjectCommand({
      Bucket: store.Bucket, Key: `streams/${v.key}/${h}p`, ResponseContentType: "video/mp4",
    }), { expiresIn: 6 * 3600 })]))),
    tracks: v.tracks,
    trackUrls: Object.fromEntries(v.tracks.map((l) => [l, `/api/videos/${kind}/${id}?track=${v.key}&lang=${l}`])),
  })));
  return Response.json(list, { headers: { "Cache-Control": "public, max-age=0, s-maxage=3600" } });
}
