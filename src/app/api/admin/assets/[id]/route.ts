import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/auth/api";
import { uuidParam } from "@/lib/http";
import { deleteAsset } from "@/lib/pipeline";

export const DELETE = adminRoute(async (_req, ctx: RouteContext<"/api/admin/assets/[id]">) => {
  await deleteAsset(uuidParam((await ctx.params).id));
  return NextResponse.json({ ok: true });
});
