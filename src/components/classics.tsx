import Link from "next/link";
import { tmdbImage } from "@/lib/site";
import type { ClassicCard } from "@/lib/sources/public";
import { Scroller } from "./scroller";

function Poster({ c, eager }: { c: ClassicCard; eager?: boolean }) {
  const src = c.image ? (c.tmdbImage ? tmdbImage(c.image, "w342") : c.image) : null;
  return (
    <Link href={c.href} className="group block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand">
      <div className="mf-card relative aspect-[2/3] overflow-hidden rounded-lg bg-white/5 ring-1 ring-white/10">
        {src ? (
          // Archive thumbnails and TMDB posters load straight from their CDNs (no image optimisation quota).
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={c.title} loading={eager ? "eager" : "lazy"} decoding="async" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
        ) : (
          <div className="flex h-full items-center justify-center p-2 text-center text-xs text-white/50">{c.title}</div>
        )}
        <span className="absolute top-2 left-2 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase shadow-lg">▶ Watch free</span>
      </div>
      <p className="mt-2 line-clamp-1 font-[family-name:var(--font-display)] text-[13px] font-bold tracking-wide uppercase">{c.title}</p>
      <p className="text-xs text-white/50">{[c.year, "Public domain"].filter(Boolean).join(" · ")}</p>
    </Link>
  );
}

export function ClassicsRow({ items, total }: { items: ClassicCard[]; total: number }) {
  if (!items.length) return null;
  return (
    <section aria-label="Free classics" className="space-y-1">
      <div className="flex items-baseline gap-4">
        <h2 className="mf-heading text-lg sm:text-xl">Free <b>classics</b> · public domain</h2>
        <Link href="/classics" className="text-xs font-bold tracking-wider text-brand uppercase hover:text-white">All {total} ›</Link>
      </div>
      <Scroller label="Free classics">
        {items.map((c) => (
          <li key={c.id} className="w-32 shrink-0 snap-start sm:w-40"><Poster c={c} /></li>
        ))}
      </Scroller>
    </section>
  );
}

export function ClassicsGrid({ items }: { items: ClassicCard[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {items.map((c, i) => (
        <li key={c.id}><Poster c={c} eager={i < 6} /></li>
      ))}
    </ul>
  );
}
