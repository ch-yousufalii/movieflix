import { Suspense } from "react";
import { episodeHref } from "@/_lib/movie-sources";
import { TitleWatch, type SeriesGuide } from "./watch-room";

// Legacy records are still available to admins for management, never public playback.
export type Embed = {
  path:string; id:number; kind:"movie"|"tv"; title:string; provider:string; url:string;
  tracks?:string[]; trackUrls?:Record<string,string>; episodeId?:number; seasonNumber?:number; episodeNumber?:number;
};

export function EmbeddedTitle({id,title,runtime,adPreview,series}:{
  id:number; title:string; runtime:number|null; adPreview:boolean; series?:SeriesGuide;
}) {
  return <>
    <a href={series ? episodeHref(id,series.season,series.episodes[0]?.number) : `/movie/${id}?watch=1`} target="_blank" rel="noopener"
      className="cursor-pointer rounded-md bg-brand px-5 py-2.5 font-bold text-white hover:bg-brand-dark">▶ Watch free</a>
    <Suspense fallback={null}>
      <TitleWatch series={series} key={id} id={id} title={title} runtime={runtime} adPreview={adPreview}/>
    </Suspense>
  </>;
}
