import { NextResponse } from "next/server";
import { adminRoute } from "@/lib/auth/api";
import { healthReport } from "@/lib/health";

export const GET = adminRoute(async () => NextResponse.json(await healthReport()));
