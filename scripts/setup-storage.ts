// Creates the buckets (local stand-in only) and applies the CORS rules the browser upload needs.
// Usage: pnpm storage:setup            (uses R2_* from .env)
// For real R2: create the bucket in the Cloudflare dashboard, then run this to set CORS.
import { CreateBucketCommand, GetBucketCorsCommand, PutBucketCorsCommand, S3Client } from "@aws-sdk/client-s3";
import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");
const { R2_ENDPOINT, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, ADMIN_ORIGIN, NEXT_PUBLIC_SITE_URL } = process.env;
if (!R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) throw new Error("Set R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET");
const endpoint = R2_ENDPOINT || `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
const local = !!R2_ENDPOINT;

const s3 = new S3Client({ region: local ? "us-east-1" : "auto", endpoint, forcePathStyle: true, credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } });

// Uploads come only from the admin site; playback GETs come from the public site.
const origins = (ADMIN_ORIGIN || NEXT_PUBLIC_SITE_URL || "https://movieflix.xyz").split(",").map((s) => s.trim().replace(/\/$/, ""));
if (local) origins.push("http://localhost:3000", "http://localhost:3100");

async function main() {
  const buckets = local ? [R2_BUCKET!, process.env.R2_BACKUP_BUCKET || "movieflix-backups"] : [];
  for (const b of buckets) {
    try {
      await s3.send(new CreateBucketCommand({ Bucket: b }));
      console.log(`created bucket ${b}`);
    } catch (err) {
      const name = (err as { name?: string }).name;
      if (name !== "BucketAlreadyOwnedByYou" && name !== "BucketAlreadyExists") throw err;
    }
  }
  await s3.send(
    new PutBucketCorsCommand({
      Bucket: R2_BUCKET,
      CORSConfiguration: {
        CORSRules: [
          { AllowedOrigins: [...new Set(origins)], AllowedMethods: ["PUT"], AllowedHeaders: ["content-type"], ExposeHeaders: ["ETag"], MaxAgeSeconds: 3600 },
          { AllowedOrigins: [...new Set(origins)], AllowedMethods: ["GET", "HEAD"], AllowedHeaders: ["range"], ExposeHeaders: ["Content-Length", "Content-Range", "Accept-Ranges"], MaxAgeSeconds: 3600 },
        ],
      },
    }),
  );
  const cors = await s3.send(new GetBucketCorsCommand({ Bucket: R2_BUCKET }));
  console.log(`CORS on ${R2_BUCKET}:`, JSON.stringify(cors.CORSRules));
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
