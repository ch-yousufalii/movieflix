// Adds smaller copies of every uploaded video, so viewers can pick a quality. Safe to re-run: existing copies are skipped.
// Run: node --env-file=<path to r2.env> scripts/add-qualities.mjs [--list]
import { execFileSync } from "node:child_process";
import { createReadStream } from "node:fs";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { S3Client, ListObjectsV2Command, GetObjectCommand } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const { R2_ACCOUNT_ID, R2_BUCKET: Bucket, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
const client = new S3Client({ region: "auto", endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, forcePathStyle: true,
  requestChecksumCalculation: "WHEN_REQUIRED", credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } });

const files = new Map();
let token;
do {
  const page = await client.send(new ListObjectsV2Command({ Bucket, ContinuationToken: token }));
  for (const file of page.Contents ?? []) files.set(file.Key, file.Size);
  token = page.NextContinuationToken;
} while (token);
let used = [...files.values()].reduce((a, b) => a + b, 0);

const work = await mkdtemp(join(tmpdir(), "mf-q-"));
try {
  for (const [name, size] of files) {
    const match = name.match(/^(streams\/[0-9a-f-]{36})\/video$/);
    if (!match) continue;
    const input = await getSignedUrl(client, new GetObjectCommand({ Bucket, Key: name }), { expiresIn: 6 * 3600 });
    const height = Number(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=height", "-of", "csv=p=0", input]).toString().trim().split("\n")[0]);
    console.log(`${name}: ${height}p, ${(size / 1e6).toFixed(0)} MB`);
    if (process.argv.includes("--list")) continue;
    for (const h of [720, 480, 360].filter((h) => h < height)) {
      const Key = `${match[1]}/${h}p`;
      if (files.has(Key)) continue;
      const out = join(work, `${h}.mp4`);
      execFileSync("ffmpeg", ["-nostdin", "-y", "-v", "error", "-i", input, "-map", "0:V:0", "-map", "0:a:0?", "-vf", `scale=-2:${h}`,
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "27", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", out]);
      const bytes = (await stat(out)).size;
      // A copy that isn't smaller helps nobody, and the free storage limit is 10 GB.
      if (bytes >= size) { console.log(`  ${h}p not smaller, skipped`); continue; }
      if (used + bytes > 9_500_000_000) throw new Error("Stopping before the 10 GB storage limit");
      await new Upload({ client, params: { Bucket, Key, Body: createReadStream(out), ContentType: "video/mp4" } }).done();
      used += bytes;
      console.log(`  added ${h}p, ${(bytes / 1e6).toFixed(0)} MB`);
    }
  }
} finally {
  await rm(work, { recursive: true, force: true });
}
