"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ADS_ENABLED } from "@/_lib/site";
import { movieSources } from "@/_lib/movie-sources";
import { AdFrame } from "./ad-frame";
import { WatchAd } from "./watch-ad";
import { ExternalMovie } from "./external-movie";
import { WatchLayout } from "./watch-layout";
import styles from "./watch-room.module.css";

type Props = {id:number; title:string; runtime:number|null; adPreview:boolean};

export function MovieWatch(props: Props) {
  const query = useSearchParams();
  return query.get("watch")==="1" ? <WatchRoom {...props}/> : null;
}

function WatchRoom({id,title,runtime,adPreview}:Props) {
  const router=useRouter();
  const dialog=useRef<HTMLDialogElement>(null);
  const entries=movieSources("movie",id,title);
  const [index,setIndex]=useState(0);
  const current=entries[index];
  const ads=ADS_ENABLED || adPreview;
  const [preroll,setPreroll]=useState(ads);
  const href="/movie/"+id;
  useEffect(()=>{
    const element=dialog.current!;
    element.showModal();
    element.focus({preventScroll:true});
    const old=document.body.style.overflow;
    document.body.style.overflow="hidden";
    return ()=>{element.close();document.body.style.overflow=old;};
  },[]);

  return <dialog className={styles.room} ref={dialog} aria-label={title+" player"}
    onCancel={event=>{event.preventDefault(); router.replace(href);}}>
    <div className={styles.top}>
      <a href={href} className={styles.logo}>MOVIE<span>FLIX</span></a>
      <h1>{title}</h1>
      <a href={href} className="ml-auto shrink-0 text-sm text-white/80 hover:underline">Back to details</a>
    </div>
    {preroll ? <div className="flex min-h-[65vh] items-center justify-center">
      <div className="w-full max-w-3xl"><WatchAd mode="start" onDone={()=>setPreroll(false)}/></div>
    </div> : <WatchLayout preview={adPreview} player={
      <ExternalMovie key={current.url} source={current} runtime={runtime} ads={ads}/>
    }>
      <div className="mt-4 px-4 sm:px-0">
        <div role="group" aria-label="Playback server" className="flex flex-wrap items-center gap-2">
          {entries.map((item,i) => <button key={item.provider} aria-pressed={index===i}
            className="min-h-11 cursor-pointer rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20 aria-pressed:bg-brand"
            onClick={()=>setIndex(i)}>{item.provider}</button>)}
          <a href={current.url} target="_blank" rel="noopener noreferrer"
            className="flex min-h-11 w-full items-center justify-center rounded-lg border border-white/25 px-3 text-sm font-semibold hover:bg-white/10 sm:ml-auto sm:w-auto">
            Open {current.provider} in a new tab ↗
          </a>
        </div>
        <p className="mt-3 text-sm text-white/75">If you see a sandbox warning, switch servers or open {current.provider} in a new tab. You don’t need to change your browser settings.</p>
        <p className="mt-1 text-sm text-white/75">If neither server works, try again in 2 minutes. Thanks for your patience.</p>
        <a href="/movies" className="mt-4 inline-block text-sm font-semibold hover:underline">Browse movies →</a>
      </div>
      {ADS_ENABLED && <div data-ad-slot="watch-below" className="my-6"><AdFrame format="banner"/></div>}
    </WatchLayout>}
  </dialog>;
}
