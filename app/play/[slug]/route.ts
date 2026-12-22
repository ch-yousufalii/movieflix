import { movieBoxPage, movieBoxSlug } from "@/_lib/moviebox";
import { r2 } from "@/_lib/r2";
import { savedLinks } from "@/_lib/saved-links";
import localLinks from "../../../public/stream-links.json";
import type { Embed } from "@/_components/embedded-title";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ids = new URL(request.url).searchParams.getAll("id");
  const missing = () => new Response("No published MovieFlix movie matches this link.", {
    status: 404, headers: { "Cache-Control": "no-store" },
  });
  if (!movieBoxSlug.test(slug) || ids.length > 1 || (ids.length && !/^\d{1,24}$/.test(ids[0]))) return missing();

  // Match only published sources. Never construct an embed from visitor input.
  const store = r2();
  const online = store ? await savedLinks(store) : [];
  const links = new Map<string, Embed>();
  for (const item of [...(localLinks as Embed[]), ...online]) links.set(item.path, item);
  const matches = [...links.values()].filter(item => {
    if (item.kind !== "movie" || item.provider !== "MovieBoxHD") return false;
    const page = movieBoxPage(item.url);
    return page?.slug === slug && (!ids.length || !page.id || page.id === ids[0]);
  });
  if (matches.length !== 1) return missing();
  return new Response(null, { status: 307, headers: {
    Location: "/movie/" + matches[0].id + "?watch=1", "Cache-Control": "no-store",
  } });
}
