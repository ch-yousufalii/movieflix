import { NextResponse } from "next/server";
import { z } from "zod";
import { body, handle, idParam } from "@/lib/http";
import { issuePlayUrl, limitPlay, recordPlayEvent } from "@/lib/play";

const input = z.object({ reason: z.enum(["start", "refresh"]).default("start") });

export const POST = handle(async (req, ctx: RouteContext<"/api/play/[titleId]">) => {
  const titleId = idParam((await ctx.params).titleId);
  await limitPlay("play");
  const { reason } = await body(req, input);
  const signed = await issuePlayUrl(titleId);
  await recordPlayEvent(titleId, reason === "refresh" ? "url_refresh" : "play_start");
  return NextResponse.json(signed, { headers: { "Cache-Control": "no-store" } });
});
