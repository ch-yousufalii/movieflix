import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/auth/api";
import { idParam } from "@/lib/http";
import { deleteSubtitle } from "@/lib/subtitle-store";

export const DELETE = adminRoute(async (_req, ctx: RouteContext<"/api/admin/subtitles/[sid]">) => {
  await deleteSubtitle(idParam((await ctx.params).sid));
  return NextResponse.json({ ok: true });
});
