"use client";

import { useEffect, useRef, useState } from "react";
import { adPoints, playerEvent } from "@/_lib/ad-timing";
import { WatchAd } from "./watch-ad";
import type { Source } from "@/_lib/movie-sources";

export function ExternalMovie({source, runtime, ads}: {source:Source & {title:string}; runtime:number|null; ads:boolean}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ad, setAd] = useState<"resume"|"banner"|null>(null);
  const controlled = source.provider === "VidSrc";
  function command(action:"play"|"pause") {
    frame.current?.contentWindow?.postMessage({player:true,action}, "https://vidsrc.sh");
  }

  useEffect(() => {
    if (!ads) return;
    // If the provider never reports progress, use a non-blocking banner.
    const timers = adPoints((runtime || 90)*60).map(seconds => window.setTimeout(() => {
        if (!document.hidden && !document.fullscreenElement) setAd("banner");
      },seconds*1000));
    const cancelBanners = () => timers.forEach(clearTimeout);
    if (!controlled) return cancelBanners;

    let points:number[] | undefined;
    let waiting = false;
    let timeout:number | undefined;
    function receive(event:MessageEvent) {
      if (event.origin !== "https://vidsrc.sh" || event.source !== frame.current?.contentWindow) return;
      const data = playerEvent(event.data);
      if (!data) return;
      if (data.status === "paused" && waiting) {
        waiting = false;
        clearTimeout(timeout);
        if (document.hidden || document.fullscreenElement) command("play");
        else setAd("resume");
        return;
      }
      if (data.status !== "playing" || !data.duration || waiting) return;
      setAd(current => current === "resume" ? null : current);
      if (!points) {
        cancelBanners();
        points = adPoints(data.duration);
      }
      if (!points.length || data.time < points[0] || document.hidden || document.fullscreenElement) return;
      points = points.filter(at => at > data.time);
      if (data.time > data.duration * 0.9) return;
      waiting = true;
      command("pause");
      // Never cover an iframe unless the provider acknowledges the pause.
      timeout = window.setTimeout(() => {
        waiting = false;
        if (!document.hidden && !document.fullscreenElement) setAd("banner");
      },2500);
    }
    window.addEventListener("message",receive);
    return () => {
      clearTimeout(timeout);
      cancelBanners();
      window.removeEventListener("message",receive);
    };
  },[ads,controlled,runtime]);

  return <div className="relative">
    <iframe ref={frame} title={source.title+" on "+source.provider} src={source.url}
      className="block aspect-video max-h-[70vh] w-full rounded-lg border-0 bg-black"
      sandbox="allow-scripts allow-same-origin" referrerPolicy="origin"
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
    {ad && <div className={ad==="resume" ? "absolute inset-0 flex items-center overflow-auto bg-black/90" : "mt-3"}>
      <WatchAd mode={ad} onDone={()=>{
        setAd(null);
        if (ad==="resume") command("play");
      }}/>
    </div>}
  </div>;
}
