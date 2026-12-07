import "server-only";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NotFound,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { requireEnv } from "./env";

export const PART_SIZE = 16 * 1024 * 1024; // 16 MiB, fixed per upload (R2 needs equal parts)
export const MAX_PARTS = 10_000;
export const PART_URL_TTL_SECONDS = 60 * 60;

let client: S3Client | undefined;

function cfg() {
  const e = requireEnv("R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET");
  const endpoint =
    e.R2_ENDPOINT ?? `https://${requireEnv("R2_ACCOUNT_ID").R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  return { ...e, endpoint };
}

export function s3() {
  if (!client) {
    const c = cfg();
    client = new S3Client({
      region: c.R2_ENDPOINT ? "us-east-1" : "auto", // R2 uses "auto"; local stand-ins want a real region
      endpoint: c.endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId: c.R2_ACCESS_KEY_ID, secretAccessKey: c.R2_SECRET_ACCESS_KEY },
      // R2 doesn't support the newer default CRC checksums on presigned PUTs.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  }
  return client;
}

export function bucket() {
  return cfg().R2_BUCKET;
}

/** Host browsers load video from; used by the Content Security Policy. */
export function r2Origin() {
  return new URL(cfg().endpoint).origin;
}

/** Server-chosen, never reused key: videos/<tmdb id>/<random id>.mp4 */
export function newVideoKey(tmdbId: number) {
  return `videos/${tmdbId}/${randomUUID()}.mp4`;
}

export async function createMultipart(key: string) {
  const res = await s3().send(
    new CreateMultipartUploadCommand({ Bucket: bucket(), Key: key, ContentType: "video/mp4" }),
  );
  if (!res.UploadId) throw new Error("R2 did not return an upload id");
  return res.UploadId;
}

export async function presignPart(key: string, uploadId: string, partNumber: number) {
  return getSignedUrl(
    s3(),
    new UploadPartCommand({ Bucket: bucket(), Key: key, UploadId: uploadId, PartNumber: partNumber }),
    { expiresIn: PART_URL_TTL_SECONDS },
  );
}

export async function completeMultipart(
  key: string,
  uploadId: string,
  parts: { partNumber: number; etag: string }[],
) {
  const res = await s3().send(
    new CompleteMultipartUploadCommand({
      Bucket: bucket(),
      Key: key,
      UploadId: uploadId,
      MultipartUpload: {
        Parts: [...parts]
          .sort((a, b) => a.partNumber - b.partNumber)
          .map((p) => ({ PartNumber: p.partNumber, ETag: p.etag })),
      },
    }),
  );
  return res.ETag ?? null;
}

export async function abortMultipart(key: string, uploadId: string) {
  await s3().send(new AbortMultipartUploadCommand({ Bucket: bucket(), Key: key, UploadId: uploadId }));
}

export async function headObject(key: string) {
  try {
    const r = await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return { size: r.ContentLength ?? 0, contentType: r.ContentType ?? null, etag: r.ETag ?? null };
  } catch (err) {
    if (err instanceof NotFound || (err as { name?: string }).name === "NotFound") return null;
    throw err;
  }
}

export async function readRange(key: string, start: number, length: number) {
  const r = await s3().send(
    new GetObjectCommand({ Bucket: bucket(), Key: key, Range: `bytes=${start}-${start + length - 1}` }),
  );
  return new Uint8Array(await r.Body!.transformToByteArray());
}

export async function presignGet(key: string, expiresIn: number) {
  return getSignedUrl(s3(), new GetObjectCommand({ Bucket: bucket(), Key: key }), { expiresIn });
}

export async function deleteObject(key: string) {
  await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

export async function listAllObjects(prefix: string) {
  const out: { key: string; size: number }[] = [];
  let token: string | undefined;
  do {
    const r = await s3().send(
      new ListObjectsV2Command({ Bucket: bucket(), Prefix: prefix, ContinuationToken: token }),
    );
    for (const o of r.Contents ?? []) if (o.Key) out.push({ key: o.Key, size: o.Size ?? 0 });
    token = r.IsTruncated ? r.NextContinuationToken : undefined;
  } while (token);
  return out;
}
