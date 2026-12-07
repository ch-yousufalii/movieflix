import { NextResponse } from "next/server";
import { inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { adminRoute } from "@/lib/auth/api";
import { HttpError } from "@/lib/http";
import { searchMovies } from "@/lib/tmdb";

export const GET = adminRoute(async (req) => {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  const year = Number(req.nextUrl.searchParams.get("year")) || undefined;
  if (!q) throw new HttpError(400, "Enter a title to search for");
  const results = await searchMovies(q, year);
  const ids = results.map((r) => r.id);
  const linked = ids.length
    ? await getDb().select({ tmdbId: schema.titles.tmdbId, id: schema.titles.id }).from(schema.titles).where(inArray(schema.titles.tmdbId, ids))
    : [];
  const byTmdb = new Map(linked.map((l) => [l.tmdbId, l.id]));
  return NextResponse.json({
    results: results.slice(0, 20).map((r) => ({
      id: r.id,
      title: r.title,
      originalTitle: r.original_title,
      year: r.release_date?.slice(0, 4) || null,
      overview: r.overview ?? "",
      posterPath: r.poster_path ?? null,
      linkedTitleId: byTmdb.get(r.id) ?? null,
    })),
  });
});
