import Link from "next/link";
import type { MediaCard, Person, Row } from "@/_lib/catalogue";
import type { WatchLinks } from "@/_lib/films";
import { tmdbImage } from "@/_lib/site";
import { Scroller } from "./scroller";

export const mediaHref = (m: { kind: string; id: number }) => `/${m.kind === "tv" ? "tv" : "movie"}/${m.id}`;

function Img({ src, alt, className, eager }: { src: string | null; alt: string; className?: string; eager?: boolean }) {
  if (!src) return <div className={`flex items-center justify-center bg-white/5 p-2 text-center text-xs text-white/50 ${className}`}>{alt}</div>;
  // TMDB's CDN serves sized images; Next image optimisation is skipped on purpose (quota).
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" className={`object-cover ${className}`} />;
}

function Badge({ streamable }: { streamable?: boolean }) {
  return streamable ? <span className="absolute top-2 left-2 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase shadow-lg">▶ Watch free</span> : null;
}

/** Five-star line from a 0–10 rating (half stars rounded). */
export function Stars({ rating, className = "", light = false }: { rating: number | null; className?: string; light?: boolean }) {
  if (!rating) return null;
  const five = Math.round(rating) / 2;
  const empty = light ? "rgb(0 0 0 / 0.15)" : "rgb(255 255 255 / 0.25)";
  return (
    <span className={`inline-flex items-center gap-0.5 text-amber-400 ${className}`} aria-label={`Rated ${rating.toFixed(1)} out of 10`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} aria-hidden viewBox="0 0 20 20" className="h-3.5 w-3.5"><defs><linearGradient id={`h${i}`}><stop offset="50%" stopColor="currentColor" /><stop offset="50%" stopColor={empty} /></linearGradient></defs><path fill={five >= i ? "currentColor" : five >= i - 0.5 ? `url(#h${i})` : empty} d="m10 1.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.8z" /></svg>
      ))}
      <span className="ml-1 text-[11px] font-semibold text-white/60">{rating.toFixed(1)}</span>
    </span>
  );
}

/** "Popular movies" → "Popular <b>movies</b>": the last word in brand red. */
export function AccentHeading({ text, as: Tag = "h2", className = "" }: { text: string; as?: "h1" | "h2"; className?: string }) {
  const i = text.lastIndexOf(" ");
  return <Tag className={`mf-heading ${className}`}>{i > 0 ? <>{text.slice(0, i)} <b>{text.slice(i + 1)}</b></> : <b>{text}</b>}</Tag>;
}

export function PosterCard({ m, streamable, eager }: { m: MediaCard; streamable?: boolean; eager?: boolean }) {
  return (
    <Link href={mediaHref(m)} className="group block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand">
      <div className="mf-card relative aspect-[2/3] overflow-hidden rounded-lg bg-white/5 ring-1 ring-white/10">
        <Img src={tmdbImage(m.posterPath, "w342")} alt={m.title} eager={eager} className="h-full w-full transition duration-300 group-hover:scale-105" />
        <Badge streamable={m.kind==="movie" || streamable} />
      </div>
      <p className="mt-2 line-clamp-1 font-[family-name:var(--font-display)] text-[13px] font-bold tracking-wide uppercase">{m.title}</p>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-white/50">{[m.year, m.kind === "tv" ? "TV" : "Movie"].filter(Boolean).join(" · ")}</p>
        <Stars rating={m.rating} className="[&>span]:hidden" />
      </div>
    </Link>
  );
}

