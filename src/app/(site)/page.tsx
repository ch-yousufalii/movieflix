import { AdSlot } from "@/components/ad-slot";
import { NativeBanner } from "@/components/ads";
import { ClassicsRow } from "@/components/classics";
import { HeroCarousel, type Slide } from "@/components/hero-carousel";
import { AccentHeading, LatestCard, mediaHref, MediaRow } from "@/components/media";
import { PromoBanner } from "@/components/promo-banner";
import { TrailerRow } from "@/components/trailer-row";
import { homeRows, newTrailers, streamable, streamableCards, type MediaCard, type Row } from "@/lib/catalogue";
import { SEO, SITE_NAME, tmdbImage } from "@/lib/site";
import { classics } from "@/lib/sources/public";
import type { Metadata } from "next";

// Home-only tags (the root layout's metadata is inherited by every page, so these live here).
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { title: `${SITE_NAME} · ${SEO.tagline}`, description: SEO.description },
  twitter: { title: `${SITE_NAME} · ${SEO.tagline}`, description: SEO.description },
};

const toSlide = (m: MediaCard, watchHref: string | null): Slide => ({
  key: `${m.kind}-${m.id}`,
  title: m.title,
  overview: m.overview,
  image: tmdbImage(m.backdropPath ?? m.posterPath, "w1280"),
  meta: [m.year, m.kind === "tv" ? "Series" : "Movie", m.rating ? `★ ${m.rating.toFixed(1)}` : null].filter(Boolean).join(" · "),
  href: mediaHref(m),
  watchHref,
});

export default async function HomePage() {
  const [rows, onSite, playable, trailers, free] = await Promise.all([homeRows(), streamableCards(), streamable(), newTrailers(), classics(1, 24)]);

  // Carousel: what can be watched here first, topped up with today's trending titles.
  const seen = new Set<string>();
  const slides: Slide[] = [];
  for (const m of [...onSite, ...(rows[0]?.items ?? [])]) {
    const key = `${m.kind}:${m.id}`;
    if (slides.length >= 7 || seen.has(key) || !m.backdropPath) continue;
    seen.add(key);
    slides.push(toSlide(m, playable[key] ?? null));
  }

  // "Latest on MovieFlix": everything playable here, newest first, as horizontal cards.
  const latest = [
    ...onSite.map((m) => ({ key: `${m.kind}-${m.id}`, href: mediaHref(m), watchHref: playable[`${m.kind}:${m.id}`], m: { title: m.title, year: m.year, rating: m.rating, image: tmdbImage(m.posterPath, "w185"), overview: m.overview } })),
    ...free.items.map((c) => ({ key: `c-${c.id}`, href: c.href, watchHref: c.href, m: { title: c.title, year: c.year ? String(c.year) : null, rating: null, image: c.image && c.tmdbImage ? tmdbImage(c.image, "w185") : c.image, overview: "Public-domain classic, free to stream." } })),
  ].filter((x) => x.watchHref).slice(0, 12);

  return (
    <main className="pb-16">
      <h1 className="sr-only">{SITE_NAME}: {SEO.tagline}</h1>
      <HeroCarousel heading={<AccentHeading text="Watch & stream free movies online" className="text-xl sm:text-2xl" />} slides={slides} />

      <div className="mx-auto max-w-[1600px] space-y-10 px-5 pt-12 sm:px-10">
        {latest.length > 0 && (
          <section aria-label="Latest on MovieFlix" className="space-y-4">
            <h2 className="mf-heading text-lg sm:text-xl">Latest on <b>{SITE_NAME}</b></h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {latest.map((x) => <li key={x.key}><LatestCard m={x.m} href={x.href} watchHref={x.watchHref!} /></li>)}
            </ul>
          </section>
        )}
        <AdSlot id="home-top" />
        {free.items.length > 0 && <ClassicsRow items={free.items} total={free.total} />}
        {rows.map((row: Row, i) => (
          <div key={row.key}>
            <MediaRow row={row} streamable={playable} />
            {i === 0 && <div className="pt-10"><TrailerRow items={trailers} /></div>}
            {i === 3 && <AdSlot id="home-mid" />}
            {i === 5 && <PromoBanner variant={1} placement="home" sizes="(min-width: 800px) 768px, 100vw" className="mx-auto mt-8 max-w-3xl" />}
            {i === 7 && <NativeBanner className="my-6" />}
          </div>
        ))}
      </div>
    </main>
  );
}
