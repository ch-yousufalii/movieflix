import { NextResponse } from "next/server";
import { body, handle, idParam } from "@/lib/http";
import { log } from "@/lib/log";
import { limitPlay } from "@/lib/play";
import { issueSourcePlayback } from "@/lib/sources/playback/authorize";
import { z } from "zod";

const input = z.object({ reason: z.enum(["start", "refresh"]).default("start") });

/** Playback for a media-source item. Authorised from the database and re-checked with the source on every call. */
export const POST = handle(async (req, ctx: RouteContext<"/api/sources/play/[itemId]">) => {
  const itemId = idParam((await ctx.params).itemId);
  await limitPlay("source-play");
  const { reason } = await body(req, input);
  const g = await issueSourcePlayback(itemId);
  log.info("source_play", { itemId, reason });
  return NextResponse.json({ url: g.url, issuedAt: g.issuedAt, expiresAt: g.expiresAt }, { headers: { "Cache-Control": "no-store" } });
});
