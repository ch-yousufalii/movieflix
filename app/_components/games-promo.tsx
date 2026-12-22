"use client";

import { useEffect, useState } from "react";

const MEDIA = "https://pub-d61b25fecbf14204ab5585517b48e41d.r2.dev/games";
const ART = ["blob-merge", "pipe-pop", "drift-drops", "memory-munch"];
const KEY = "mf-games-tucked";

/** Our own floating promo. It can be tucked into the screen edge and pulled out again, but not closed. */
export function GamesPromo() {
  // null until the saved choice is read, so it never flashes open for someone who tucked it away.
  const [tucked, setTucked] = useState<boolean | null>(null);
  useEffect(() => {
    let saved: string | null = null;
    try { saved = sessionStorage.getItem(KEY); } catch {}
    // Phones start tucked: an open card would cover the posters.
    const timer = setTimeout(() => setTucked(saved ? saved === "1" : window.innerWidth < 640));
    return () => clearTimeout(timer);
  }, []);
  function tuck(value: boolean) {
    setTucked(value);
    try { sessionStorage.setItem(KEY, value ? "1" : "0"); } catch {}
  }
  if (tucked === null) return null;
  if (tucked) return (
    <button type="button" onClick={() => tuck(false)} aria-label="Show free games"
      className="fixed top-1/2 right-0 z-30 -translate-y-1/2 cursor-pointer rounded-l-2xl border border-r-0 border-white/20 bg-brand px-2 py-4 text-xs font-extrabold tracking-widest text-white uppercase shadow-2xl [writing-mode:vertical-rl]">
      🎮 Free games
    </button>
  );
  return (
    <aside aria-label="Play free games" className="mf-promo fixed right-3 bottom-3 z-30 w-44 overflow-hidden rounded-2xl border border-white/20 bg-neutral-900 text-center text-white shadow-2xl sm:w-56">
      <button type="button" onClick={() => tuck(true)} aria-label="Minimize"
        className="absolute top-1 right-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-black/70 text-lg font-bold">›</button>
      <a href="https://renderingarcade.games" target="_blank" rel="noopener" className="block">
        <span className="grid grid-cols-2">
          {ART.map((slug) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={slug} src={`${MEDIA}/${slug}/media/thumb-320.webp`} alt="" width={160} height={90} loading="lazy" className="h-auto w-full" />
          ))}
        </span>
        <span className="block px-2 pt-2 text-base font-black uppercase">Play free games</span>
        <span className="m-2 block rounded-lg bg-brand py-2 text-sm font-bold">▶ Play now</span>
      </a>
    </aside>
  );
}
