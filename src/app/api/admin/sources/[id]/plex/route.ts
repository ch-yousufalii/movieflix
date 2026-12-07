import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/auth/api";
import { body, idParam } from "@/lib/http";
import { plexChooseServer, plexPoll, plexRestart } from "@/lib/sources/connections";

/** Poll the plex.tv PIN; returns reachable servers once the admin has approved. */
export const GET = adminRoute(async (_req, ctx: RouteContext<"/api/admin/sources/[id]/plex">) => {
  return NextResponse.json(await plexPoll(idParam((await ctx.params).id)), { headers: { "Cache-Control": "no-store" } });
});

const input = z.union([z.object({ restart: z.literal(true) }), z.object({ serverId: z.string().min(1).max(100), uri: z.url().max(500) })]);

/** Choose a server ({serverId, uri}) or start sign-in again ({restart: true}). */
export const POST = adminRoute(async (req, ctx: RouteContext<"/api/admin/sources/[id]/plex">) => {
  const id = idParam((await ctx.params).id);
  const b = await body(req, input);
  if ("restart" in b) return NextResponse.json(await plexRestart(id));
  return NextResponse.json({ connection: await plexChooseServer(id, b.serverId, b.uri) });
});
