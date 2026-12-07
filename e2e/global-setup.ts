import { execSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import postgres from "postgres";

export const TEST_DB = "postgres://movieflix:movieflix@localhost:5433/movieflix_test";

export default async function globalSetup() {
  const admin = postgres("postgres://movieflix:movieflix@localhost:5433/movieflix", { max: 1 });
  const [exists] = await admin`select 1 from pg_database where datname = 'movieflix_test'`;
  if (!exists) await admin`create database movieflix_test`;
  await admin.end();

  execSync("pnpm -s drizzle-kit migrate", { env: { ...process.env, DATABASE_URL: TEST_DB }, stdio: "inherit" });
  const db = postgres(TEST_DB, { max: 1 });
  await db`truncate titles, genres, title_genres, video_assets, uploads, match_candidates, audit_log, play_events, login_attempts, rate_limits restart identity cascade`;
  await db.end();

  // A 3-part file (16 MiB parts) for the resume test. Generated, not committed.
  mkdirSync("e2e/fixtures/.cache", { recursive: true });
  if (!existsSync("e2e/fixtures/.cache/big.mp4")) {
    execSync(
      "ffmpeg -loglevel error -y -f lavfi -i testsrc2=size=1280x720:rate=24 -f lavfi -i sine=frequency=330 -t 15 -pix_fmt yuv420p -c:v libx264 -preset ultrafast -b:v 30M -maxrate 30M -bufsize 4M -c:a aac -movflags +faststart e2e/fixtures/.cache/big.mp4",
      { stdio: "inherit" },
    );
  }
}
