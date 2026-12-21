import { HeadObjectCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";

const TYPES = new Set(["video/mp4", "video/webm", "video/x-matroska", "video/x-msvideo"]);
export type Video = {
  key: string; uploaded: number; bytes: number; mime: string; tracks: string[]; qualities: number[];
  kind: string; id: number; title: string; seasonNumber?: number; episodeId?: number; episodeNumber?: number;
};

export function r2() {
  const { R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
  if (!R2_ACCOUNT_ID || !R2_BUCKET || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) return null;
  const client = new S3Client({
    region: "auto", endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED",
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });
  return { client, Bucket: R2_BUCKET };
}

export async function inventory({ client, Bucket }: NonNullable<ReturnType<typeof r2>>) {
  const files: { key: string; uploaded: number; bytes: number }[] = [];
  const tracks = new Map<string, string[]>();
  const copies = new Map<string, { height: number; bytes: number }[]>();
  let token: string | undefined;
  do {
    const page = await client.send(new ListObjectsV2Command({ Bucket, Prefix: "streams/", ContinuationToken: token }));
    for (const file of page.Contents ?? []) {
      const match = file.Key?.match(/^streams\/([0-9a-f-]{36})\/(video|(\d{3,4})p|([a-z]{2,3})\.vtt)$/);
      if (!match || !file.Size) continue;
      if (match[4]) tracks.set(match[1], [...(tracks.get(match[1]) ?? []), match[4]]);
      else if (match[3]) copies.set(match[1], [...(copies.get(match[1]) ?? []), { height: Number(match[3]), bytes: file.Size }]);
      else files.push({ key: match[1], uploaded: file.LastModified?.getTime() ?? 0, bytes: file.Size });
    }
    token = page.NextContinuationToken;
  } while (token);

  const videos = await Promise.all(files.map(async ({ key, uploaded, bytes }) => {
    const head = await client.send(new HeadObjectCommand({ Bucket, Key: `streams/${key}/video` }));
    try {
      const item = JSON.parse(Buffer.from(head.Metadata!.movieflix, "base64").toString("utf8"));
      const smaller = copies.get(key) ?? [];
      return TYPES.has(item.mime) ? { ...item, key, uploaded, bytes: bytes + smaller.reduce((sum, c) => sum + c.bytes, 0),
        tracks: tracks.get(key) ?? [], qualities: smaller.map((c) => c.height) } as Video : null;
    } catch {
      return null;
    }
  }));
  return videos.filter((v) => v !== null).sort((a, b) => a.uploaded - b.uploaded);
}

let cache: { expires: number; videos: Promise<Video[]> } | undefined;

/** Uploaded videos, oldest first, re-read from R2 at most every five minutes per instance. */
export function uploads(store: NonNullable<ReturnType<typeof r2>>) {
  if (!cache || cache.expires < Date.now()) {
    const videos = inventory(store);
    videos.catch(() => { cache = undefined; });
    cache = { expires: Date.now() + 300_000, videos };
  }
  return cache.videos;
}
