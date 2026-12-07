import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/auth/api";
import { body, idParam } from "@/lib/http";
import { setTitleYouTube } from "@/lib/pipeline";

/** Sets (url) or removes (null) the YouTube video a title plays. */
export const POST = adminRoute(async (req, ctx: RouteContext<"/api/admin/titles/[id]/youtube">) => {
  const id = idParam((await ctx.params).id);
  const { url } = await body(req, z.object({ url: z.string().min(1).max(500).nullable() }));
  return NextResponse.json(await setTitleYouTube(id, url));
});