export function WideCard({ m, streamable }: { m: MediaCard; streamable?: boolean }) {
  return (
    <Link href={mediaHref(m)} className="group block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand">
      <div className="mf-card relative aspect-video overflow-hidden rounded-lg bg-white/5 ring-1 ring-white/10">
        <Img src={tmdbImage(m.backdropPath ?? m.posterPath, "w780")} alt={m.title} className="h-full w-full transition duration-300 group-hover:scale-105" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
        <Badge streamable={m.kind==="movie" || streamable} />
        <div className="absolute inset-x-0 bottom-0 p-3">
          <p className="line-clamp-1 font-[family-name:var(--font-display)] text-sm font-extrabold tracking-wide uppercase italic drop-shadow">{m.title}</p>
          <p className="text-[11px] text-white/70">{[m.year, m.kind === "tv" ? "TV" : "Movie", m.rating ? `★ ${m.rating.toFixed(1)}` : null].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
    </Link>
  );
}

function Top10Card({ m, rank, streamable }: { m: MediaCard; rank: number; streamable?: boolean }) {
  return (
    <Link href={mediaHref(m)} className="group flex items-end outline-none focus-visible:ring-2 focus-visible:ring-red-500" aria-label={`${rank}. ${m.title}`}>
      <span aria-hidden className="-mr-4 font-[family-name:var(--font-display)] text-[7.5rem] leading-[0.8] font-black text-transparent [-webkit-text-stroke:3px_rgba(229,9,20,0.85)] sm:text-[9rem]">{rank}</span>
      <div className="mf-card relative aspect-[2/3] w-28 shrink-0 overflow-hidden rounded-lg bg-white/5 ring-1 ring-white/10 sm:w-32">
        <Img src={tmdbImage(m.posterPath, "w342")} alt={m.title} className="h-full w-full transition duration-300 group-hover:scale-105" />
        <Badge streamable={m.kind==="movie" || streamable} />
      </div>
    </Link>
  );
}

export function MediaRow({ row, streamable }: { row: Row; streamable: WatchLinks }) {
  const s = (m: MediaCard) => !!streamable[`${m.kind}:${m.id}`];
  return (
    <section aria-label={row.heading} className="space-y-1">
      <div className="flex items-baseline gap-4">
        <AccentHeading text={row.heading} className="text-lg sm:text-xl" />
        {row.href && <Link href={row.href} className="text-xs font-bold tracking-wider text-brand uppercase hover:text-white">See all ›</Link>}
      </div>
      <Scroller label={row.heading}>
        {row.items.map((m, i) => (
          <li key={`${m.kind}-${m.id}`} className={`shrink-0 snap-start ${row.style === "wide" ? "w-64 sm:w-72" : row.style === "top10" ? "" : "w-32 sm:w-40"}`}>
            {row.style === "wide" ? <WideCard m={m} streamable={s(m)} /> : row.style === "top10" ? <Top10Card m={m} rank={i + 1} streamable={s(m)} /> : <PosterCard m={m} streamable={s(m)} />}
          </li>
        ))}
      </Scroller>
    </section>
  );
}

export function MediaGrid({ items, streamable }: { items: MediaCard[]; streamable: WatchLinks }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {items.map((m, i) => (
        <li key={`${m.kind}-${m.id}`}>
          <PosterCard m={m} streamable={!!streamable[`${m.kind}:${m.id}`]} eager={i < 6} />
        </li>
      ))}
    </ul>
  );
}

export function PersonCard({ p, wide = false }: { p: Person; wide?: boolean }) {
  return (
    <Link href={`/person/${p.id}`} className={`group block shrink-0 ${wide ? "w-36 sm:w-40" : "w-28 sm:w-32"} rounded-md outline-none focus-visible:ring-2 focus-visible:ring-red-500`}>
      <div className="aspect-[2/3] overflow-hidden rounded-md bg-white/5">
        {p.profilePath ? (
          <Img src={tmdbImage(p.profilePath, "w185")} alt={p.name} className="h-full w-full transition duration-300 group-hover:scale-105" />
        ) : (
          <div className="flex h-full items-center justify-center text-4xl font-semibold text-white/25" aria-hidden>
            {p.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
          </div>
        )}
      </div>
      <p className="mt-1.5 line-clamp-1 text-sm font-medium">{p.name}</p>
      {p.role && <p className="line-clamp-2 text-xs text-white/50">{p.role}</p>}
      {p.episodes ? <p className="text-[11px] text-white/40">{p.episodes} episode{p.episodes === 1 ? "" : "s"}</p> : null}
    </Link>
  );
}

/** Horizontal card (poster, title, stars, red Watch button) for "Latest on MovieFlix". */
export function LatestCard({ m, href, watchHref }: { m: { title: string; year: string | null; rating: number | null; image: string | null; overview?: string }; href: string; watchHref: string }) {
  return (
    <div className="mf-card flex gap-3 rounded-xl bg-white p-2.5 text-neutral-900 shadow-lg">
      <Link href={href} className="aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-md bg-neutral-200 sm:w-24">
        <Img src={m.image} alt={m.title} className="h-full w-full" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <Link href={href} className="line-clamp-2 font-[family-name:var(--font-display)] text-sm font-extrabold tracking-wide uppercase hover:text-brand">{m.title}</Link>
        <p className="text-xs text-neutral-500">{m.year}</p>
        <Stars rating={m.rating} light className="mt-1 [&>span]:text-neutral-500" />
        {m.overview && <p className="mt-1 line-clamp-2 text-xs text-neutral-600">{m.overview}</p>}
        <a href={watchHref} className="mt-auto inline-flex w-fit items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-dark">▶ Watch free</a>
      </div>
    </div>
  );
}
