"use client";

import { useRef } from "react";

/** Horizontal row with Netflix-style arrow buttons (still scrollable by touch, wheel and keyboard). */
export function Scroller({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLUListElement>(null);
  const go = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: "smooth" });
  const arrow =
    "absolute top-0 bottom-8 z-10 hidden w-12 items-center justify-center bg-black/50 text-3xl text-white opacity-0 transition group-hover/row:opacity-100 hover:bg-black/70 focus-visible:opacity-100 sm:flex";
  return (
    <div className="group/row relative">
      <button aria-label={`Scroll ${label} left`} onClick={() => go(-1)} className={`${arrow} left-0 -ml-5 sm:-ml-6 rounded-r-md`}>‹</button>
      <ul ref={ref} className="[scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-5 sm:-mx-6 flex snap-x scroll-px-5 sm:scroll-px-6 gap-2 overflow-x-auto px-5 sm:px-6 py-2 sm:gap-3">
        {children}
      </ul>
      <button aria-label={`Scroll ${label} right`} onClick={() => go(1)} className={`${arrow} right-0 -mr-5 sm:-mr-6 rounded-l-md`}>›</button>
    </div>
  );
}
