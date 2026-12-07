import { publicSubtitleVtt } from "@/lib/subtitle-store";

/** WebVTT for the player's <track>. Only served while the title is published. */
export async function GET(_req: Request, ctx: RouteContext<"/api/subtitles/[sid]">) {
  const id = Number((await ctx.params).sid);
  const vtt = Number.isInteger(id) && id > 0 ? await publicSubtitleVtt(id).catch(() => null) : null;
  if (!vtt) return new Response("Not found", { status: 404 });
  return new Response(vtt, {
    headers: { "Content-Type": "text/vtt; charset=utf-8", "Cache-Control": "public, max-age=300, s-maxage=3600" },
  });
}
