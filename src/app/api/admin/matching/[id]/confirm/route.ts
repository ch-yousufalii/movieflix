import { NextResponse } from "next/server";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { adminRoute } from "@/lib/auth/api";
import { body, idParam } from "@/lib/http";
import { resolveCandidate } from "@/lib/importer";

const input = z.object({ action: z.enum(["confirm", "reject"]), tmdbId: z.number().int().positive().optional() });

export const POST = adminRoute(async (req, ctx: RouteContext<"/api/admin/matching/[id]/confirm">) => {
  const id = idParam((await ctx.params).id);
  const { action, tmdbId } = await body(req, input);
  const r = await resolveCandidate(id, action, tmdbId);
  await audit(`match_${r.status}`, { candidateId: id, tmdbId }, r.titleId ?? undefined);
  return NextResponse.json(r);
});
