import { Suspense } from "react";
import { MovieWatch } from "./watch-room";

// Legacy records are still available to admins for management, never public playback.
export type Embed = {
  path:string; id:number; kind:"movie"|"tv"; title:string; provider:string; url:string;
  tracks?:string[]; trackUrls?:Record<string,string>; episodeId?:number; seasonNumber?:number; episodeNumber?:number;
};

export function EmbeddedTitle({id,title,runtime,adPreview}:{
  id:number; title:string; runtime:number|null; adPreview:boolean;
}) {
  return <>
    <a href={`/movie/${id}?watch=1`} target="_blank" rel="noopener"
      className="cursor-pointer rounded-md bg-brand px-5 py-2.5 font-bold text-white hover:bg-brand-dark">▶ Watch free</a>
    <Suspense fallback={null}>
      <MovieWatch key={id} id={id} title={title} runtime={runtime} adPreview={adPreview}/>
    </Suspense>
  </>;
}
