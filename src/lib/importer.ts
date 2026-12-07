import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createTitleFromTmdb } from "./catalog";
import { HttpError } from "./http";
import { cleanFileName, rankCandidates } from "./matching";
import { searchMovies } from "./tmdb";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Cleans each name, searches TMDB (throttled), stores a scored candidate row. */
export async function scanNames(names: string[]) {
  const db = getDb();
  const out = [];
  for (const sourceName of names) {
    const cleaned = cleanFileName(sourceName);
    let ranked: ReturnType<typeof rankCandidates> = { ranked: [], best: null, auto: false };
    if (cleaned.title) {
      let results = await searchMovies(cleaned.title, cleaned.year ?? undefined);
      // A wrong year in the file name shouldn't hide the film.
      if (!results.length && cleaned.year) results = await searchMovies(cleaned.title);
      ranked = rankCandidates(cleaned, results);
      await sleep(120); // stay well under TMDB's rate limit
    }
    const [row] = await db
      .insert(schema.matchCandidates)
      .values({
        sourceName,
        cleanedTitle: cleaned.title,
        cleanedYear: cleaned.year,
        tmdbId: ranked.best?.id ?? null,
        score: ranked.best?.score ?? null,
        status: ranked.auto ? "auto" : "needs_review",
        candidates: ranked.ranked.map((c) => ({ id: c.id, title: c.title, originalTitle: c.original_title, year: c.release_date?.slice(0, 4) ?? null, score: c.score })),
      })
      .returning();
    out.push(row);
  }
  return out;
}

export async function resolveCandidate(id: number, action: "confirm" | "reject", tmdbId?: number) {
  const db = getDb();
  const [c] = await db.select().from(schema.matchCandidates).where(eq(schema.matchCandidates.id, id)).limit(1);
  if (!c) throw new HttpError(404, "Match not found");
  if (action === "reject") {
    await db.update(schema.matchCandidates).set({ status: "rejected" }).where(eq(schema.matchCandidates.id, id));
    return { status: "rejected" as const, titleId: null };
  }
  const chosen = tmdbId ?? c.tmdbId;
  if (!chosen) throw new HttpError(400, "Pick a TMDB match first");
  const { title } = await createTitleFromTmdb(chosen);
  await db
    .update(schema.matchCandidates)
    .set({ status: "confirmed", tmdbId: chosen, titleId: title.id })
    .where(eq(schema.matchCandidates.id, id));
  return { status: "confirmed" as const, titleId: title.id };
}
