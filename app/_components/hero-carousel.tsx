"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

export type Slide = { key: string; title: string; overview: string; image: string | null; meta: string; href: string; watchHref: string | null };

/**
 * Featured carousel: the centre card is large with a red glow, its neighbours sit smaller beside it.
 * Advances every 7 s (paused on hover and for reduced motion), with arrows, dots and arrow keys.
 */
export function HeroCarousel({ heading, slides }: { heading: React.ReactNode; slides: Slide[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const n = slides.length;
  const go = useCallback((d: number) => setI((x) => (x + d + n) % n), [n]);
  useEffect(() => {
    if (paused || n < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => go(1), 7000);
    return () => clearInterval(t);
  }, [paused, n, go]);
  if (!n) return null;
  // Keep each film mounted so CSS can interpolate between its old and new positions.
  const card = (s: Slide, index: number) => {
    const offset = (index - i + n) % n;
    const distance = offset > n / 2 ? offset - n : offset;
    const center = distance === 0;
    const adjacent = Math.abs(distance) === 1;
    return (
      <article
        key={s.key}
        data-position={Math.max(-2, Math.min(2, distance))}
        inert={!center && !adjacent}
        className="hero-card relative col-start-1 row-start-1 flex min-w-0 flex-col justify-end overflow-hidden rounded-2xl bg-neutral-900"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {s.image && (center || adjacent) && <img src={s.image} srcSet={`${s.image.replace("/w1280/", "/w780/")} 780w, ${s.image} 1280w`} sizes="(min-width: 768px) 52vw, 100vw" alt="" decoding="async" fetchPriority={center ? "high" : "low"} className="absolute inset-0 h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/5" />
        {center && (
          <div className="relative space-y-2 p-4 sm:p-6">
            <p className="text-xs font-semibold tracking-wider text-white/70 uppercase">{s.meta}</p>
            <h3 className="font-[family-name:var(--font-display)] text-2xl leading-tight font-black wrap-anywhere uppercase italic drop-shadow sm:text-3xl lg:text-4xl">{s.title}</h3>
            <p className="line-clamp-2 max-w-2xl text-sm text-white/85 sm:line-clamp-3">{s.overview}</p>
            <div className="flex flex-wrap gap-2 pt-2">
              {s.watchHref && <a href={s.watchHref} className="inline-flex items-center gap-2 rounded-lg bg-brand px-3 py-2.5 text-sm sm:px-5 font-bold shadow-lg hover:bg-brand-dark">▶ Watch free</a>}
              <Link href={s.href} className="inline-flex items-center gap-2 rounded-lg bg-white/20 px-3 py-2.5 text-sm sm:px-5 font-bold backdrop-blur hover:bg-white/30">ⓘ Details</Link>
            </div>
          </div>
        )}
        {adjacent && (
          <button onClick={() => go(distance)} aria-label={`Show ${s.title}`} className="absolute inset-0 hidden cursor-pointer items-end p-[5%] md:flex text-left">
            <span className="font-[family-name:var(--font-display)] text-[clamp(1.6rem,2.7vw,2.65rem)] leading-tight font-black uppercase italic">{s.title}</span>
          </button>
        )}
      </article>
    );
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured"
      className="mx-auto max-w-[1600px] overflow-x-clip px-5 pt-8 sm:px-10"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onKeyDown={(e) => (e.key === "ArrowLeft" ? go(-1) : e.key === "ArrowRight" ? go(1) : null)}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const dx = touchX.current === null ? 0 : e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
      }}
    >
      <div className="mb-5">{heading}</div>
      <div className="relative flex items-center justify-center">
        <button onClick={() => go(-1)} aria-label="Previous" className="absolute left-0 z-20 -ml-2 hidden h-10 w-10 items-center justify-center rounded-full bg-white text-2xl text-neutral-900 shadow-lg hover:bg-brand hover:text-white sm:-ml-4 sm:flex">‹</button>
        <div className="relative grid aspect-[16/10] min-h-72 w-full sm:min-h-84 md:w-[52%]">
          {slides.map(card)}
        </div>
        <button onClick={() => go(1)} aria-label="Next" className="absolute right-0 z-20 -mr-2 hidden h-10 w-10 items-center justify-center rounded-full bg-white text-2xl text-neutral-900 shadow-lg hover:bg-brand hover:text-white sm:-mr-4 sm:flex">›</button>
      </div>
      <div className="mt-5 flex justify-center gap-2" role="tablist" aria-label="Choose slide">
        {slides.map((s, k) => (
          <button key={s.key} role="tab" aria-selected={k === i} aria-label={s.title} onClick={() => setI(k)} className={`h-1.5 rounded-full transition-all ${k === i ? "w-10 bg-brand" : "w-5 bg-white/40 hover:bg-white/70"}`} />
        ))}
      </div>
    </section>
  );
}
