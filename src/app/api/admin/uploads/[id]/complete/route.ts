import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/auth/api";
import { body, uuidParam } from "@/lib/http";
import { completeUpload } from "@/lib/pipeline";

const part = z.object({ partNumber: z.number().int().min(1).max(10_000), etag: z.string().min(1).max(200) });

export const POST = adminRoute(async (req, ctx: RouteContext<"/api/admin/uploads/[id]/complete">) => {
  const id = uuidParam((await ctx.params).id);
  const { parts } = await body(req, z.object({ parts: z.array(part).max(10_000).default([]) }));
  return NextResponse.json(await completeUpload(id, parts));
});
