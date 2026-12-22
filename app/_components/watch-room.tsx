"use client";

import { useEffect, useRef, useState } from "react";
import { tmdbImage } from "@/_lib/site";
import { WatchLayout } from "./watch-layout";
import { MoviePlayer } from "./movie-player";
import type { Embed } from "./embedded-title";
import styles from "./watch-room.module.css";

type Season={number:number;episodeCount:number};
type Episode={number:number;name:string;stillPath:string|null;runtime:number|null;overview?:string};
export type Guide={title:string;seasons:Season[];season:number|null;episodes:Episode[]};
const numberLabel=(n:number)=>String(n).padStart(2,"0");
const seasonLabel=(n:number)=>n===0?"Specials":"Season "+n;

export function WatchRoom({guide,entries,poster,local,href,adPreview}:{adPreview:boolean;
  guide:Guide;entries:Embed[];poster?:string|null;local:boolean;href:string;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const first=entries.find(item=>item.seasonNumber===guide.season) ?? entries[0];
  const [current,setCurrent]=useState(first);
  const [season,setSeason]=useState(first?.seasonNumber ?? guide.season ?? 1);
  const [details,setDetails]=useState<Record<number,Episode[]>>(()=>guide.season===null ? {} : {[guide.season]:guide.episodes});
  const series=href.startsWith("/tv/");
  const seasons=new Map(guide.seasons.map(s=>[s.number,s.episodeCount]));
  for(const item of entries){
    const n=item.seasonNumber;
    if(n!=null && !seasons.has(n)) seasons.set(n,0);
  }
  const selected=details[season] ?? [];
  const available=entries.filter(item=>item.seasonNumber===season);
  const rows=new Map(selected.map(e=>[e.number,e]));
  if (!selected.length) {
    for(let i=1;i<=(seasons.get(season)??0);i++)
      rows.set(i,{number:i,name:"",stillPath:null,runtime:null});
  }
  for(const item of available) {
    const n=item.episodeNumber;
    if(n!=null && !rows.has(n)) rows.set(n,{number:n,name:"",stillPath:null,runtime:null});
  }
  const ordered=[...rows.values()].sort((a,b)=>a.number-b.number);
  const guideRef=useRef<HTMLElement>(null);
  const still=details[current?.seasonNumber ?? -1]?.find(e=>e.number===current?.episodeNumber)?.stillPath;
  useEffect(()=>{
    const element=dialog.current!;
    element.showModal();
    element.focus({preventScroll:true});
    const old=document.body.style.overflow;
    document.body.style.overflow="hidden";
    return ()=>{element.close();document.body.style.overflow=old;};
  },[]);
  useEffect(()=>{
    if(!local || !series || details[season]?.length) return;
    const controller=new AbortController();
    fetch("http://127.0.0.1:3011"+href+"/seasons/"+season,{signal:controller.signal})
      .then(async response=>{
        if (!response.ok) return;
        const data:{episodes:(Episode & {still:string|null})[]}=await response.json();
        if(data.episodes.length) setDetails(old=>({...old,[season]:data.episodes.map(e=>({...e,stillPath:e.still}))}));
      }).catch(()=>{ /* Season counts still provide the numbered list. */ });
    return ()=>controller.abort();
  },[details,href,local,season,series]);

  return <dialog className={styles.room} ref={dialog} aria-label={guide.title+" player"} onCancel={event=>event.preventDefault()}>
    <div className={styles.top}>
      <a href={href} className={styles.logo}>MOVIE<span>FLIX</span></a>
      <h1>{guide.title}</h1>
      {series && <button aria-label="Episodes" onClick={()=>guideRef.current?.scrollIntoView({block:"start"})}>
        <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5"/></svg>
        <span>Episodes</span>
      </button>}
    </div>
    <WatchLayout preview={adPreview} player={current?.trial ?
      <iframe key={current.url} title={current.title+" on "+current.provider} src={current.url}
        className="aspect-video max-h-[70vh] w-full rounded-lg border-0 bg-black"
        sandbox="allow-scripts allow-same-origin" referrerPolicy="origin"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen /> :
      current ? <MoviePlayer watch adPreview={adPreview} embedded={!current.tracks} tracks={current.tracks} trackUrls={current.trackUrls} src={current.url} title={current.title} poster={tmdbImage(still,"w1280") ?? poster}/> :
        <p>This video is unavailable. <a href={href}>Return to title</a></p>}>
      {!series && entries.some(item => item.trial) && <div className="mt-4 px-4 sm:px-0">
        <div role="group" aria-label="Playback server" className="flex flex-wrap items-center gap-2">
          {entries.map(item => <button key={item.path} aria-pressed={item.path===current?.path}
            className="cursor-pointer rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20 aria-pressed:bg-brand"
            onClick={()=>setCurrent(item)}>{item.provider}</button>)}
          <a href="/player-test" className="ml-auto text-sm font-semibold hover:underline">All test movies →</a>
        </div>
        <p className="mt-3 text-sm text-white/65">If a movie is unavailable, try the other server. Switching restarts playback.</p>
      </div>}
      {series && <section ref={guideRef} className={styles.guide} aria-label="Episode list">
        <div className={styles.picker}>
          <div><h2>Episodes</h2><span>{available.length} of {ordered.length} available</span></div>
          <select className="mf-select" aria-label="Season" value={season} onChange={e=>setSeason(Number(e.target.value))}>
            {[...seasons.keys()].sort((a,b)=>Number(a===0)-Number(b===0)||a-b).map(n=>
              <option key={n} value={n}>{seasonLabel(n)}</option>)}
          </select>
        </div>
        <ol key={season} aria-label={seasonLabel(season)+" episodes"}>
          {ordered.map(e=>{
            const video=available.find(item=>item.episodeNumber===e.number);
            const playing=!!video && video.path===current?.path;
            const image=tmdbImage(e.stillPath,"w300");
            const name=e.name || video?.title.split(" · ").slice(2).join(" · ") || "Episode "+e.number;
            return <li key={e.number}>
              <button disabled={!video} aria-current={playing ? "true" : undefined} onClick={()=>{
                if (video) setCurrent(video);
                dialog.current?.scrollTo({top:0});
              }}>
                <span className={styles.number}>{numberLabel(e.number)}</span>
                <span className={styles.still} style={image?{backgroundImage:'url("'+image+'")'}:undefined}>
                  {video && <span aria-hidden="true">▶</span>}
                </span>
                <span className={styles.info}>
                  <strong>{name}</strong>
                  {e.runtime && <span className={styles.runtime}>{e.runtime} min</span>}
                  {(playing || !video) && <span className={styles.state}>{playing?"Now playing":"Coming soon"}</span>}
                </span>
                {e.overview && <span className={styles.description}>{e.overview}</span>}
              </button>
            </li>;
          })}
        </ol>
      </section>}
    </WatchLayout>
  </dialog>;
}
