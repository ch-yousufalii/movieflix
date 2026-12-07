import { NextResponse } from "next/server";
import { z } from "zod";
import { body, handle, idParam } from "@/lib/http";
import { log } from "@/lib/log";
import { limitPlay } from "@/lib/play";

const input = z.object({
  event: z.literal("play_error"),
  detail: z.object({ code: z.number().optional(), message: z.string().max(500).optional(), at: z.number().optional() }).optional(),
});

export const POST = handle(async (req, ctx: RouteContext<"/api/sources/play/[itemId]/event">) => {
  const itemId = idParam((await ctx.params).itemId);
  await limitPlay("event");
  const { detail } = await body(req, input);
  log.warn("source_play_error", { itemId, ...detail });
  return new NextResponse(null, { status: 204 });
});
