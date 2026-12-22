import Link from "next/link";
import { serviceLogos } from "@/_lib/catalogue";
import { SERVICES } from "@/_lib/services";
import { tmdbImage } from "@/_lib/site";

export async function Services() {
  const logos = await serviceLogos();
  return (
    <section aria-label="Browse by service" className="space-y-3">
      <h2 className="mf-heading text-lg sm:text-xl">Browse by <b>service</b></h2>
      <ul className="flex gap-4 overflow-x-auto pb-2">
        {SERVICES.map((s) => (
          <li key={s.slug} className="w-20 shrink-0 sm:w-24">
            <Link href={`/browse/${s.slug}`} className="mf-card block rounded-2xl text-center text-[11px] font-bold tracking-wide text-white/70 uppercase hover:text-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logos[s.id] ? <img src={tmdbImage(logos[s.id], "w154")!} alt="" width={96} height={96} loading="lazy" className="mb-2 h-auto w-full rounded-2xl" />
                : <span aria-hidden className="mb-2 flex h-20 items-center justify-center rounded-2xl bg-white/10 text-2xl sm:h-24">{s.name[0]}</span>}
              {s.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
