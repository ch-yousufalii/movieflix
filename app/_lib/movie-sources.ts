export type Source = {provider:string; url:string; newTab?:boolean};
export type EpisodeKey = {season:number; episode:number};

export function playbackSources(id:number, tv?:EpisodeKey):Source[] {
  if (!Number.isSafeInteger(id) || id < 1) return [];
  if (tv && (!Number.isSafeInteger(tv.season) || tv.season < 0 ||
      !Number.isSafeInteger(tv.episode) || tv.episode < 1)) return [];
  const path = tv ? `tv/${id}/${tv.season}/${tv.episode}` : `movie/${id}`;
  const prime = tv ? `tv?tmdb=${id}&season=${tv.season}&episode=${tv.episode}` : `movie?tmdb=${id}`;
  return [
    {provider:"VidRock", url:"https://vidrock.to/"+path},
    {provider:"PrimeSrc", url:"https://primesrc.me/embed/"+prime},
    {provider:"111Movies", url:"https://111movies.net/"+path},
    {provider:"VidSrc", url:"https://vidsrc.sh/embed/"+path},
    {provider:"VidNest", url:"https://vidnest.fun/"+path, newTab:true},
  ];
}

export function episodeHref(id:number,season:number,episode?:number) {
  return `/tv/${id}?watch=1&season=${season}` + (episode ? "&episode="+episode : "");
}
