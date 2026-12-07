import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/auth/api";
import { uuidParam } from "@/lib/http";
import { abortUpload } from "@/lib/pipeline";

export const POST = adminRoute(async (_req, ctx: RouteContext<"/api/admin/uploads/[id]/abort">) => {
  await abortUpload(uuidParam((await ctx.params).id));
  return NextResponse.json({ ok: true });
});
