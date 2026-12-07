import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Banner, Leaderboard } from "@/components/ads";
import { Player } from "@/components/player";
import { PromoBanner } from "@/components/promo-banner";
import { getPublishedTitle } from "@/lib/queries";
import { publicSubtitles } from "@/lib/subtitle-store";
import { youtubeEmbedUrl } from "@/lib/youtube";
import { parseTitleParam, tmdbImage } from "@/lib/site";

// Blocking render (data is still cached): lets an unpublished title answer with a real 404 status
// and a stale slug redirect, instead of streaming a 200 shell first.
export const instant = false;

async function load(param: string) {
  const id = parseTitleParam(param);
  return id ? getPublishedTitle(id) : null;
}

export async function generateMetadata(props: PageProps<"/watch/[id]">): Promise<Metadata> {
  const t = await load((await props.params).id);
  return t ? { title: `Watch ${t.title}`, alternates: { canonical: `/movie/${t.tmdbId}` }, robots: { index: false } } : { title: "Not found" };
}

export default async function WatchPage(props: PageProps<"/watch/[id]">) {
  const t = await load((await props.params).id);
  if (!t) notFound();
  const subtitles = t.youtubeId ? [] : await publicSubtitles(t.id).catch(() => []);
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      {t.youtubeId ? (
        <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
          <iframe
            src={youtubeEmbedUrl(t.youtubeId)}
            title={t.title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="h-full w-full"
          />
        </div>
      ) : (
        <Player titleId={t.id} title={t.title} poster={tmdbImage(t.backdropPath, "w1280")} subtitles={subtitles} />
      )}
      <Leaderboard />
      <div className="flex gap-8">
        <div className="min-w-0 flex-1 space-y-2">
          <h1 className="mf-heading text-2xl">{t.title}</h1>
          <p className="text-sm text-white/60">
            {[t.year, t.runtime ? `${t.runtime} min` : null, t.genres.map((g) => g.name).join(", ")].filter(Boolean).join(" · ")}
          </p>
          {t.overview && <p className="line-clamp-3 max-w-3xl text-white/80">{t.overview}</p>}
          <Link href={`/movie/${t.tmdbId}`} className="inline-block text-sm text-red-400 hover:underline">Details, cast, trailers and more like this →</Link>
        </div>
        <Banner size="160x300" minWidth={1024} className="shrink-0" />
      </div>
      <PromoBanner variant={1} placement="watch" sizes="(min-width: 700px) 672px, 100vw" className="max-w-2xl" />
      {!t.youtubeId && <p className="text-xs text-white/40">Keys: Space/K play·pause, ←/→ 10 s, F fullscreen, M mute.</p>}
    </main>
  );
}
