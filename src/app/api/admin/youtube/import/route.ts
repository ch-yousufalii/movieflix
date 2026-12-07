import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/auth/api";
import { body } from "@/lib/http";
import { importFromYouTube } from "@/lib/pipeline";

/** Creates (or reuses) the TMDB title, attaches the YouTube video and publishes it. */
export const POST = adminRoute(async (req) => {
  const { url, tmdbId } = await body(req, z.object({ url: z.string().min(1).max(500), tmdbId: z.number().int().positive() }));
  const { titleId } = await importFromYouTube(url, tmdbId);
  return NextResponse.json({ titleId });
});
