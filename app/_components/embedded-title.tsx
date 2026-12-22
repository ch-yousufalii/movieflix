"use client";

import { trialSources } from "@/_lib/player-trial";
import { WatchRoom, type Guide } from "./watch-room";
import { useEffect, useState } from "react";

export type Embed = {
  path:string; id:number; kind:"movie"|"tv"; title:string; provider:string; url:string;
  trial?:boolean; tracks?:string[]; trackUrls?:Record<string,string>; episodeId?:number; seasonNumber?:number; episodeNumber?:number;
};

export function EmbeddedTitle({id,kind,children,poster,localStreams,guide,adPreview}:{adPreview:boolean;guide:Guide;localStreams:boolean;poster?:string|null;id:number;kind:"movie"|"tv";children:React.ReactNode}) {
  const [entries,setEntries] = useState<Embed[]>([]);
  const [watch,setWatch]=useState(false);
  const href="/"+kind+"/"+id;

  useEffect(()=>{
    const controller = new AbortController();
    async function read(url:string):Promise<Embed[]> {
      try {
        const result=await fetch(url,{signal:controller.signal,cache:"no-cache"});
        return result.ok ? await result.json() : [];
      } catch {return [];}
    }
    const local=localStreams && ["127.0.0.1","localhost"].includes(location.hostname);
    void Promise.all([
      read("/stream-links.json"),
      read((local ? "http://127.0.0.1:3011/available/" : "/api/videos/")+kind+"/"+id),
    ]).then(([links,videos])=>{
      if (controller.signal.aborted) return;
      const titles=new Map<string,Embed>();
      for (const item of [...links,...videos]) {
        if (item.kind===kind && item.id===id) titles.set(item.path,item);
      }
      // Keep the upload or saved link as the first choice, with trial servers after it.
      for (const source of trialSources(kind,id,guide.title)) titles.set(source.path,source);
      setWatch(new URLSearchParams(location.search).get("watch")==="1");
      setEntries([...titles.values()].sort((a,b)=>(a.seasonNumber ?? 0)-(b.seasonNumber ?? 0) || (a.episodeNumber ?? 0)-(b.episodeNumber ?? 0)));
    });
    return ()=>controller.abort();
  },[kind,id,localStreams,guide.title]);

  if (watch) return <WatchRoom adPreview={adPreview} guide={guide} entries={entries} local={localStreams && ["127.0.0.1","localhost"].includes(location.hostname)} href={href} poster={poster}/>;
  if (!entries.length) return children;
  const selected=entries.find(item=>item.seasonNumber===guide.season) ?? entries[0];
  const season=selected.seasonNumber===undefined ? "" : "&season="+selected.seasonNumber;
  return <a href={href+"?watch=1"+season} target="_blank" rel="noopener"
    className="cursor-pointer rounded-md bg-brand px-5 py-2.5 font-bold text-white hover:bg-brand-dark">▶ Watch free</a>;
}
