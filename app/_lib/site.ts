export const SITE_NAME = "MovieFlix";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://movieflix.xyz").replace(/\/$/, "");
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "contact@movieflix.xyz";
/** Ad slots render nothing until this is "true" (needs TMDB commercial licence + paid host first). */
export const ADS_ENABLED = process.env.NEXT_PUBLIC_ADS_ENABLED === "true";

/** Search copy. "Free online" wording is only used for titles that can actually be watched here. */
export const SEO = {
  tagline: "Watch Movies, TV Series & Anime Online",
  description:
    "Discover movies, TV series and anime on MovieFlix: watch selected free movies online, and see trailers, cast, ratings and reviews for the latest releases.",
  keywords: ["watch movies online", "watch TV series online", "watch anime online", "watch free movies online", "stream free movies", "free movies online", "watch movies online free", "free classic movies", "public domain movies", "free animated movies", "watch free movies HD", "Hindi dubbed movies", "free TV shows online", "MovieFlix"],
};

export const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";
export type PosterSize = "w92" | "w154" | "w185" | "w342" | "w500" | "w780" | "original";
export type BackdropSize = "w300" | "w780" | "w1280" | "original";

export function tmdbImage(path: string | null | undefined, size: PosterSize | BackdropSize) {
  return path ? `${TMDB_IMAGE_BASE}/${size}${path}` : null;
}

// Google tags (public site only; never the admin). The ids are public. Set an env var to "off" to disable one.
const tagId = (v: string | undefined, fallback: string) => (v === "off" ? null : v || fallback);
export const GTM_ID = tagId(process.env.NEXT_PUBLIC_GTM_ID, "GTM-5D9964V2");
export const GA_MEASUREMENT_ID = tagId(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID, "G-X6V4W01NPT");
export const GOOGLE_ADS_ID = tagId(process.env.NEXT_PUBLIC_GOOGLE_ADS_ID, "AW-16441964831");
