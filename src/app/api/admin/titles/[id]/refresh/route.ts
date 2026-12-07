import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { adminRoute } from "@/lib/auth/api";
import { refreshTitleFromTmdb } from "@/lib/catalog";
import { HttpError, idParam } from "@/lib/http";

export const POST = adminRoute(async (_req, ctx: RouteContext<"/api/admin/titles/[id]/refresh">) => {
  const id = idParam((await ctx.params).id);
  const row = await refreshTitleFromTmdb(id);
  if (!row) throw new HttpError(404, "Title not found");
  await audit("tmdb_refreshed", null, id);
  return NextResponse.json({ ok: true, fetchedAt: row.tmdbFetchedAt });
});
