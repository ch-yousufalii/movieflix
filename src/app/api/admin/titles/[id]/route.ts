import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { audit } from "@/lib/audit";
import { adminRoute } from "@/lib/auth/api";
import { invalidateTitle } from "@/lib/catalog";
import { body, HttpError, idParam } from "@/lib/http";

const patch = z.object({
  overrides: z
    .object({
      title: z.string().trim().max(300).optional(),
      overview: z.string().trim().max(5000).optional(),
      posterPath: z.string().trim().regex(/^\/[\w.-]+$/, "must be a TMDB image path like /abc.jpg").optional().or(z.literal("")),
    })
    .optional(),
  licenseConfirmed: z.boolean().optional(),
  licenseNote: z.string().max(2000).optional(),
});

export const PATCH = adminRoute(async (req, ctx: RouteContext<"/api/admin/titles/[id]">) => {
  const id = idParam((await ctx.params).id);
  const input = await body(req, patch);
  const db = getDb();
  const set: Partial<typeof schema.titles.$inferInsert> = {};
  if (input.overrides) {
    // Empty strings clear an override, so TMDB's value shows again.
    set.overrides = Object.fromEntries(Object.entries(input.overrides).filter(([, v]) => v));
  }
  if (input.licenseConfirmed !== undefined) set.licenseConfirmed = input.licenseConfirmed;
  if (input.licenseNote !== undefined) set.licenseNote = input.licenseNote || null;
  const [row] = await db.update(schema.titles).set(set).where(eq(schema.titles.id, id)).returning({ id: schema.titles.id });
  if (!row) throw new HttpError(404, "Title not found");
  invalidateTitle(id);
  await audit("title_edited", input, id);
  return NextResponse.json({ ok: true });
});
