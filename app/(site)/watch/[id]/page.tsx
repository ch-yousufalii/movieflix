import { WatchLayout } from "@/_components/watch-layout";
import { previewAds } from "@/_components/ad-slot";
import { tmdbImage } from "@/_lib/site";
import { MoviePlayer } from "@/_components/movie-player";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FILMS, getFilm } from "@/_lib/films";
import { youtubeEmbedUrl } from "@/_lib/youtube";

// /watch/<TMDB id>: every playable film is known at build time, so each page is prerendered. Blocking render
// (no streamed shell) so any other id answers with a real 404 status.
export const instant = false;

export function generateStaticParams() {
  return FILMS.map((f) => ({ id: String(f.tmdbId) }));
}

const load = (param: string) => (/^\d+$/.test(param) ? getFilm(Number(param)) : null);

export async function generateMetadata(props: PageProps<"/watch/[id]">): Promise<Metadata> {
  const f = load((await props.params).id);
  return f ? { title: `Watch ${f.title}`, alternates: { canonical: `/${f.kind}/${f.tmdbId}` }, robots: { index: false } } : { title: "Not found" };
}

export default async function WatchPage(props: PageProps<"/watch/[id]">) {
  const f = load((await props.params).id);
  if (!f) notFound();
  return (
    <main>
      <WatchLayout preview={previewAds} player={
        <MoviePlayer watch adPreview={previewAds} embedded src={youtubeEmbedUrl(f.youtubeId)} title={f.title} poster={tmdbImage(f.backdropPath,"w1280")} />
      }>
        <div className="mt-6 space-y-2 px-4 sm:px-0">
          <h1 className="mf-heading text-2xl">{f.title}</h1>
          <p className="text-sm text-white/60">
            {[f.year, f.runtime ? `${f.runtime} min` : null, f.genres.join(", ")].filter(Boolean).join(" · ")}
          </p>
          {f.overview && <p className="line-clamp-3 max-w-3xl text-white/80">{f.overview}</p>}
          <Link href={`/${f.kind}/${f.tmdbId}`} className="inline-block text-sm text-red-400 hover:underline">Details, cast, trailers and more like this →</Link>
        </div>
      </WatchLayout>
    </main>
  );
}
