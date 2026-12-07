import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/auth/api";
import { body, idParam } from "@/lib/http";
import { setPlayback } from "@/lib/sources/items";

const input = z.object({ enabled: z.boolean(), playTarget: z.string().max(1000).nullish() });

export const POST = adminRoute(async (req, ctx: RouteContext<"/api/admin/sources/items/[itemId]/playback">) => {
  const { enabled, playTarget } = await body(req, input);
  return NextResponse.json(await setPlayback(idParam((await ctx.params).itemId), enabled, playTarget));
});
