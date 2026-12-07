import { NextResponse } from "next/server";
import { jobRoute } from "@/lib/auth/api";
import { refreshTitleFromTmdb, staleTitleIds } from "@/lib/catalog";
import { errMessage, log } from "@/lib/log";

export const maxDuration = 300;
const BATCH = 100; // daily runs cover 1,000 titles well inside the 30-day window

export const POST = jobRoute(async () => {
  const ids = await staleTitleIds(30, BATCH);
  let refreshed = 0;
  const failed: { id: number; error: string }[] = [];
  for (const id of ids) {
    try {
      await refreshTitleFromTmdb(id); // tmdb client backs off on HTTP 429
      refreshed++;
      await new Promise((r) => setTimeout(r, 150));
    } catch (err) {
      failed.push({ id, error: errMessage(err) });
    }
  }
  log.info("refresh_tmdb", { candidates: ids.length, refreshed, failed: failed.length });
  return NextResponse.json({ refreshed, failed });
});
