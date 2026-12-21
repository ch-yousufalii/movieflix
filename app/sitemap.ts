import type { MetadataRoute } from "next";
import { FILMS } from "@/_lib/films";
import { SITE_URL } from "@/_lib/site";

// Lists the home sections and every film we stream. Catalogue pages are found by crawling links.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1 },
    ...["/movies", "/tv", "/anime", "/new"].map((p) => ({ url: SITE_URL + p, changeFrequency: "daily" as const, priority: 0.8 })),
    { url: `${SITE_URL}/about`, changeFrequency: "yearly", priority: 0.3 },
    ...FILMS.map((f) => ({ url: `${SITE_URL}/${f.kind}/${f.tmdbId}`, changeFrequency: "weekly" as const, priority: 0.9 })),
  ];
}
