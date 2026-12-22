import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdSlot } from "@/_components/ad-slot";
import { MediaGrid } from "@/_components/media";
import { searchAll } from "@/_lib/catalogue";
import { watchLinks } from "@/_lib/films";
import { tmdbImage } from "@/_lib/site";

export const metadata: Metadata = { title: "Search", robots: { index: false, follow: true } };

export default function SearchPage(props: PageProps<"/search">) {
  return (
    <main className="mx-auto max-w-[1600px] space-y-6 px-6 py-8 sm:px-12">
      <Suspense fallback={<p className="text-white/50">Searching…</p>}>
        <Results searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function Results({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const sp = await searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.trim().slice(0, 100) ?? "";
  const page = Math.min(Math.max(Number(sp.page) || 1, 1), 500);
  const r = q ? await searchAll(q, page) : null;
  return (
    <>
      <form action="/search" role="search" className="flex gap-3">
        <input name="q" type="search" defaultValue={q} autoFocus={!q} aria-label="Search" placeholder="Search movies, TV shows and people" className="w-full max-w-2xl rounded-md border border-white/15 bg-white/5 px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-red-500" />
        <button className="rounded-md bg-red-600 px-6 font-semibold hover:bg-red-500">Search</button>
      </form>
      {r && (
        <>
          <h1 className="text-xl font-semibold">{r.total ? `${r.total.toLocaleString("en")} results for “${q}”` : `Nothing found for “${q}”.`}</h1>
          {r.people.length > 0 && (
            <ul className="flex flex-wrap gap-3">
              {r.people.map((p) => (
                <li key={p.id}>
                  <Link href={`/person/${p.id}`} className="flex items-center gap-3 rounded-full bg-white/5 py-1 pr-4 pl-1 hover:bg-white/10">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.profilePath ? <img src={tmdbImage(p.profilePath, "w92")!} alt="" className="h-9 w-9 rounded-full object-cover" /> : <span className="h-9 w-9 rounded-full bg-white/10" />}
                    <span className="text-sm"><span className="font-medium">{p.name}</span>{p.knownFor && <span className="block text-xs text-white/50">{p.knownFor}</span>}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <MediaGrid items={r.items.slice(0,12)} streamable={watchLinks} />
          {r.items.length>12 && <>
            <AdSlot id="search-between-rows" />
            <MediaGrid items={r.items.slice(12)} streamable={watchLinks} />
          </>}
          {r.totalPages > 1 && (
            <nav aria-label="Pages" className="flex justify-center gap-6 text-sm">
              {page > 1 && <Link href={`/search?q=${encodeURIComponent(q)}&page=${page - 1}`} className="rounded-md bg-white/10 px-4 py-2">← Previous</Link>}
              <span className="py-2 text-white/60">Page {page} of {r.totalPages}</span>
              {page < r.totalPages && <Link href={`/search?q=${encodeURIComponent(q)}&page=${page + 1}`} className="rounded-md bg-white/10 px-4 py-2">Next →</Link>}
            </nav>
          )}
        </>
      )}
    </>
  );
}
