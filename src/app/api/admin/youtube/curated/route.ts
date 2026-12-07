import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/auth/api";
import { importCuratedFilms } from "@/lib/pipeline";

/** Imports every hand-verified official film that isn't on the site yet. */
export const POST = adminRoute(async () => NextResponse.json({ results: await importCuratedFilms() }));
