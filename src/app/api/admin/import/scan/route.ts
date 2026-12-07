import { NextResponse } from "next/server";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { adminRoute } from "@/lib/auth/api";
import { body } from "@/lib/http";
import { scanNames } from "@/lib/importer";

/** Send names in batches (≤25 per call) so each request stays short. */
export const POST = adminRoute(async (req) => {
  const { names } = await body(req, z.object({ names: z.array(z.string().trim().min(1).max(500)).min(1).max(25) }));
  const rows = await scanNames(names);
  await audit("import_scan", { count: rows.length });
  return NextResponse.json({ rows });
});
