"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { TrailerCard } from "@/_lib/catalogue";
import { tmdbImage } from "@/_lib/site";
import { mediaHref } from "./media";
import { Scroller } from "./scroller";

// Fixed locale and zone so the server and browser render the same label.
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** "New trailers this week": wide cards that play the trailer in a pop-up player, in place. */
export function TrailerRow({ items }: { items: TrailerCard[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [playing, setPlaying] = useState<TrailerCard | null>(null);

  const open = (t: TrailerCard) => {
    setPlaying(t);
    dialog.current?.showModal();
  };
  // Clearing the video on close stops playback (the iframe is removed).
  const close = () => dialog.current?.close();

  if (!items.length) return null;
  const heading = "New trailers this week";
  return (
    <section aria-label={heading} className="space-y-1">
      <h2 className="text-lg font-semibold sm:text-xl">{heading}</h2>
      <Scroller label={heading}>
        {items.map((t) => (
          <li key={t.id} className="w-64 shrink-0 snap-start sm:w-72">
            <button onClick={() => open(t)} className="group block w-full rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-red-500" aria-label={`Play ${t.title}: ${t.videoName}`}>
              <div className="relative aspect-video overflow-hidden rounded-md bg-white/5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={tmdbImage(t.backdropPath, "w780")!} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                <span className="absolute top-1.5 left-1.5 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold tracking-wide uppercase">New</span>
                <span aria-hidden className="absolute inset-0 m-auto flex h-12 w-12 items-center justify-center rounded-full bg-black/60 text-lg ring-2 ring-white/70 transition group-hover:scale-110 group-hover:bg-red-600 group-hover:ring-red-600">▶</span>
                <div className="absolute inset-x-0 bottom-0 p-2.5">
                  <p className="line-clamp-1 text-sm font-semibold drop-shadow">{t.title}</p>
                  <p className="line-clamp-1 text-[11px] text-white/70">{t.videoName} · {shortDate(t.publishedAt)}</p>
                </div>
              </div>
            </button>
          </li>
        ))}
      </Scroller>

      <dialog
        ref={dialog}
        onClose={() => setPlaying(null)}
        onClick={(e) => e.target === e.currentTarget && close()}
        aria-label={playing ? `${playing.title}: ${playing.videoName}` : "Trailer"}
        className="m-auto w-[min(1100px,94vw)] bg-transparent p-0 text-white backdrop:bg-black/85"
      >
        {playing && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="truncate text-lg font-semibold">{playing.title}</p>
                <p className="truncate text-sm text-white/60">{playing.videoName}</p>
              </div>
              <button onClick={close} aria-label="Close trailer" className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20">✕ Close</button>
            </div>
            <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(playing.videoKey)}?autoplay=1&rel=0&modestbranding=1`}
                title={`${playing.title}: ${playing.videoName}`}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                className="h-full w-full"
              />
            </div>
            <Link href={mediaHref(playing)} onClick={close} className="inline-block text-sm text-red-400 hover:underline">Details, cast and more trailers →</Link>
          </div>
        )}
      </dialog>
    </section>
  );
}
