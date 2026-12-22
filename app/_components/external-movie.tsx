"use client";

import { useEffect, useRef, useState } from "react";
import { adPoints, playerEvent } from "@/_lib/ad-timing";
import { WatchAd } from "./watch-ad";
import { ADS_ENABLED } from "@/_lib/site";
import { DIRECT_LINK } from "./ads";
import type { Source } from "@/_lib/movie-sources";

// The sponsor tab opens once per title per page load, not on every retry or server switch.
const sponsored = new Set<string>();

type PlayerProps = {source:Source & {title:string}; runtime:number|null; ads:boolean; servers?:React.ReactNode};

export function ExternalMovie(props: PlayerProps) {
  // A shared URL can select a server, but only a viewer action can load a standard embed.
  const [mode,setMode] = useState<"standard"|"sandbox"|null>(null);
  const [attempt,setAttempt] = useState(0);
  const {source, servers} = props;
  return <>
    {mode ? <PlayerFrame key={attempt} {...props} sandboxed={mode==="sandbox"}/> :
    <div className="flex aspect-video min-h-52 max-h-[70vh] w-full flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-black px-5 text-center">
      <button type="button" onClick={()=>{
        if (ADS_ENABLED && !sponsored.has(source.title)) {
          sponsored.add(source.title);
          window.open(DIRECT_LINK,"_blank","noopener,noreferrer");
        }
        setMode("standard");
      }} aria-describedby="player-notice"
        className="min-h-12 cursor-pointer rounded-full bg-brand px-8 py-3 font-bold text-white shadow-lg shadow-brand/30 hover:bg-brand-dark">
        ▶ Play now
      </button>
      <p id="player-notice" className="max-w-md text-sm text-white/65">
        This player may open pop-ups. Close them and ignore download requests.
      </p>
      {source.provider==="PrimeSrc" && <button type="button" onClick={()=>setMode("sandbox")}
        className="min-h-11 cursor-pointer px-3 text-sm font-semibold text-white/90 underline">
        Try with sandbox on
      </button>}
    </div>}
    <div className="mf-glass mt-3 flex flex-wrap items-center gap-3 rounded-2xl p-3">
      {servers}
      <button type="button" disabled={!mode} onClick={()=>setAttempt(n=>n+1)}
        className="min-h-11 shrink-0 cursor-pointer rounded-full sm:ml-auto border border-white/25 px-5 text-sm font-semibold hover:bg-white/10 disabled:cursor-default disabled:opacity-40">
        ↻ Retry player
      </button>
    </div>
    <p className="mt-2 px-1 text-sm text-white/65">If any server is not working, please try a different server. If it still does not work, wait 1 to 2 minutes, reload the site and try again.</p>
    {mode && <p className="mt-1 px-1 text-xs text-white/55">{mode==="sandbox" ? "Sandbox on." : "If a pop-up opens, close it and press play again."}</p>}
  </>;
}

function PlayerFrame({source, runtime, ads, sandboxed}: PlayerProps & {sandboxed:boolean}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ad, setAd] = useState<"resume"|"banner"|null>(null);
  const controlled = source.provider === "VidSrc";
  function command(action:"play"|"pause") {
    frame.current?.contentWindow?.postMessage({player:true,action}, "https://vidsrc.sh");
  }

  useEffect(() => {
    if (!ads) return;
    // Without progress reports from the provider, the two breaks run on the clock from the moment Play was pressed.
    const timers:number[] = [];
    function show(after:number) {
      timers.push(window.setTimeout(() => {
        if (document.hidden || document.fullscreenElement) show(20_000);
        else setAd("banner");
      },after));
    }
    adPoints((runtime || 90)*60).forEach(seconds => show(seconds*1000));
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
      sandbox={sandboxed ? "allow-scripts allow-same-origin" : undefined} referrerPolicy="origin"
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
    {ad && <div className={ad==="resume" ? "absolute inset-0 flex items-center overflow-auto bg-black/90" : "absolute inset-x-0 bottom-0 mx-auto max-w-lg p-2"}>
      <WatchAd mode={ad} onDone={()=>{
        setAd(null);
        if (ad==="resume") command("play");
      }}/>
    </div>}
  </div>;
}
