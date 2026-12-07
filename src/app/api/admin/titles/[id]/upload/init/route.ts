import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/auth/api";
import { body, idParam } from "@/lib/http";
import { initUpload } from "@/lib/pipeline";

const input = z.object({
  fileName: z.string().min(1).max(500),
  size: z.number().int().positive(),
  contentType: z.string(),
  lastModified: z.number().int().optional(),
});

export const POST = adminRoute(async (req, ctx: RouteContext<"/api/admin/titles/[id]/upload/init">) => {
  const id = idParam((await ctx.params).id);
  return NextResponse.json(await initUpload(id, await body(req, input)));
});
