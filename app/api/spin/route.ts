import { spinPool } from "@/_lib/catalogue";
import { SPIN_ERAS, SPIN_GENRES } from "@/_lib/spin";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const type = query.get("type"), genre = SPIN_GENRES[query.get("genre") ?? ""], era = SPIN_ERAS[query.get("era") ?? ""];
  const kinds = (["movie", "tv"] as const).filter((k) => (type !== "movie" && type !== "tv" || type === k) && (!genre || genre[k]));
  if (!kinds.length) return Response.json([]);
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  const date = kind === "movie" ? "primary_release_date" : "first_air_date";
  const params: Record<string, string> = {
    ...(genre ? { with_genres: String(genre[kind]) } : {}),
    ...(era ? { [date + ".gte"]: era[0], [date + ".lte"]: era[1] } : {}),
  };
  let pool = await spinPool(kind, { ...params, page: String(1 + Math.floor(Math.random() * 5)) });
  if (!pool.items.length) pool = await spinPool(kind, { ...params, page: "1" });
  return Response.json(pool.items, { headers: { "Cache-Control": "no-store" } });
}
