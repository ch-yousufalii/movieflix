import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/auth/api";
import { idParam } from "@/lib/http";
import { testConnection } from "@/lib/sources/connections";

export const POST = adminRoute(async (_req, ctx: RouteContext<"/api/admin/sources/[id]/test">) => {
  return NextResponse.json({ connection: await testConnection(idParam((await ctx.params).id)) });
});
