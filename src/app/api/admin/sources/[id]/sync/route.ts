import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/auth/api";
import { idParam } from "@/lib/http";
import { runSync } from "@/lib/sources/sync/run";

/** Manual sync. Runs up to ~4 minutes; a large library continues where it stopped on the next run. */
export const POST = adminRoute(async (_req, ctx: RouteContext<"/api/admin/sources/[id]/sync">) => {
  return NextResponse.json(await runSync(idParam((await ctx.params).id), "manual"));
});
