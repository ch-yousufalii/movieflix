import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth/token";
import { publishedIndex } from "@/lib/published-index";

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/title/") || pathname.startsWith("/watch/")) return titleGate(req);
  return adminGate(req);
}

/**
 * /watch/<title id>: 404 before streaming starts for anything not published (a streamed notFound()
 * can only be a 200). /title/<id>: old URLs from before the catalogue, redirected to /movie/<tmdb id>.
 */
async function titleGate(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const [, section, raw = ""] = pathname.split("/");
  const param = decodeURIComponent(raw);
  const id = /^(\d+)(?:-|$)/.exec(param)?.[1];
  let index: Map<number, number>;
  try {
    index = await publishedIndex();
  } catch {
    return NextResponse.next(); // DB trouble: let the cached page render (it still hides unpublished titles)
  }
  const tmdbId = id ? index.get(Number(id)) : undefined;
  if (!id || tmdbId === undefined) {
    return NextResponse.rewrite(new URL("/_title-not-found", req.url), { status: 404 });
  }
  if (section === "title") return NextResponse.redirect(new URL(`/movie/${tmdbId}`, req.url), 308);
  return NextResponse.next();
}

// Optimistic gate only. Every admin page and route handler re-checks the session on the server.
async function adminGate(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/b62125458/login") return NextResponse.next();

  const admin = await verifySession(req.cookies.get(SESSION_COOKIE)?.value, process.env.SESSION_SECRET);
  if (admin) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = new URL("/b62125458/login", req.url);
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/b62125458/:path*", "/api/admin/:path*", "/title/:path*", "/watch/:path*"],
};
