import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/auth/api";
import { body, HttpError } from "@/lib/http";
import { checkYouTube, YouTubeError } from "@/lib/youtube";

/** Checks a YouTube link: exists, public/unlisted, and embeddable. */
export const POST = adminRoute(async (req) => {
  const { url } = await body(req, z.object({ url: z.string().min(1).max(500) }));
  try {
    return NextResponse.json(await checkYouTube(url));
  } catch (err) {
    if (err instanceof YouTubeError) throw new HttpError(422, err.message);
    throw err;
  }
});
