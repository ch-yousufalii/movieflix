"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ADS_ENABLED } from "@/_lib/site";
import { Games } from "./games";
import { GamesPromo } from "./games-promo";
import { EpisodePanel, type PanelEpisode } from "./episode-panel";
import { playbackSources } from "@/_lib/movie-sources";
import { AdFrame } from "./ad-frame";
import { WatchAd } from "./watch-ad";
import { ExternalMovie } from "./external-movie";
import { WatchLayout } from "./watch-layout";
import styles from "./watch-room.module.css";

export type SeriesGuide = {
  season:number;
  seasons:number[];
  episodes:PanelEpisode[];
};
export type TitleInfo = {poster:string|null; year:string|null; rating:number|null; genres:string; overview:string};
type Props = {info?:TitleInfo; id:number; title:string; runtime:number|null; adPreview:boolean; series?:SeriesGuide};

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

function WatchRoom({info,id,title,runtime,adPreview,series,episode,preferred}:Props & {episode?:number;preferred:string|null}) {
  const router=useRouter();
  const dialog=useRef<HTMLDialogElement>(null);
  const entries=playbackSources(id,series && episode ? {season:series.season,episode} : undefined);
  const [index,setIndex]=useState(()=>Math.max(0,entries.findIndex(item=>item.provider===preferred)));
  const current=entries[index];
  const ads=ADS_ENABLED || adPreview;
  const [preroll,setPreroll]=useState(ads);
  const href=series ? `/tv/${id}?season=${series.season}#episodes` : "/movie/"+id;
  const name=series ? `${title} · S${series.season} E${episode}` : title;
  useEffect(()=>{
    const element=dialog.current!;
    element.showModal();
    element.focus({preventScroll:true});
    const old=document.body.style.overflow;
    document.body.style.overflow="hidden";
    return ()=>{element.close();document.body.style.overflow=old;};
  },[]);

  return <dialog data-popup={preroll} className={styles.room} ref={dialog} aria-label={name+" player"}
    onCancel={event=>{event.preventDefault(); router.replace(href);}}>
    <div className={styles.top}>
      <a href={href} className={styles.logo}>MOVIE<span>FLIX</span></a>
      <h1>{name}</h1>
      <a href={href} className="ml-auto shrink-0 text-sm text-white/80 hover:underline">Back to details</a>
    </div>
    {preroll ? <div className="fixed inset-0 flex overflow-y-auto p-4">
      <div className="m-auto w-full max-w-md rounded-2xl bg-[#131316] p-4 text-center shadow-2xl">
        <p className="text-lg font-bold">Please wait 15 seconds</p>
        <WatchAd mode="start" onDone={()=>setPreroll(false)}/>
        <a href={href} className="inline-block py-2 text-sm text-white/65 underline">Cancel</a>
      </div>
    </div> : <WatchLayout preview={adPreview} aside={series && episode!==undefined &&
      <EpisodePanel id={id} seasons={series.seasons} season={series.season} episode={episode} episodes={series.episodes} server={current.provider}/>} player={
      <>
      <ExternalMovie key={current.url} source={{...current,title:name}} runtime={runtime} ads={ads} servers={
        <div role="group" aria-label="Try different servers" className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-extrabold tracking-widest text-white/55 uppercase">Try different servers</span>
          {entries.map((item,i) => <button key={item.provider} type="button" aria-pressed={index===i} onClick={()=>setIndex(i)}
            className="min-h-11 cursor-pointer rounded-full bg-white/10 px-4 text-sm font-semibold hover:bg-white/20 aria-pressed:bg-white aria-pressed:text-black">
            Server {i+1}</button>)}
        </div>
      }/>
    </>}>
      <div className="mt-4 space-y-6 px-4 sm:px-0">
        <article className="flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {info?.poster && <img src={info.poster} alt="" width={110} height={165} className="h-auto w-24 shrink-0 self-start rounded-lg sm:w-28"/>}
          <div className="min-w-0 space-y-2">
            <h2 className="text-2xl font-bold">{title} {series && <span className="text-base font-normal text-white/60">S{series.season} E{episode}</span>}</h2>
            <p className="text-sm text-white/75">{[info?.rating && "★ "+info.rating.toFixed(1), info?.year, info?.genres, runtime && runtime+" min"].filter(Boolean).join("  ·  ")}</p>
            {series && <p className="font-semibold">{series.episodes.find(e=>e.number===episode)?.name}</p>}
            <p className="text-sm text-white/75">{info?.overview}</p>
            <a href={href} className="inline-flex min-h-11 items-center rounded-lg border border-white/25 px-5 text-sm font-semibold hover:bg-white/10">Details</a>
          </div>
        </article>
        <Games />
      </div>
      {ADS_ENABLED && <div data-ad-slot="watch-below" className="my-6"><AdFrame format="banner"/></div>}
    </WatchLayout>}
    {!preroll && <GamesPromo/>}
  </dialog>;
}
