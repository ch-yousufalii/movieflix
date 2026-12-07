import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/auth/api";
import { invalidateTitle } from "@/lib/catalog";
import { body, HttpError, idParam } from "@/lib/http";
import { deleteConnection, getConnection, publicConnection, setEnabled, updateCredentials, updateSettings } from "@/lib/sources/connections";

const patch = z.object({
  enabled: z.boolean().optional(),
  fields: z.record(z.string(), z.string().max(2000)).optional(),
  settings: z.record(z.string(), z.unknown()).optional(),
});

export const GET = adminRoute(async (_req, ctx: RouteContext<"/api/admin/sources/[id]">) => {
  return NextResponse.json({ connection: publicConnection(await getConnection(idParam((await ctx.params).id))) });
});

export const PATCH = adminRoute(async (req, ctx: RouteContext<"/api/admin/sources/[id]">) => {
  const id = idParam((await ctx.params).id);
  const p = await body(req, patch);
  let connection;
  if (p.fields) connection = await updateCredentials(id, p.fields);
  if (p.settings) {
    // Only non-secret, provider-level filters can be edited here.
    const allowed = ["query", "libraryIds", "sectionKeys", "autoApprove"];
    const bad = Object.keys(p.settings).filter((k) => !allowed.includes(k));
    if (bad.length) throw new HttpError(400, `Unknown settings: ${bad.join(", ")}`);
    connection = await updateSettings(id, p.settings);
  }
  if (p.enabled !== undefined) {
    connection = await setEnabled(id, p.enabled);
    invalidateTitle(); // enabling/disabling can add or remove Watch buttons
  }
  return NextResponse.json({ connection: connection ?? publicConnection(await getConnection(id)) });
});

export const DELETE = adminRoute(async (_req, ctx: RouteContext<"/api/admin/sources/[id]">) => {
  await deleteConnection(idParam((await ctx.params).id));
  invalidateTitle();
  return new NextResponse(null, { status: 204 });
});
