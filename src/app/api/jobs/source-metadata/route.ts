import { NextResponse } from "next/server";
import { jobRoute } from "@/lib/auth/api";
import { enrichEntries } from "@/lib/sources/catalog/entries";

/** Scheduled: fills new catalogue entries and refreshes ones older than 30 days from TMDB. */
export const POST = jobRoute(async () => NextResponse.json(await enrichEntries(Date.now() + 240_000, 500)));
