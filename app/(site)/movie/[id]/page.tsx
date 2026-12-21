import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DetailView, detailJsonLd } from "@/_components/detail-view";
import { getDetail } from "@/_lib/catalogue";
import { watchLinks } from "@/_lib/films";
import { SITE_NAME, SITE_URL, tmdbImage } from "@/_lib/site";

export const instant = false;

const idOf = (s: string) => (/^\d+$/.test(s) ? Number(s) : null);

export async function generateMetadata(props: PageProps<"/movie/[id]">): Promise<Metadata> {
  const id = idOf((await props.params).id);
  const d = id ? await getDetail("movie", id) : null;
  if (!d) return { title: "Not found", robots: { index: false } };
  // "Watch online free" only for titles people can actually play here; the rest are info pages.
  const playable = !!watchLinks[`movie:${d.id}`];
  const name = d.year ? `${d.title} (${d.year})` : d.title;
  const title = playable ? `Watch ${name} Online Free · Hindi & Other Dubs` : `${name}: Trailer, Cast & Reviews`;
  const lead = playable ? `Watch ${d.title} online free on ${SITE_NAME}, in Hindi and other dubs. ` : `${d.title}: trailer, cast, ratings and reviews. `;
  const description = (lead + (d.overview || "")).slice(0, 160);
  const image = tmdbImage(d.backdropPath, "w1280");
  return {
    title,
    description,
    alternates: { canonical: `/movie/${d.id}` },
    openGraph: { type: "video.movie", title, description, images: image ? [{ url: image }] : undefined },
    twitter: { card: "summary_large_image" },
  };
}

export default async function MoviePage(props: PageProps<"/movie/[id]">) {
  const id = idOf((await props.params).id);
  const d = id ? await getDetail("movie", id) : null;
  if (!d) notFound();
  const watchHref = watchLinks[`movie:${d.id}`];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(detailJsonLd(d, `${SITE_URL}/movie/${d.id}`)).replace(/</g, "\\u003c") }} />
      <DetailView d={d} watchHref={watchHref ?? null} season={null} episodes={null} streamable={watchLinks} />
    </>
  );
}
