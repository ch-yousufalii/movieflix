import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/auth/api";
import { idParam } from "@/lib/http";
import { itemFiles } from "@/lib/sources/items";

export const GET = adminRoute(async (_req, ctx: RouteContext<"/api/admin/sources/items/[itemId]/files">) => {
  return NextResponse.json(await itemFiles(idParam((await ctx.params).itemId)), { headers: { "Cache-Control": "no-store" } });
});
