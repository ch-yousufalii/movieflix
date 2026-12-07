import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/auth/api";
import { getAdmin } from "@/lib/auth/session";
import { body, idParam } from "@/lib/http";
import { setLicence } from "@/lib/sources/items";

const input = z.object({
  decision: z.enum(["verified_public_domain", "verified_licensed", "rejected", "unverified"]),
  note: z.string().max(4000).default(""),
});

export const POST = adminRoute(async (req, ctx: RouteContext<"/api/admin/sources/items/[itemId]/licence">) => {
  const { decision, note } = await body(req, input);
  return NextResponse.json(await setLicence(idParam((await ctx.params).itemId), decision, note, (await getAdmin()) ?? "admin"));
});
