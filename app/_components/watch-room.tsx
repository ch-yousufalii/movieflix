"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ADS_ENABLED } from "@/_lib/site";
import { playbackSources, episodeHref } from "@/_lib/movie-sources";
import { AdFrame } from "./ad-frame";
import { WatchAd } from "./watch-ad";
import { ExternalMovie } from "./external-movie";
import { WatchLayout } from "./watch-layout";
import styles from "./watch-room.module.css";

export type SeriesGuide = {
  season:number;
  seasons:number[];
  episodes:{number:number;name:string;runtime:number|null}[];
};
type Props = {id:number; title:string; runtime:number|null; adPreview:boolean; series?:SeriesGuide};

export function TitleWatch(props: Props) {
  const query = useSearchParams();
  if (query.get("watch")!=="1") return null;
  const requested = query.get("episode");
  const selected = requested === null ? props.series?.episodes[0]
    : props.series?.episodes.find(e=>e.number===Number(requested));
  if (props.series && (!selected || !Number.isSafeInteger(selected.number) || selected.number < 1))
    return <p className="text-sm text-neutral-600">This episode is unavailable. Select another episode below.</p>;
  return <WatchRoom key={[props.id,props.series?.season,selected?.number].join("-")} {...props}
    episode={selected?.number} runtime={selected?.runtime ?? props.runtime}
    preferred={query.get("server")}/>;
}

function WatchRoom({id,title,runtime,adPreview,series,episode,preferred}:Props & {episode?:number;preferred:string|null}) {
  const router=useRouter();
  const dialog=useRef<HTMLDialogElement>(null);
  const entries=playbackSources(id,series && episode ? {season:series.season,episode} : undefined);
  const [index,setIndex]=useState(()=>Math.max(0,entries.findIndex(item=>item.provider===preferred)));
  const current=entries[index];
  const ads=ADS_ENABLED || adPreview;
  const [preroll,setPreroll]=useState(ads);
  const href=series ? `/tv/${id}?season=${series.season}#episodes` : "/movie/"+id;
  const name=series ? `${title} · S${series.season} E${episode}` : title;
  function changeEpisode(season:number,number?:number) {
    router.push(episodeHref(id,season,number)+"&server="+encodeURIComponent(current.provider));
  }
  useEffect(()=>{
    const element=dialog.current!;
    element.showModal();
    element.focus({preventScroll:true});
    const old=document.body.style.overflow;
    document.body.style.overflow="hidden";
    return ()=>{element.close();document.body.style.overflow=old;};
  },[]);

  return <dialog className={styles.room} ref={dialog} aria-label={name+" player"}
    onCancel={event=>{event.preventDefault(); router.replace(href);}}>
    <div className={styles.top}>
      <a href={href} className={styles.logo}>MOVIE<span>FLIX</span></a>
      <h1>{name}</h1>
      <a href={href} className="ml-auto shrink-0 text-sm text-white/80 hover:underline">Back to details</a>
    </div>
    {preroll ? <div className="flex min-h-[65vh] items-center justify-center">
      <div className="w-full max-w-3xl"><WatchAd mode="start" onDone={()=>setPreroll(false)}/></div>
    </div> : <WatchLayout preview={adPreview} player={
      <ExternalMovie key={current.url} source={{...current,title:name}} runtime={runtime} ads={ads}/>
    }>
      <div className="mt-4 px-4 sm:px-0">
        {series && <div className="mb-4 flex flex-wrap gap-2">
          <select className="mf-select min-h-11 rounded-lg bg-[#242428] px-3 text-sm" aria-label="Season"
            value={series.season} onChange={e=>changeEpisode(Number(e.target.value))}>
            {series.seasons.map(n=><option key={n} value={n}>{n===0?"Specials":"Season "+n}</option>)}
          </select>
          <select className="mf-select min-h-11 min-w-0 flex-1 basis-52 rounded-lg bg-[#242428] px-3 text-sm"
            aria-label="Episode" value={episode} onChange={e=>changeEpisode(series.season,Number(e.target.value))}>
            {series.episodes.map(e=><option key={e.number} value={e.number}>Episode {e.number} {e.name}</option>)}
          </select>
        </div>}
        <div role="group" aria-label="Playback server" className="flex flex-wrap items-center gap-2">
          {entries.map((item,i) => <button key={item.provider} aria-pressed={index===i}
            className="min-h-11 cursor-pointer rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20 aria-pressed:bg-brand"
            onClick={()=>{
              setIndex(i);
              // The server list can be a full screen below the new Play button.
              dialog.current?.scrollTo(0,0);
            }}>{item.provider}</button>)}
        </div>
        <div className="my-3 flex flex-wrap gap-2">
          {entries.filter(item=>item.provider==="VidNest" || item.provider===current.provider || item.provider==="VidSrc").map(item=>
            <a key={item.provider} href={item.url} target="_blank" rel="noopener noreferrer"
              className="flex min-h-11 items-center justify-center rounded-lg border border-white/25 px-3 text-sm font-semibold hover:bg-white/10">
              Open {item.provider} ↗
            </a>)}
        </div>
        <p className="text-sm text-white/75">If a server doesn’t work, switch servers or try again in 2 minutes. Thanks for your patience.</p>
        <p className="mt-1 text-sm text-white/75">Switch servers to watch here. PrimeSrc also offers sandboxed playback. Links marked ↗ open a new tab.</p>
        <a href={series?"/tv":"/movies"} className="mt-4 inline-block text-sm font-semibold hover:underline">Browse {series?"series":"movies"} →</a>
      </div>
      {ADS_ENABLED && <div data-ad-slot="watch-below" className="my-6"><AdFrame format="banner"/></div>}
    </WatchLayout>}
  </dialog>;
}
