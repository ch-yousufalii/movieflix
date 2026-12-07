import type { MetadataRoute } from "next";
import { sitemapEntries } from "@/lib/queries";
import { SITE_URL } from "@/lib/site";
import { sourceSitemapEntries } from "@/lib/sources/public";

// Lists the home sections and every title we stream. Catalogue pages are found by crawling links.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [rows, sources] = await Promise.all([sitemapEntries(), sourceSitemapEntries()]);
  return [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1 },
    ...["/movies", "/tv", "/anime", "/classics", "/new"].map((p) => ({ url: SITE_URL + p, changeFrequency: "daily" as const, priority: 0.8 })),
    { url: `${SITE_URL}/about`, changeFrequency: "yearly", priority: 0.3 },
    ...rows.map((r) => ({ url: `${SITE_URL}/${r.mediaType}/${r.tmdbId}`, lastModified: r.updatedAt, changeFrequency: "weekly" as const, priority: 0.9 })),
    ...sources.map((r) => ({ url: SITE_URL + r.path, lastModified: r.updatedAt, changeFrequency: "weekly" as const, priority: 0.8 })),
  ];
}
