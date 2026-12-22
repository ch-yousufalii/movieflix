"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { adSeconds, countdown, startSeconds } from "@/_lib/ad-timing";
import { ADS_ENABLED } from "@/_lib/site";
import { AdFrame } from "./ad-frame";

export function WatchAd({onDone, mode}: {onDone:()=>void; mode:"start"|"resume"|"banner"}) {
  // The opening break is a fixed wait that ends by itself; later breaks can be skipped.
  const total = mode==="start" ? startSeconds : adSeconds;
  const [clock, setClock] = useState(() => countdown(0, total));
  const done = useRef(false);
  function finish() {
    if (done.current) return;
    done.current = true;
    onDone();
  }
  const expire = useEffectEvent(finish);
  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => {
      const next = countdown(performance.now() - start, total);
      if (next.remaining === 0) {
        clearInterval(timer);
        expire();
      } else setClock(old => old.remaining === next.remaining ? old : next);
    }, 200);
    return () => clearInterval(timer);
  }, [total]);
  return <div className="flex w-full flex-col items-center justify-center gap-2 rounded-xl bg-[#131316] py-3 text-center text-sm text-white"
    data-ad-slot="watch-break" aria-label="Advertisement">
    <span className="text-xs font-semibold tracking-widest text-white/65 uppercase">Advertisement</span>
    {ADS_ENABLED ? <AdFrame format={mode==="start" ? "rectangle" : "banner"}/> : <strong>Ad preview</strong>}
    <progress max={total} value={total-clock.remaining} className="h-1 w-3/4 max-w-md accent-brand" />
    <div className="flex min-h-9 flex-wrap items-center justify-center gap-x-4 gap-y-1 px-2">
      <span role="timer">{mode==="banner" ? "Ad ends" : mode==="start" ? "Please wait · Player opens" : "Playback resumes"} in {clock.remaining}s</span>
      {mode==="start" ? null : clock.untilSkip > 0 ? <span className="text-white/65">Skip in {clock.untilSkip}s</span> :
        <button type="button" className="cursor-pointer rounded-md bg-white px-4 py-2 font-semibold text-black" onClick={finish}>Skip ad →</button>}
    </div>
  </div>;
}
