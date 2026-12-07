import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/auth/api";
import { body, uuidParam } from "@/lib/http";
import { partUrls } from "@/lib/pipeline";

const part = z.object({ partNumber: z.number().int().min(1).max(10_000), etag: z.string().min(1).max(200) });
const input = z.object({
  completed: z.array(part).max(10_000).default([]),
  want: z.array(z.number().int().min(1).max(10_000)).max(50).default([]),
});

export const POST = adminRoute(async (req, ctx: RouteContext<"/api/admin/uploads/[id]/parts">) => {
  const id = uuidParam((await ctx.params).id);
  const { completed, want } = await body(req, input);
  return NextResponse.json(await partUrls(id, completed, want));
});
