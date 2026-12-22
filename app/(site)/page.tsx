import { AdSlot } from "@/_components/ad-slot";
import { HeroCarousel, type Slide } from "@/_components/hero-carousel";
import { AccentHeading, LatestCard, mediaHref, MediaRow } from "@/_components/media";
import { TrailerRow } from "@/_components/trailer-row";
import { homeRows, latestHollywood, latestReleases, newTrailers, type MediaCard, type Row } from "@/_lib/catalogue";
import { watchLinks } from "@/_lib/films";
import { Games } from "@/_components/games";
import { Services } from "@/_components/services";
import { Faq } from "@/_components/faq";
import { SEO, SITE_NAME, tmdbImage } from "@/_lib/site";
import type { Metadata } from "next";

// Home-only tags (the root layout's metadata is inherited by every page, so these live here).
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { title: `${SITE_NAME} · ${SEO.tagline}`, description: SEO.description },
  twitter: { title: `${SITE_NAME} · ${SEO.tagline}`, description: SEO.description },
};

const toSlide = (m: MediaCard): Slide => ({
  key: `${m.kind}-${m.id}`,
  title: m.title,
  overview: m.overview,
  image: tmdbImage(m.backdropPath ?? m.posterPath, "w1280"),
  meta: [m.year, m.kind === "tv" ? "Series" : "Movie", m.rating ? `★ ${m.rating.toFixed(1)}` : null].filter(Boolean).join(" · "),
  href: mediaHref(m),
  watchHref: mediaHref(m),
});

export default async function HomePage() {
  const [rows, trailers, hollywood, releases] = await Promise.all([homeRows(), newTrailers(), latestHollywood(), latestReleases()]);

  // Carousel: the latest Hollywood films. "Watch free" shows only on titles that can be watched here.
  const films = hollywood.length ? hollywood : (rows[0]?.items ?? []).filter((m) => m.backdropPath).slice(0, 7);
  const slides = films.map(toSlide);

  const latest = releases.map((m) => ({ key: `${m.kind}-${m.id}`, href: mediaHref(m), m: { title: m.title, year: m.year, rating: m.rating, image: tmdbImage(m.posterPath, "w185"), overview: m.overview } }));

  return (
    <main className="pb-16">
      <h1 className="sr-only">{SITE_NAME}: {SEO.tagline}</h1>
      <HeroCarousel heading={<AccentHeading text="Watch movies, TV series & anime online" className="text-xl sm:text-2xl" />} slides={slides} />

      <div className="mx-auto max-w-[1600px] space-y-10 px-5 pt-12 sm:px-10">
        <AdSlot id="home-after-carousel" />
        <Services />
        {latest.length > 0 && (
          <section aria-label="Latest on MovieFlix" className="space-y-4">
            <h2 className="mf-heading text-lg sm:text-xl">Latest on <b>{SITE_NAME}</b></h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {latest.map((x) => <li key={x.key}><LatestCard m={x.m} href={x.href} /></li>)}
            </ul>
          </section>
        )}
        {latest.length>0 && <AdSlot id="home-after-latest" />}
        {rows.map((row: Row, i) => (
          <div key={row.key} className="mf-reveal">
            <MediaRow row={row} streamable={watchLinks} />
            {row.key === "top10tv" && <AdSlot id="home-after-top10" className="mt-10" />}
            {row.key === "popular-tv" && <AdSlot id="home-after-popular-tv" className="mt-10" />}
            {row.key === "action" && <AdSlot id="home-after-action" format="native" className="mt-10" />}
            {i === 0 && (
              <div className="space-y-10 pt-10">
                <Games />
                <AdSlot id="home-after-games" />
                <TrailerRow items={trailers} />
              </div>
            )}
            {["now-playing", "top-rated-movies", "top-rated-tv"].includes(row.key) && <AdSlot id={`home-after-${row.key}`} className="mt-10" />}
            {i === 7 && rows.length > 8 && <AdSlot id="home-native" format="native" className="mt-10" />}
          </div>
        ))}
        <Faq />
      </div>
    </main>
  );
}
