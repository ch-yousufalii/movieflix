import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/auth/api";
import { HttpError, idParam } from "@/lib/http";
import { autoApprove } from "@/lib/sources/auto-approve";
import { getConnection } from "@/lib/sources/connections";

/** Runs the pre-1931 auto-approval for up to ~4 minutes; call again while `remaining` > 0. */
export const POST = adminRoute(async (_req, ctx: RouteContext<"/api/admin/sources/[id]/auto-approve">) => {
  const id = idParam((await ctx.params).id);
  const conn = await getConnection(id);
  if (!conn.settings.autoApprove) throw new HttpError(409, "Turn auto-approval on for this connection first");
  return NextResponse.json(await autoApprove(id, Date.now() + 240_000));
});
