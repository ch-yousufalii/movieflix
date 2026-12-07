import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoute } from "@/lib/auth/api";
import { createTitleFromTmdb } from "@/lib/catalog";
import { body } from "@/lib/http";

export const POST = adminRoute(async (req) => {
  const { tmdbId } = await body(req, z.object({ tmdbId: z.number().int().positive() }));
  const { title, created } = await createTitleFromTmdb(tmdbId);
  return NextResponse.json({ id: title.id, created }, { status: created ? 201 : 200 });
});
