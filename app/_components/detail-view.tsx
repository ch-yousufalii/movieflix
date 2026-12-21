import { EmbeddedTitle } from "@/_components/embedded-title";
import { RequestTitle } from "@/_components/request-title";
import Link from "next/link";
import { Fragment } from "react";
import { AdSlot, previewAds } from "@/_components/ad-slot";
import { PersonCard, PosterCard, Stars } from "@/_components/media";
import { Scroller } from "@/_components/scroller";
import { TrailerPlayer } from "@/_components/trailer-player";
import type { Detail, Episode } from "@/_lib/catalogue";
import type { WatchLinks } from "@/_lib/films";
import { tmdbImage } from "@/_lib/site";

function runtime(min: number | null) {
  if (!min) return null;
  return min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min}m`;
}

function fmtDate(d: string | null) {
  return d ? new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : null;
}

export function DetailView({
  d,
  watchHref,
  season,
  episodes,
  streamable,
}: {
  d: Detail;
  watchHref: string | null;
  season: number | null;
  episodes: Episode[] | null;
  streamable: WatchLinks;
}) {
  const backdrop = tmdbImage(d.backdropPath, "original");
  const isTv = d.kind === "tv";
  const section = isTv ? { href: "/tv", label: "TV Shows" } : { href: "/movies", label: "Movies" };
  const regularSeasons = d.seasons.filter((s) => s.number > 0);

  const tabs = [
    isTv && regularSeasons.length ? { id: "episodes", label: "Episodes" } : null,
    d.videos.length ? { id: "trailer", label: "Trailers" } : null,
    d.cast.length ? { id: "cast", label: "Top Cast" } : null,
    d.crew.length ? { id: "crew", label: "Crew" } : null,
    { id: "reviews", label: "User Reviews" },
    { id: "details", label: "Details" },
  ].filter((t): t is { id: string; label: string } => !!t);

  const people = (re: RegExp) => d.crew.filter((c) => re.test(c.role)).slice(0, 3);
  const directors = people(/Director/);
  const writers = people(isTv ? /Creator|Writer|Screenplay/ : /Screenplay|Writer|Story|Novel/);
  const facts = [
    d.certification ? ["Rating", d.certification] : null,
    isTv ? ["Seasons", `${d.seasonCount} · ${d.episodeCount} ep`] : runtime(d.runtime) ? ["Running time", runtime(d.runtime)!] : null,
    d.rating ? ["Score", `${d.rating.toFixed(1)} / 10`] : null,
    d.date ? [isTv ? "First aired" : "Release date", fmtDate(d.date)!] : null,
  ].filter((x): x is [string, string] => !!x);
  const icons: { id: string; label: string; path: string }[] = [
    d.cast.length ? { id: "cast", label: "Cast & Crew", path: "M17 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M10 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm11 10v-2a4 4 0 0 0-3-3.87M16 2.13a4 4 0 0 1 0 7.75" } : null,
    isTv && regularSeasons.length ? { id: "episodes", label: "Episodes", path: "M4 6h16M4 12h16M4 18h10" } : null,
    d.videos.length ? { id: "trailer", label: "Videos", path: "M15 10l5-3v10l-5-3M3 6h12v12H3z" } : null,
    { id: "reviews", label: "Reviews", path: "M7 8h10M7 12h6m-9 8 3-3h11a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v15Z" },
    { id: "details", label: "Facts", path: "M12 16v-4m0-4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z" },
  ].filter((x): x is { id: string; label: string; path: string } => !!x);

  const showSidebar = previewAds || d.related.length > 18;
  return (
    <main className="pb-16">
      {/* Backdrop band */}
      <section aria-hidden className="relative h-[34vh] min-h-56 overflow-hidden bg-neutral-900 sm:h-[52vh]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {backdrop && <img src={backdrop} alt="" fetchPriority="high" className="h-full w-full object-cover" />}
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/50 to-transparent" />
      </section>

      {/* White profile panel */}
      <section className="bg-white text-neutral-900">
        <div className="mx-auto max-w-[1600px] px-5 py-8 sm:px-10">
          <nav aria-label="Breadcrumb" className="mb-4 text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            <Link href="/" className="hover:text-brand">Home</Link> <span aria-hidden>›</span>{" "}
            <Link href={section.href} className="hover:text-brand">{section.label}</Link> <span aria-hidden>›</span>{" "}
            <span className="text-neutral-800">{d.title}</span>
          </nav>
          <div className="flex flex-col gap-6 border-b border-neutral-200 pb-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-2">
              <h1 className="font-[family-name:var(--font-display)] text-3xl font-extrabold tracking-[0.08em] uppercase sm:text-4xl">
                {d.title} {d.year && <span className="align-middle font-sans text-base font-normal tracking-normal text-neutral-500 normal-case">({isTv && d.endYear && d.endYear !== d.year ? `${d.year}–${d.endYear}` : d.year})</span>}
              </h1>
              {d.originalTitle && <p className="text-sm text-neutral-500">{d.originalTitle}</p>}
              {d.genres.length > 0 && (
                <p className="text-sm text-neutral-600">
                  {d.genres.map((g, i) => (
                    <Fragment key={g.id}>{i > 0 && <span aria-hidden className="mx-2 text-neutral-300">|</span>}<Link href={`${section.href}?genre=${g.id}`} className="hover:text-brand">{g.name}</Link></Fragment>
                  ))}
                </p>
              )}
              <Stars rating={d.rating} light className="[&>span]:text-neutral-500 [&_svg]:h-4 [&_svg]:w-4" />
            </div>
            {facts.length > 0 && (
              <dl className="flex flex-wrap gap-x-6 gap-y-3">
                {facts.map(([k, v], i) => (
                  <div key={k} className="flex items-center gap-6">
                    {i > 0 && <span aria-hidden className="hidden text-neutral-300 sm:block">›</span>}
                    <div><dt className="text-[10px] font-extrabold tracking-[0.15em] text-neutral-900 uppercase">{k}</dt><dd className="text-sm text-neutral-600">{v}</dd></div>
                  </div>
                ))}
              </dl>
            )}
          </div>

          <div className="grid gap-8 pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex gap-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {d.posterPath && <img src={tmdbImage(d.posterPath, "w342")!} alt={`Poster for ${d.title}`} width={228} height={342} className="w-32 shrink-0 self-start rounded shadow-xl sm:w-44" />}
              <div className="min-w-0 space-y-3 text-sm">
                {[["Director", directors], [isTv ? "Created by" : "Writer", writers], ["Cast", d.cast.slice(0, 4)]].map(([label, list]) =>
                  (list as typeof d.cast).length ? (
                    <div key={label as string}>
                      <p className="text-[10px] font-extrabold tracking-[0.15em] uppercase">{label as string}</p>
                      <p className="text-neutral-600">{(list as typeof d.cast).map((p, i) => <Fragment key={p.id}>{i > 0 && ", "}<Link href={`/person/${p.id}`} className="hover:text-brand">{p.name}</Link></Fragment>)}</p>
                    </div>
                  ) : null,
                )}
                {d.overview && (
                  <details className="group">
                    <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                      <p className="text-[10px] font-extrabold tracking-[0.15em] uppercase">Plot</p>
                      <p className="line-clamp-4 text-neutral-600 group-open:line-clamp-none">{d.overview}</p>
                      {d.overview.length > 220 && <span className="mt-2 inline-block bg-neutral-900 px-4 py-1.5 text-[10px] font-bold tracking-[0.15em] text-white uppercase group-open:hidden">Read more</span>}
                    </summary>
                  </details>
                )}
                <div className="flex flex-wrap gap-3 pt-1">
                  <EmbeddedTitle guide={{title:d.title,season,seasons:d.seasons.map(({number,episodeCount})=>({number,episodeCount})),
                    episodes:(episodes ?? []).map(({number,name,runtime,stillPath,overview})=>({number,name,runtime,stillPath,overview}))}}
                    localStreams={process.env.LOCAL_ADMIN_ENABLED==="true" && !process.env.VERCEL} poster={tmdbImage(d.backdropPath,"w1280")} key={`${d.kind}-${d.id}`} id={d.id} kind={d.kind}>
                  {watchHref ? (
                    <Link href={watchHref} target="_blank" rel="noopener" className="inline-flex items-center gap-2 rounded-md bg-brand px-6 py-2.5 font-bold text-white shadow-lg hover:bg-brand-dark">▶ Watch free</Link>
                  ) : (
                    <RequestTitle key={`${d.kind}-${d.id}`} id={d.id} kind={d.kind} title={d.title} year={d.year} />
                  )}
                  </EmbeddedTitle>
                </div>
              </div>
            </div>
            <div className="space-y-5">
              <ul className="flex border-b border-neutral-200 pb-4">
                {icons.map((ic) => (
                  <li key={ic.id} className="flex-1 border-neutral-200 text-center not-first:border-l">
                    <a href={`#${ic.id}`} className="group flex flex-col items-center gap-1.5 text-[11px] font-semibold text-neutral-700 hover:text-brand">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand text-white transition group-hover:scale-110">
                        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={ic.path} /></svg>
                      </span>
                      {ic.label}
                    </a>
                  </li>
                ))}
              </ul>
              {d.videos.length > 0 && (
                <div>
                  <p className="mb-2 text-[10px] font-extrabold tracking-[0.15em] uppercase">Trailer</p>
                  <TrailerPlayer videos={d.videos.slice(0, 1)} backdrop={tmdbImage(d.backdropPath, "w780")} title={d.title} />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {d.tagline && (
        <section className="bg-neutral-200 py-8 text-center text-neutral-700">
          <p className="mx-auto max-w-3xl px-5 font-serif text-lg italic">“{d.tagline}”</p>
          <p className="mt-2 text-[10px] font-extrabold tracking-[0.2em] text-neutral-900 uppercase">{d.title}</p>
        </section>
      )}

      {d.related.length > 0 && (
        <section aria-label="Related" className="bg-brand py-10">
          <div className="mx-auto max-w-[1600px] px-5 sm:px-10">
            <h2 className="mf-heading mb-6 flex items-center gap-6 text-xl text-white sm:text-2xl">
              <span aria-hidden className="h-px flex-1 bg-white/70" />Related {isTv ? "shows" : "movies"}<span aria-hidden className="h-px flex-1 bg-white/70" />
            </h2>
            <Scroller label="Related">
              {d.related.slice(0, 18).map((m) => (
                <li key={`${m.kind}-${m.id}`} className="w-32 shrink-0 snap-start text-center sm:w-40 [&_p]:text-white">
                  <PosterCard m={m} streamable={!!streamable[`${m.kind}:${m.id}`]} />
                </li>
              ))}
            </Scroller>
          </div>
        </section>
      )}

      <div className="mx-auto max-w-[1600px] px-5 pt-8 sm:px-10">
        <nav aria-label="Sections" className="[scrollbar-width:none] [&::-webkit-scrollbar]:hidden sticky top-16 z-30 -mx-5 mb-6 flex gap-6 overflow-x-auto border-b border-white/10 bg-[#08080a]/95 px-5 backdrop-blur sm:-mx-10 sm:px-10">
          {tabs.map((t) => (
            <a key={t.id} href={`#${t.id}`} className="border-b-2 border-transparent py-3 text-sm font-semibold whitespace-nowrap text-white/70 hover:border-brand hover:text-white">{t.label}</a>
          ))}
        </nav>

        <div className={showSidebar ? "grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]" : "min-w-0"}>
          <div className="min-w-0 space-y-12">
            {isTv && regularSeasons.length > 0 && (
              <section id="episodes" className="scroll-mt-32 space-y-4">
                <h2 className="text-xl font-semibold">Episodes</h2>
                <ul className="[scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex gap-2 overflow-x-auto pb-1" aria-label="Seasons">
                  {d.seasons.filter((s) => s.number > 0 || regularSeasons.length === 0).concat(d.seasons.filter((s) => s.number === 0)).map((s) => (
                    <li key={s.number} className="shrink-0">
                      <Link
                        href={`?season=${s.number}#episodes`}
                        scroll={false}
                        aria-current={s.number === season ? "true" : undefined}
                        className={`block rounded-full px-4 py-1.5 text-sm ${s.number === season ? "bg-white font-semibold text-black" : "bg-white/10 text-white/80 hover:bg-white/20"}`}
                      >
                        {s.number === 0 ? "Specials" : `Season ${s.number}`} <span className={s.number === season ? "text-black/60" : "text-white/40"}>· {s.episodeCount} ep</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                {episodes === null ? (
                  <p className="text-white/50">Episode list unavailable right now.</p>
                ) : (
                  <ol className="space-y-3">
                    {episodes.map((e) => (
                      <li key={e.number} className="flex gap-4 rounded-lg border border-white/5 bg-white/[0.03] p-3">
                        <span className="hidden w-6 shrink-0 self-center text-center text-2xl text-white/40 sm:block">{e.number}</span>
                        <div className="aspect-video w-36 shrink-0 overflow-hidden rounded bg-white/5 sm:w-48">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {e.stillPath && <img src={tmdbImage(e.stillPath, "w300")!} alt="" loading="lazy" className="h-full w-full object-cover" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-baseline justify-between gap-x-3 font-medium">
                            <span>{e.number}. {e.name}</span>
                            <span className="text-xs font-normal text-white/50">{[runtime(e.runtime), fmtDate(e.airDate), e.rating ? `★ ${e.rating.toFixed(1)}` : null].filter(Boolean).join(" · ")}</span>
                          </p>
                          <p className="mt-1 line-clamp-3 text-sm text-white/65">{e.overview || "No description yet."}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
                {d.nextEpisode && (
                  <p className="text-sm text-white/60">Next: S{d.nextEpisode.season} E{d.nextEpisode.episode} “{d.nextEpisode.name}” on {fmtDate(d.nextEpisode.airDate)}</p>
                )}
              </section>
            )}

            {d.videos.length > 0 && (
              <section id="trailer" className="scroll-mt-32 space-y-4">
                <h2 className="text-xl font-semibold">Trailers &amp; videos</h2>
                <TrailerPlayer videos={d.videos} backdrop={tmdbImage(d.backdropPath, "w1280")} title={d.title} />
              </section>
            )}

            {d.cast.length > 0 && (
              <section id="cast" className="scroll-mt-32 space-y-3">
                <h2 className="text-xl font-semibold">Top Cast <span className="text-white/40">({d.cast.length})</span></h2>
                <Scroller label="Top cast">
                  {d.cast.map((p) => (
                    <li key={p.id} className="snap-start"><PersonCard p={p} wide /></li>
                  ))}
                </Scroller>
              </section>
            )}

            {d.crew.length > 0 && (
              <section id="crew" className="scroll-mt-32 space-y-3">
                <h2 className="text-xl font-semibold">Crew</h2>
                <Scroller label="Crew">
                  {d.crew.map((p) => (
                    <li key={p.id} className="snap-start"><PersonCard p={p} /></li>
                  ))}
                </Scroller>
              </section>
            )}

            <AdSlot id="detail-before-reviews" className="lg:hidden" />
            <section id="reviews" className="scroll-mt-32 space-y-3">
              <h2 className="text-xl font-semibold">User Reviews</h2>
              {d.reviews.length === 0 ? (
                <p className="text-white/50">No reviews yet.</p>
              ) : (
                <ul className="space-y-3">
                  {d.reviews.map((r) => {
                    const avatar = tmdbImage(r.avatarPath, "w92");
                    return (
                      <li key={r.id} className="rounded-lg bg-white/[0.04] p-4">
                        <div className="flex items-center gap-3">
                          {avatar ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={avatar} alt="" className="h-10 w-10 rounded-full object-cover" />
                          ) : (
                            <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 font-semibold">{r.author[0]?.toUpperCase()}</span>
                          )}
                          <div>
                            <p className="font-medium">{r.author}{r.rating ? <span className="ml-2 text-sm text-amber-300">★ {r.rating}/10</span> : null}</p>
                            <p className="text-xs text-white/50">{new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
                          </div>
                        </div>
                        <details className="group mt-3">
                          <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                            <p className="line-clamp-4 text-sm whitespace-pre-line text-white/80 group-open:line-clamp-none">{r.content}</p>
                            {r.content.length > 400 && <span className="text-sm text-white/50 group-open:hidden">Read more ›</span>}
                          </summary>
                        </details>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="text-center text-xs text-white/40">Reviews from TMDB users</p>
            </section>

            <section id="details" className="scroll-mt-32 space-y-3">
              <h2 className="text-xl font-semibold">Details</h2>
              <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
                {[
                  ["Status", d.status],
                  [isTv ? "First aired" : "Release date", fmtDate(d.date)],
                  ["Countries", d.countries.join(", ")],
                  ["Languages", d.languages.join(", ")],
                  isTv ? ["Network", d.networks.map((n) => n.name).join(", ")] : null,
                  isTv ? ["Seasons / episodes", `${d.seasonCount} / ${d.episodeCount}`] : null,
                ]
                  .filter((x): x is [string, string] => !!x && !!x[1])
                  .map(([k, v]) => (
                    <div key={k}><dt className="text-white/50">{k}</dt><dd>{v}</dd></div>
                  ))}
                {d.collection && (
                  <div><dt className="text-white/50">Part of</dt><dd>{d.collection.name}</dd></div>
                )}
              </dl>
              <p className="flex gap-4 text-sm">
                {d.imdbId && <a href={`https://www.imdb.com/title/${d.imdbId}/`} target="_blank" rel="noopener noreferrer" className="text-sky-400 hover:underline">IMDb ↗</a>}
                <a href={`https://www.themoviedb.org/${d.kind}/${d.id}`} target="_blank" rel="noopener noreferrer" className="text-sky-400 hover:underline">TMDB ↗</a>
              </p>
            </section>
          </div>

          {showSidebar && <aside aria-label={previewAds ? "Sponsored and related titles" : "Related titles"} className={d.related.length > 18 ? "space-y-6" : "hidden lg:block"}>
            <AdSlot id="detail-sidebar" format="rectangle" className="hidden lg:block" />
            {d.related.length > 18 && (
              <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-2" aria-label="More like this">
                {d.related.slice(18, 24).map((m) => (
                  <li key={`${m.kind}-${m.id}`}><PosterCard m={m} streamable={!!streamable[`${m.kind}:${m.id}`]} /></li>
                ))}
              </ul>
            )}
          </aside>}
        </div>
      </div>
    </main>
  );
}

export function detailJsonLd(d: Detail, url: string) {
  return {
    "@context": "https://schema.org",
    "@type": d.kind === "tv" ? "TVSeries" : "Movie",
    name: d.title,
    ...(d.originalTitle ? { alternateName: d.originalTitle } : {}),
    description: d.overview || undefined,
    image: tmdbImage(d.posterPath, "w500") ?? undefined,
    datePublished: d.date ?? undefined,
    genre: d.genres.map((g) => g.name),
    ...(d.kind === "movie" && d.runtime ? { duration: `PT${d.runtime}M` } : {}),
    ...(d.kind === "tv" ? { numberOfSeasons: d.seasonCount, numberOfEpisodes: d.episodeCount } : {}),
    director: d.crew.filter((c) => c.role.includes("Director")).map((c) => ({ "@type": "Person", name: c.name })),
    actor: d.cast.slice(0, 8).map((c) => ({ "@type": "Person", name: c.name })),
    contentRating: d.certification ?? undefined,
    aggregateRating: d.rating && d.voteCount ? { "@type": "AggregateRating", ratingValue: d.rating, bestRating: 10, ratingCount: d.voteCount } : undefined,
    url,
  };
}
