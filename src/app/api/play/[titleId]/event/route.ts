import { NextResponse } from "next/server";
import { z } from "zod";
import { body, handle, idParam } from "@/lib/http";
import { limitPlay, recordPlayEvent } from "@/lib/play";

const input = z.object({
  event: z.literal("play_error"),
  detail: z.object({ code: z.number().optional(), message: z.string().max(500).optional(), at: z.number().optional() }).optional(),
});

export const POST = handle(async (req, ctx: RouteContext<"/api/play/[titleId]/event">) => {
  const titleId = idParam((await ctx.params).titleId);
  await limitPlay("event");
  const { event, detail } = await body(req, input);
  await recordPlayEvent(titleId, event, detail);
  return new NextResponse(null, { status: 204 });
});
