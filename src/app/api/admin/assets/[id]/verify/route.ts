import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/auth/api";
import { body, uuidParam } from "@/lib/http";
import { verifyAsset } from "@/lib/pipeline";

export const POST = adminRoute(async (req, ctx: RouteContext<"/api/admin/assets/[id]/verify">) => {
  const id = uuidParam((await ctx.params).id);
  const { sha256 } = await body(req, z.object({ sha256: z.string().regex(/^[0-9a-f]{64}$/).optional() }));
  return NextResponse.json(await verifyAsset(id, sha256));
});
