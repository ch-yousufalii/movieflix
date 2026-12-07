import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/auth/api";
import { uuidParam } from "@/lib/http";
import { confirmAsset } from "@/lib/pipeline";

/** Test playback watched and approved: the video becomes the title's active, verified asset. */
export const POST = adminRoute(async (_req, ctx: RouteContext<"/api/admin/assets/[id]/confirm">) => {
  const a = await confirmAsset(uuidParam((await ctx.params).id));
  return NextResponse.json({ ok: true, status: a.status });
});
