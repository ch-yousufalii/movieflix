import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/auth/api";
import { body, idParam } from "@/lib/http";
import { saveSubtitle } from "@/lib/subtitle-store";

/** Adds or replaces a subtitle track. The browser sends decoded text (SRT or VTT). */
export const POST = adminRoute(async (req, ctx: RouteContext<"/api/admin/titles/[id]/subtitles">) => {
  const id = idParam((await ctx.params).id);
  const { lang, text } = await body(req, z.object({ lang: z.string().min(2).max(10), text: z.string().min(1).max(2_000_000) }));
  return NextResponse.json(await saveSubtitle(id, lang, text), { status: 201 });
});
