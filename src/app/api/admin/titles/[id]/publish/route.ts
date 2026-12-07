import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/auth/api";
import { body, idParam } from "@/lib/http";
import { publishTitle } from "@/lib/pipeline";

export const POST = adminRoute(async (req, ctx: RouteContext<"/api/admin/titles/[id]/publish">) => {
  const id = idParam((await ctx.params).id);
  const { publish } = await body(req, z.object({ publish: z.boolean() }));
  await publishTitle(id, publish);
  return NextResponse.json({ ok: true });
});
