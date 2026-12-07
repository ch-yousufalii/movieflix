import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Player } from "@/components/player";
import { SITE_NAME, SITE_URL, tmdbImage } from "@/lib/site";
import { getStreamItem } from "@/lib/sources/public";

// Blocking render so an item without authorised playback answers with a real 404, like /watch.
export const instant = false;

const idOf = (s: string) => (/^\d+$/.test(s) ? Number(s) : null);

async function load(param: string) {
  const id = idOf(param);
  return id ? getStreamItem(id) : null;
}

export async function generateMetadata(props: PageProps<"/stream/[id]">): Promise<Metadata> {
  const s = await load((await props.params).id);
  if (!s) return { title: "Not found", robots: { index: false } };
  // A film with a TMDB page is indexed there (this page would be a duplicate); the rest are indexed here.
  if (s.tmdbId) return { title: `Watch ${s.title}`, robots: { index: false }, alternates: { canonical: `/${s.kind}/${s.tmdbId}` } };
  const name = s.year ? `${s.title} (${s.year})` : s.title;
  const title = `Watch ${name} Free Online · Public Domain Classic`;
  const description = `Watch ${name} free online in full on ${SITE_NAME}. ${s.overview ? s.overview.slice(0, 110) : "A public-domain classic film streamed from the Internet Archive."}`.slice(0, 160);
  return { title, description, alternates: { canonical: `/stream/${s.id}` }, openGraph: { type: "video.movie", title, description } };
}

/** Playback of a media-source item (public-domain films today). The play API re-checks authorisation on every request. */
export default async function StreamPage(props: PageProps<"/stream/[id]">) {
  const s = await load((await props.params).id);
  if (!s) notFound();
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      {!s.tmdbId && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Movie",
              name: s.title,
              ...(s.year ? { datePublished: String(s.year) } : {}),
              ...(s.overview ? { description: s.overview } : {}),
              url: `${SITE_URL}/stream/${s.id}`,
              isAccessibleForFree: true,
              ...(s.sourceLicence ? { license: s.sourceLicence } : {}),
            }).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <Player titleId={s.id} api={`/api/sources/play/${s.id}`} title={s.title} poster={tmdbImage(s.backdropPath, "w1280")} />
      <div className="min-w-0 space-y-2">
        <h1 className="mf-heading text-2xl">{s.title}</h1>
        <p className="text-sm text-white/60">{[s.year, s.providerLabel].filter(Boolean).join(" · ")}</p>
        {s.overview && <p className="line-clamp-3 max-w-3xl text-white/80">{s.overview}</p>}
        {s.tmdbId && (
          <Link href={`/${s.kind}/${s.tmdbId}`} className="inline-block text-sm text-red-400 hover:underline">
            Details, cast, trailers and more like this →
          </Link>
        )}
      </div>
      <aside className="max-w-3xl rounded-lg border border-white/10 p-4 text-xs text-white/60">
        <p>
          {s.attribution ?? s.title}.{" "}
          {s.detailsUrl && (
            <a href={s.detailsUrl} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
              Source
            </a>
          )}
          {s.sourceLicence && (
            <>
              {" · "}
              <a href={s.sourceLicence} target="_blank" rel="noopener noreferrer license" className="underline hover:text-white">
                Licence
              </a>
            </>
          )}
        </p>
      </aside>
    </main>
  );
}
