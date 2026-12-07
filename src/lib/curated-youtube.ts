// Full films posted on YouTube by their own rights holders, verified by hand: channel, title and TMDB id.
// Add only official channels (studios, distributors, the film's makers). A channel that merely re-uploads
// someone else's film doesn't qualify, however popular it is.

export type CuratedFilm = { videoId: string; tmdbId: number; title: string; channels: string[]; rights: string };

const BLENDER = ["Blender", "Blender Studio"];
const CC_BY = "Blender Foundation open movie, Creative Commons Attribution, posted on the Blender Foundation's official channel";

export const CURATED_FILMS: CuratedFilm[] = [
  { videoId: "aqz-KE-bpKQ", tmdbId: 10378, title: "Big Buck Bunny", channels: BLENDER, rights: CC_BY },
  { videoId: "eRsGyueVLvQ", tmdbId: 45745, title: "Sintel", channels: BLENDER, rights: CC_BY },
  { videoId: "R6MlUcmOul8", tmdbId: 133701, title: "Tears of Steel", channels: BLENDER, rights: CC_BY },
  { videoId: "TLkA0RELQ1g", tmdbId: 9761, title: "Elephants Dream", channels: BLENDER, rights: CC_BY },
  { videoId: "Y-rmzh0PI3c", tmdbId: 358332, title: "Cosmos Laundromat", channels: BLENDER, rights: CC_BY },
  { videoId: "WhWc3b3KhnY", tmdbId: 593048, title: "Spring", channels: BLENDER, rights: CC_BY },
  { videoId: "mN0zPOpADL4", tmdbId: 457784, title: "Agent 327: Operation Barbershop", channels: BLENDER, rights: CC_BY },
  { videoId: "_cMxraX_5RE", tmdbId: 891761, title: "Sprite Fright", channels: BLENDER, rights: CC_BY },
  { videoId: "UXqq0ZvbOnk", tmdbId: 1062079, title: "Charge", channels: BLENDER, rights: CC_BY },
  { videoId: "u9lj-c29dxI", tmdbId: 1177628, title: "Wing It!", channels: BLENDER, rights: CC_BY },
  { videoId: "Z4C82eyhwgU", tmdbId: 253774, title: "Caminandes: Gran Dillama", channels: BLENDER, rights: CC_BY },
];
