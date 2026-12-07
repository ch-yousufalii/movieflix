import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/auth/api";
import { uuidParam } from "@/lib/http";
import { previewUrl } from "@/lib/pipeline";

export const POST = adminRoute(async (_req, ctx: RouteContext<"/api/admin/assets/[id]/preview">) => {
  return NextResponse.json(await previewUrl(uuidParam((await ctx.params).id)));
});
