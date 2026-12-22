import movies from "@/_data/player-trial.json";
import { tmdbImage } from "@/_lib/site";

export const metadata = { title: "Player test", robots: { index: false, follow: false } };

export default function PlayerTest() {
  return <main className="mx-auto max-w-7xl px-5 py-10 sm:px-10">
    <h1 className="mf-heading text-4xl">Player test</h1>
    <p className="mt-3 mb-8 text-white/70">Choose one of {movies.length} movies. Switch between VidRock and VidSrc below the player.</p>
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {movies.map((movie,i) => <li key={movie.id}>
        <a href={`/movie/${movie.id}?watch=1`} className="group block rounded-lg focus-visible:ring-2 focus-visible:ring-brand">
          <div className="relative overflow-hidden rounded-lg bg-white/5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={tmdbImage(movie.poster,"w342")!} width="342" height="513" alt="" loading={i<5?"eager":"lazy"}
              className="aspect-[2/3] w-full object-cover transition-transform group-hover:scale-105" />
            <span className="absolute right-3 bottom-3 rounded-full bg-brand px-3 py-2 text-sm font-semibold">▶ Watch</span>
          </div>
          <h2 className="mt-3 font-semibold">{movie.title}</h2>
          <span className="text-sm text-white/60">{movie.year}</span>
        </a>
      </li>)}
    </ul>
  </main>;
}
