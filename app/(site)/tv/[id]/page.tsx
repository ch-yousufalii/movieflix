import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DetailView, detailJsonLd } from "@/_components/detail-view";
import { getDetail, getSeason } from "@/_lib/catalogue";
import { watchLinks } from "@/_lib/films";
import { SITE_NAME, SITE_URL, tmdbImage } from "@/_lib/site";

export const instant = false;

const idOf = (s: string) => (/^\d+$/.test(s) ? Number(s) : null);

export async function generateMetadata(props: PageProps<"/tv/[id]">): Promise<Metadata> {
  const id = idOf((await props.params).id);
  const d = id ? await getDetail("tv", id) : null;
  if (!d) return { title: "Not found", robots: { index: false } };
  const name = d.year ? `${d.title} (TV Series ${d.year})` : d.title;
  const title = `Watch ${name} Online Free`;
  const lead = `Browse seasons and watch episodes of ${d.title} on ${SITE_NAME}. `;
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
  const d = id ? await getDetail("tv", id) : null;
  if (!d) notFound();
  const sp = await props.searchParams;
  const numbers = d.seasons.map((s) => s.number);
  const firstRegular = d.seasons.find((s) => s.number > 0)?.number ?? numbers[0] ?? null;
  const asked = Number(Array.isArray(sp.season) ? sp.season[0] : sp.season);
  // A shared watch URL must not silently open a different episode.
  if (sp.watch==="1" && sp.season!==undefined && !numbers.includes(asked)) notFound();
  const season = numbers.includes(asked) ? asked : firstRegular;
  const s = season !== null ? await getSeason(d.id, season) : null;
  if (sp.watch==="1" && sp.episode!==undefined && s && !s.episodes.some(e=>e.number===Number(sp.episode))) notFound();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(detailJsonLd(d, `${SITE_URL}/tv/${d.id}`)).replace(/</g, "\\u003c") }} />
      <DetailView d={d} season={season} episodes={s?.episodes ?? null} streamable={watchLinks} />
    </>
  );
}
