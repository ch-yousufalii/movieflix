import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DetailView, detailJsonLd } from "@/components/detail-view";
import { getDetail, getSeason, streamable } from "@/lib/catalogue";
import { SITE_NAME, SITE_URL, tmdbImage } from "@/lib/site";

export const instant = false;

const idOf = (s: string) => (/^\d+$/.test(s) ? Number(s) : null);

export async function generateMetadata(props: PageProps<"/tv/[id]">): Promise<Metadata> {
  const id = idOf((await props.params).id);
  const d = id ? await getDetail("tv", id) : null;
  if (!d) return { title: "Not found", robots: { index: false } };
  // "Watch online free" only for titles people can actually play here; the rest are info pages.
  const playable = !!(await streamable())[`tv:${d.id}`];
  const name = d.year ? `${d.title} (TV Series ${d.year})` : d.title;
  const title = playable ? `Watch ${name} Online Free · Hindi & Other Dubs` : `${name}: Trailer, Cast & Reviews`;
  const lead = playable ? `Watch ${d.title} online free on ${SITE_NAME}, in Hindi and other dubs. ` : `${d.title}: trailer, cast, ratings and reviews. `;
  const description = (lead + (d.overview || "")).slice(0, 160);
  const image = tmdbImage(d.backdropPath, "w1280");
  return {
    title,
    description,
    alternates: { canonical: `/tv/${d.id}` },
    openGraph: { type: "video.tv_show", title, description, images: image ? [{ url: image }] : undefined },
    twitter: { card: "summary_large_image" },
  };
}

export default async function TvPage(props: PageProps<"/tv/[id]">) {
  const id = idOf((await props.params).id);
  const [d, playable] = await Promise.all([id ? getDetail("tv", id) : null, streamable()]);
  if (!d) notFound();
  const sp = await props.searchParams;
  const numbers = d.seasons.map((s) => s.number);
  const firstRegular = d.seasons.find((s) => s.number > 0)?.number ?? numbers[0] ?? null;
  const asked = Number(Array.isArray(sp.season) ? sp.season[0] : sp.season);
  const season = numbers.includes(asked) ? asked : firstRegular;
  const s = season !== null ? await getSeason(d.id, season) : null;
  const watchHref = playable[`tv:${d.id}`];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(detailJsonLd(d, `${SITE_URL}/tv/${d.id}`)).replace(/</g, "\\u003c") }} />
      <DetailView d={d} watchHref={watchHref ?? null} season={season} episodes={s?.episodes ?? null} streamable={playable} />
    </>
  );
}
