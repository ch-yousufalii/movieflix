import { AdSlot } from "@/_components/ad-slot";
import { HeroCarousel, type Slide } from "@/_components/hero-carousel";
import { AccentHeading, LatestCard, mediaHref, MediaRow } from "@/_components/media";
import { TrailerRow } from "@/_components/trailer-row";
import { homeRows, newTrailers, type MediaCard, type Row } from "@/_lib/catalogue";
import { playableCards, watchHref, watchLinks } from "@/_lib/films";
import { SEO, SITE_NAME, tmdbImage } from "@/_lib/site";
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
  const [rows, trailers] = await Promise.all([homeRows(), newTrailers()]);
  const onSite = playableCards();

  // Carousel: what can be watched here first, topped up with today's trending titles.
  const seen = new Set<string>();
  const slides: Slide[] = [];
  for (const m of [...onSite, ...(rows[0]?.items ?? [])]) {
    const key = `${m.kind}:${m.id}`;
    if (slides.length >= 7 || seen.has(key) || !m.backdropPath) continue;
    seen.add(key);
    slides.push(toSlide(m, watchLinks[key] ?? null));
  }

  // "Latest on MovieFlix": everything playable here, newest first, as horizontal cards.
  const latest = onSite
    .map((m) => ({ key: `${m.kind}-${m.id}`, href: mediaHref(m), watchHref: watchHref(m.id), m: { title: m.title, year: m.year, rating: m.rating, image: tmdbImage(m.posterPath, "w185"), overview: m.overview } }))
    .slice(0, 12);

  return (
    <main className="pb-16">
      <h1 className="sr-only">{SITE_NAME}: {SEO.tagline}</h1>
      <HeroCarousel heading={<AccentHeading text="Watch movies, TV series & anime online" className="text-xl sm:text-2xl" />} slides={slides} />

      <div className="mx-auto max-w-[1600px] space-y-10 px-5 pt-12 sm:px-10">
        <AdSlot id="home-after-carousel" />
        {latest.length > 0 && (
          <section aria-label="Latest on MovieFlix" className="space-y-4">
            <h2 className="mf-heading text-lg sm:text-xl">Latest on <b>{SITE_NAME}</b></h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {latest.map((x) => <li key={x.key}><LatestCard m={x.m} href={x.href} watchHref={x.watchHref} /></li>)}
            </ul>
          </section>
        )}
        {rows.map((row: Row, i) => (
          <div key={row.key}>
            <MediaRow row={row} streamable={watchLinks} />
            {row.key === "top10tv" && <AdSlot id="home-after-top10" className="mt-10" />}
            {i === 0 && <div className="pt-10"><TrailerRow items={trailers} /></div>}
            {i === 7 && rows.length > 8 && <AdSlot id="home-native" format="native" className="mt-10" />}
          </div>
        ))}
      </div>
    </main>
  );
}
