import { AdSlot, previewAds } from "./ad-slot";
import { ADS_ENABLED } from "@/_lib/site";
import Link from "next/link";
import { MediaGrid } from "@/_components/media";
import { discover, genres, SORTS, TV_SORTS, type Kind } from "@/_lib/catalogue";
import { watchLinks } from "@/_lib/films";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Filterable TMDB discover grid. Filters live in the URL and work without JavaScript. */
export async function DiscoverPage({ base, kind, sp, anime = false, title }: { base: string; kind: Kind; sp: SP; anime?: boolean; title: string }) {
  const sorts = kind === "movie" ? SORTS : TV_SORTS;
  const num = (k: string) => {
    const n = Number(one(sp[k]));
    return Number.isInteger(n) && n > 0 ? n : undefined;
  };
  const sort = one(sp.sort) && one(sp.sort)! in sorts ? one(sp.sort)! : "popularity.desc";
  const f = { genre: num("genre"), year: num("year"), sort, page: Math.min(num("page") ?? 1, 500), anime };
  const [list, g] = await Promise.all([discover(kind, f), genres(kind)]);
  const field = "rounded-md border border-white/15 bg-[#151821] px-3 py-2 text-sm";
  const pageHref = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== "page") q.set(k, v);
    if (p > 1) q.set("page", String(p));
    const s = q.toString();
    return s ? `${base}?${s}` : base;
  };
  const genreName = g.find((x) => x.id === f.genre)?.name;

  return (
    <main className="mx-auto max-w-[1600px] space-y-6 px-6 py-8 sm:px-12">
      {/* The ad takes the free space beside the filters and wraps below them on narrow screens. */}
      <div className="flex flex-wrap items-end gap-6">
        <div className="space-y-6">
          <h1 className="mf-heading text-2xl sm:text-3xl">{genreName ? `${genreName} ${title.toLowerCase()}` : title}</h1>
          <form action={base} className="flex flex-wrap items-end gap-3">
            {anime && <input type="hidden" name="type" value={kind} />}
            <label className="flex flex-col gap-1 text-xs text-white/60">
              Genre
              <select name="genre" defaultValue={f.genre ?? ""} className={`${field} mf-select`}>
                <option value="">All</option>
                {g.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-white/60">
              Year
              <input name="year" type="number" min={1900} max={2100} defaultValue={f.year ?? ""} placeholder="Any" className={`${field} w-24`} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-white/60">
              Sort
              <select name="sort" defaultValue={f.sort} className={`${field} mf-select`}>
                {Object.entries(sorts).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <button className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold hover:bg-red-500">Apply</button>
            {anime && (
              <p className="ml-auto flex gap-2 text-sm">
                <Link href="/anime" className={`rounded-full px-3 py-1 ${kind === "tv" ? "bg-white text-black" : "bg-white/10"}`}>Series</Link>
                <Link href="/anime?type=movie" className={`rounded-full px-3 py-1 ${kind === "movie" ? "bg-white text-black" : "bg-white/10"}`}>Films</Link>
              </p>
            )}
          </form>
        </div>
        <AdSlot id="browse-top" className="flex-[1_1_320px]" />
      </div>
      {!list.items.length ? <p className="py-16 text-center text-white/60">Nothing matches these filters.</p> :
        (previewAds || ADS_ENABLED) && list.items.length >= 18 ? (
          <>
            {/* Twelve fills complete rows at every grid breakpoint. */}
            <MediaGrid items={list.items.slice(0, 12)} streamable={watchLinks} />
            <AdSlot id="browse-between-rows" />
            <MediaGrid items={list.items.slice(12)} streamable={watchLinks} />
          </>
        ) : <MediaGrid items={list.items} streamable={watchLinks} />}
      {list.totalPages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-center gap-6 text-sm">
          {f.page > 1 ? <Link href={pageHref(f.page - 1)} className="rounded-md bg-white/10 px-4 py-2 hover:bg-white/20">← Previous</Link> : <span />}
          <span className="text-white/60">Page {f.page} of {list.totalPages}</span>
          {f.page < list.totalPages ? <Link href={pageHref(f.page + 1)} className="rounded-md bg-white/10 px-4 py-2 hover:bg-white/20">Next →</Link> : <span />}
        </nav>
      )}
    </main>
  );
}
