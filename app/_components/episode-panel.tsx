"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { episodeHref } from "@/_lib/movie-sources";
import { tmdbImage } from "@/_lib/site";

export type PanelEpisode = {number:number; name:string; runtime:number|null; stillPath?:string|null};

/** Season chips that scroll sideways over an episode list that scrolls in its own box. */
export function EpisodePanel({id,seasons,season,episode,episodes,server}:{
  id:number; seasons:number[]; season:number; episode:number; episodes:PanelEpisode[]; server:string;
}) {
  const [shown,setShown]=useState(season);
  const [list,setList]=useState<PanelEpisode[]|null>(episodes);
  const wanted=useRef(season);
  async function show(next:number) {
    wanted.current=next;
    setShown(next);
    if (next===season) return setList(episodes);
    setList(null);
    const data:PanelEpisode[] = await fetch(`/api/season/${id}/${next}`).then(r=>r.ok ? r.json() : []).catch(()=>[]);
    if (wanted.current===next) setList(data);
  }
  return <section aria-label="Episodes" className="flex min-h-0 flex-col rounded-2xl border border-white/10 bg-white/5 p-3">
    <h2 className="mb-2 font-bold">Episodes</h2>
    <div role="group" aria-label="Season" className="mb-2 flex shrink-0 gap-2 overflow-x-auto pb-2">
      {seasons.map(n=><button key={n} type="button" aria-pressed={n===shown} onClick={()=>show(n)}
        className="min-h-10 shrink-0 cursor-pointer rounded-full bg-white/10 px-4 text-sm font-semibold hover:bg-white/20 aria-pressed:bg-white aria-pressed:text-black">
        {n===0 ? "Specials" : "S"+n}</button>)}
    </div>
    <ol key={shown} className="max-h-[60vh] space-y-1 overflow-y-auto pr-1">
      {!list && <li className="p-3 text-sm text-white/65">Loading…</li>}
      {list?.length===0 && <li className="p-3 text-sm text-white/65">No episodes available.</li>}
      {list?.map(e=><li key={e.number}>
        <Link scroll={false} href={episodeHref(id,shown,e.number)+"&server="+encodeURIComponent(server)}
          aria-current={shown===season && e.number===episode ? "true" : undefined}
          className="flex items-center gap-3 rounded-lg border border-transparent p-2 hover:bg-white/10 aria-[current=true]:border-brand aria-[current=true]:bg-white/10">
          <span className="relative h-14 w-24 shrink-0 overflow-hidden rounded bg-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {e.stillPath && <img src={tmdbImage(e.stillPath,"w300")!} alt="" loading="lazy" className="h-full w-full object-cover"/>}
            <b className="absolute bottom-0 left-1 text-xs drop-shadow">{e.number}</b>
          </span>
          <span className="min-w-0 text-sm font-semibold">{e.name}
            {e.runtime ? <span className="block text-xs font-normal text-white/60">{e.runtime} min</span> : null}
          </span>
        </Link>
      </li>)}
    </ol>
  </section>;
}
