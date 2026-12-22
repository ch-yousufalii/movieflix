"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MediaCard } from "@/_lib/catalogue";
import { tmdbImage } from "@/_lib/site";
import { SPIN_ERAS, SPIN_GENRES } from "@/_lib/spin";

const STEP = 108; // poster width plus gap
const STOP = 25; // where the winner sits in the reel
const GROUPS = [
  ["type", "Type", [["", "Anything"], ["movie", "Movie"], ["tv", "Series"]]],
  ["genre", "Genre", [["", "Any genre"], ...Object.keys(SPIN_GENRES).map((g) => [g, g])]],
  ["era", "Era", [["", "Any year"], ...Object.keys(SPIN_ERAS).map((e) => [e, e])]],
] as const;

/** "Can't decide?": filters, a reel of posters that slows to a stop, and the pick. */
export function SpinPicker() {
  const dialog = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const run = useRef(0);
  const [filters, setFilters] = useState({ type: "", genre: "", era: "" });
  const [reel, setReel] = useState<MediaCard[]>([]);
  const [offset, setOffset] = useState(0);
  const [state, setState] = useState<"idle" | "spinning" | "done" | "empty">("idle");

  async function spin() {
    const mine = ++run.current;
    setState("spinning");
    const items: MediaCard[] = await fetch("/api/spin?" + new URLSearchParams(filters)).then((r) => (r.ok ? r.json() : [])).catch(() => []);
    if (mine !== run.current) return;
    if (!items.length) { setReel([]); return setState("empty"); }
    const winner = items[Math.floor(Math.random() * items.length)];
    const next = Array.from({ length: STOP + 5 }, (_, i) => (i === STOP ? winner : items[Math.floor(Math.random() * items.length)]));
    setOffset(0);
    setReel(next);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Two frames: the strip must be painted at the start before it can glide to the end.
    requestAnimationFrame(() => requestAnimationFrame(() => setOffset((strip.current?.clientWidth ?? 0) / 2 - (STOP * STEP + 48))));
    setTimeout(() => { if (mine === run.current) setState("done"); }, calm ? 50 : 3300);
  }

  const open = useCallback(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  const close = () => dialog.current?.close();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as Element | null)?.closest?.("input, textarea, select, [contenteditable]");
      if (e.key.toLowerCase() === "r" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector("dialog[open]")) open();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);

  const pick = state === "done" ? reel[STOP] : null;
  return (
    <>
      <button type="button" onClick={open} aria-label="Pick something for me" title="Pick something for me (R)"
        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/10 text-lg hover:bg-white/20">🎲</button>
      <dialog ref={dialog} aria-label="Spin for something to watch" onClick={(e) => e.target === e.currentTarget && close()}
        className="m-auto max-h-[92vh] w-[min(720px,94vw)] overflow-y-auto rounded-3xl border border-white/15 bg-[#17141a] p-0 text-left text-sm font-normal whitespace-normal text-white shadow-2xl backdrop:bg-black/80">
        <div className="space-y-4 p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-2xl font-black">Can’t decide? Spin it.</h2>
              <p className="text-white/65">Choose a vibe, hit spin and let MovieFlix pick tonight’s watch.</p>
            </div>
            <button type="button" onClick={close} aria-label="Close" className="h-10 w-10 shrink-0 cursor-pointer rounded-full bg-white/10 hover:bg-white/20">✕</button>
          </div>
          {GROUPS.map(([key, label, options]) => (
            <div key={key} role="group" aria-label={label} className="flex flex-wrap gap-2">
              <span className="w-14 py-2 text-[10px] font-extrabold tracking-widest text-white/50 uppercase">{label}</span>
              <div className="flex min-w-0 flex-1 flex-wrap gap-2">
                {options.map(([value, text]) => (
                  <button key={value} type="button" aria-pressed={filters[key] === value} onClick={() => setFilters((f) => ({ ...f, [key]: value }))}
                    className="cursor-pointer rounded-full bg-white/10 px-3 py-1.5 hover:bg-white/20 aria-pressed:bg-white aria-pressed:text-black">{text}</button>
                ))}
              </div>
            </div>
          ))}
          {reel.length > 0 && (
            <div ref={strip} aria-hidden className="relative h-40 overflow-hidden">
              <div className="flex gap-3 py-2" style={{ transform: `translateX(${offset}px)`, transition: offset ? "transform 3.2s cubic-bezier(.12,.8,.2,1)" : "none" }}>
                {reel.map((m, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={i} src={tmdbImage(m.posterPath, "w154")!} alt="" width={96} height={144} className={`h-36 w-24 shrink-0 rounded-lg object-cover ${state === "done" && i === STOP ? "border-2 border-white" : ""}`} />
                ))}
              </div>
              <span className="absolute inset-y-0 left-1/2 w-0.5 bg-brand" />
            </div>
          )}
          <div aria-live="polite">
            {pick && (
              <article className="flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={tmdbImage(pick.posterPath, "w185")!} alt="" width={92} height={138} className="h-auto w-24 shrink-0 self-start rounded-lg" />
                <div className="min-w-0 space-y-1.5">
                  <p className="text-[10px] font-extrabold tracking-widest text-amber-300 uppercase">✨ Your pick</p>
                  <h3 className="text-xl font-bold">{pick.title}</h3>
                  <p className="text-white/65">{[pick.rating && "★ " + pick.rating, pick.year, pick.kind === "tv" ? "Series" : "Movie"].filter(Boolean).join("  ·  ")}</p>
                  <p className="line-clamp-3 text-white/75">{pick.overview}</p>
                  <Link href={`/${pick.kind}/${pick.id}`} onClick={close} className="inline-block rounded-lg bg-brand px-4 py-2 font-bold">▶ Watch free</Link>
                </div>
              </article>
            )}
            {state === "empty" && <p className="text-white/65">Nothing matched. Try other filters.</p>}
          </div>
          <button type="button" onClick={spin} disabled={state === "spinning"} className="cursor-pointer rounded-xl bg-brand px-6 py-3 font-bold disabled:opacity-60">
            🎲 {state === "spinning" ? "Spinning…" : state === "done" ? "Spin again" : "Spin"}
          </button>
        </div>
      </dialog>
    </>
  );
}
