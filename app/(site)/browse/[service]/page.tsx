import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdSlot } from "@/_components/ad-slot";
import { MediaGrid } from "@/_components/media";
import { byService } from "@/_lib/catalogue";
import { watchLinks } from "@/_lib/films";
import { SERVICES } from "@/_lib/services";

export const instant = false;

const find = (slug: string) => SERVICES.find((s) => s.slug === slug);

export async function generateMetadata(props: PageProps<"/browse/[service]">): Promise<Metadata> {
  const { service } = await props.params;
  const s = find(service);
  return s ? { title: `${s.name} movies and shows`, alternates: { canonical: `/browse/${s.slug}` } } : { title: "Not found", robots: { index: false } };
}

export default async function ServicePage(props: PageProps<"/browse/[service]">) {
  const s = find((await props.params).service);
  if (!s) notFound();
  const sp = await props.searchParams;
  const kind = sp.type === "tv" ? "tv" : "movie";
  const page = Math.min(500, Math.max(1, Math.floor(Number(sp.page)) || 1));
  const list = await byService(kind, s.id, page);
  const href = (type: string, n = 1) => `/browse/${s.slug}?type=${type}&page=${n}`;
  const pill = "rounded-full px-4 py-2 text-sm font-semibold";
  return (
    <main className="mx-auto max-w-[1600px] space-y-6 px-6 py-8 sm:px-12">
      <h1 className="mf-heading text-2xl sm:text-3xl">{s.name} <b>{kind === "tv" ? "shows" : "movies"}</b></h1>
      <p className="flex gap-2">
        {[["movie", "Movies"], ["tv", "TV shows"]].map(([type, label]) => (
          <Link key={type} href={href(type)} className={`${pill} ${type === kind ? "bg-white text-black" : "bg-white/10"}`}>{label}</Link>
        ))}
      </p>
      {list.items.length ? <MediaGrid items={list.items} streamable={watchLinks} /> : <p className="py-16 text-center text-white/60">Nothing to show right now.</p>}
      <nav aria-label="Pages" className="flex justify-center gap-3">
        {page > 1 && <Link href={href(kind, page - 1)} className={`${pill} bg-white/10`}>‹ Previous</Link>}
        {page < list.totalPages && <Link href={href(kind, page + 1)} className={`${pill} bg-white/10`}>Next ›</Link>}
      </nav>
      <AdSlot id="service-bottom" />
      <p className="text-center text-xs text-white/40">Streaming availability (US) by JustWatch. {s.name} is a trademark of its owner; MovieFlix is not affiliated with it.</p>
    </main>
  );
}
