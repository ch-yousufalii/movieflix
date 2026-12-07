import { NextResponse } from "next/server";
import { jobRoute } from "@/lib/auth/api";
import { nightlyCheck } from "@/lib/health";

export const maxDuration = 300;
export const POST = jobRoute(async () => NextResponse.json(await nightlyCheck()));
