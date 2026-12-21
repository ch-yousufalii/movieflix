import { AdSlot } from "@/_components/ad-slot";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MediaGrid } from "@/_components/media";
import { getPerson } from "@/_lib/catalogue";
import { watchLinks } from "@/_lib/films";
import { tmdbImage } from "@/_lib/site";

export const instant = false;

const idOf = (s: string) => (/^\d+$/.test(s) ? Number(s) : null);

export async function generateMetadata(props: PageProps<"/person/[id]">): Promise<Metadata> {
  const id = idOf((await props.params).id);
  const p = id ? await getPerson(id) : null;
  return p ? { title: p.name, description: p.biography.slice(0, 160) || `${p.name} filmography`, alternates: { canonical: `/person/${p.id}` } } : { title: "Not found" };
}

export default async function PersonPage(props: PageProps<"/person/[id]">) {
  const id = idOf((await props.params).id);
  const p = id ? await getPerson(id) : null;
  if (!p) notFound();
  const photo = tmdbImage(p.profilePath, "w342");
  const age = p.birthday ? Math.floor(((p.deathday ? new Date(p.deathday) : new Date()).getTime() - new Date(p.birthday).getTime()) / 31_557_600_000) : null;
  return (
    <main className="mx-auto max-w-[1600px] space-y-10 px-6 py-8 sm:px-12">
      <div className="flex flex-col gap-8 md:flex-row">
        <div className="w-48 shrink-0 space-y-3 sm:w-60">
          <div className="aspect-[2/3] overflow-hidden rounded-lg bg-white/5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo && <img src={photo} alt={p.name} className="h-full w-full object-cover" />}
          </div>
          <dl className="space-y-2 text-sm">
            {p.knownFor && <div><dt className="text-white/50">Known for</dt><dd>{p.knownFor}</dd></div>}
            {p.birthday && <div><dt className="text-white/50">Born</dt><dd>{p.birthday}{age !== null && !p.deathday ? ` (age ${age})` : ""}</dd></div>}
            {p.deathday && <div><dt className="text-white/50">Died</dt><dd>{p.deathday}{age !== null ? ` (aged ${age})` : ""}</dd></div>}
            {p.placeOfBirth && <div><dt className="text-white/50">Place of birth</dt><dd>{p.placeOfBirth}</dd></div>}
          </dl>
        </div>
        <div className="min-w-0 flex-1 space-y-4">
          <h1 className="mf-heading text-3xl sm:text-4xl">{p.name}</h1>
          {p.biography ? (
            <details className="group max-w-4xl">
              <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                <p className="line-clamp-6 leading-relaxed whitespace-pre-line text-white/80 group-open:line-clamp-none">{p.biography}</p>
                {p.biography.length > 600 && <span className="text-sm text-white/50 group-open:hidden">Read more ›</span>}
              </summary>
            </details>
          ) : (
            <p className="text-white/50">No biography yet.</p>
          )}
          {p.photos.length > 1 && (
            <ul className="[scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex gap-2 overflow-x-auto">
              {p.photos.map((ph) => (
                // eslint-disable-next-line @next/next/no-img-element
                <li key={ph} className="shrink-0"><img src={tmdbImage(ph, "w185")!} alt="" loading="lazy" className="h-36 w-24 rounded object-cover" /></li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Movies &amp; shows</h2>
        <div className="flex gap-8">
          <div className="min-w-0 flex-1"><MediaGrid items={p.credits} streamable={watchLinks} /></div>
          {p.credits.length >= 12 && (
            <AdSlot id="credits-sidebar" format={p.credits.length >= 24 ? "tall" : "rail"} className="hidden w-40 shrink-0 xl:block" />
          )}
        </div>
      </section>
    </main>
  );
}
