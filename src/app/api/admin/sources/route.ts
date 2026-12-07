import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/auth/api";
import { body } from "@/lib/http";
import { createConnection, listConnections } from "@/lib/sources/connections";

const input = z.object({
  provider: z.enum(["internet_archive", "jellyfin", "plex", "radarr", "sonarr"]),
  name: z.string().trim().min(1).max(80),
  baseUrl: z.string().max(500).optional(),
  fields: z.record(z.string(), z.string().max(2000)).default({}),
});

export const GET = adminRoute(async () => NextResponse.json({ connections: await listConnections() }));

export const POST = adminRoute(async (req) => {
  const r = await createConnection(await body(req, input));
  return NextResponse.json(r, { status: 201 });
});
