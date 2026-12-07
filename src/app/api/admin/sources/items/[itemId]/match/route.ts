import { NextResponse } from "next/server";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { adminRoute } from "@/lib/auth/api";
import { invalidateTitle } from "@/lib/catalog";
import { body, HttpError, idParam } from "@/lib/http";
import { confirmMatch, rejectMatch } from "@/lib/sources/catalog/entries";

const input = z.object({ action: z.enum(["confirm", "reject"]), tmdbId: z.number().int().positive().optional() });

export const POST = adminRoute(async (req, ctx: RouteContext<"/api/admin/sources/items/[itemId]/match">) => {
  const itemId = idParam((await ctx.params).itemId);
  const { action, tmdbId } = await body(req, input);
  if (action === "confirm") {
    if (!tmdbId) throw new HttpError(400, "tmdbId is required to confirm");
    const entryId = await confirmMatch(itemId, tmdbId).catch((e: Error) => {
      throw new HttpError(400, e.message);
    });
    await audit("source_match_confirmed", { itemId, tmdbId, entryId });
    invalidateTitle();
    return NextResponse.json({ status: "matched", entryId });
  }
  await rejectMatch(itemId);
  await audit("source_match_rejected", { itemId });
  invalidateTitle();
  return NextResponse.json({ status: "rejected" });
});
