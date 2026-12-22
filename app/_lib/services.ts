// Streaming services as TMDB numbers them (US catalogue; availability data comes from JustWatch).
export const SERVICES = [
  { slug: "netflix", name: "Netflix", id: 8 },
  { slug: "prime-video", name: "Prime Video", id: 9 },
  { slug: "disney-plus", name: "Disney+", id: 337 },
  { slug: "hulu", name: "Hulu", id: 15 },
  { slug: "max", name: "Max", id: 1899 },
  { slug: "apple-tv-plus", name: "Apple TV+", id: 350 },
  { slug: "paramount-plus", name: "Paramount+", id: 2303 },
  { slug: "peacock", name: "Peacock", id: 386 },
  { slug: "crunchyroll", name: "Crunchyroll", id: 283 },
  { slug: "tubi", name: "Tubi", id: 73 },
] as const;
