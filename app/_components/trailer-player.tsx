"use client";

import { useState } from "react";
import type { Video } from "@/_lib/catalogue";

/**
 * Trailer player. Nothing loads from YouTube until the viewer clicks (privacy + speed);
 * then it plays inline from the no-cookie domain. Extra videos (teasers, clips) switch the player.
 */
export function TrailerPlayer({ videos, backdrop, title, autoOpen = false }: { videos: Video[]; backdrop: string | null; title: string; autoOpen?: boolean }) {
  const [current, setCurrent] = useState<Video | null>(autoOpen ? videos[0] ?? null : null);
  if (!videos.length) return null;
  return (
    <div className="space-y-3">
      <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black">
        {current ? (
          <iframe
            key={current.key}
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(current.key)}?autoplay=1&rel=0&modestbranding=1`}
            title={`${title}: ${current.name}`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="h-full w-full"
          />
        ) : (
          <button onClick={() => setCurrent(videos[0])} className="group absolute inset-0 h-full w-full" aria-label={`Play ${title} trailer`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {backdrop && <img src={backdrop} alt="" className="h-full w-full object-cover opacity-70 transition group-hover:opacity-90" />}
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-3">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-2xl shadow-xl transition group-hover:scale-110">▶</span>
              <span className="rounded bg-black/60 px-3 py-1 text-sm font-medium">Play trailer · {videos[0].name}</span>
            </span>
          </button>
        )}
      </div>
      {videos.length > 1 && (
        <ul className="[scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex gap-2 overflow-x-auto pb-1" aria-label="More videos">
          {videos.slice(0, 12).map((v) => (
            <li key={v.key} className="shrink-0">
              <button
                onClick={() => setCurrent(v)}
                aria-pressed={current?.key === v.key}
                className={`max-w-56 truncate rounded-full border px-3 py-1.5 text-xs ${current?.key === v.key ? "border-red-500 bg-red-500/15 text-white" : "border-white/15 text-white/70 hover:bg-white/10"}`}
              >
                {v.type}: {v.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
