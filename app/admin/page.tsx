import { notFound } from "next/navigation";
import { FILMS } from "@/_lib/films";
import { Catalogue } from "./catalogue";

export const metadata = { title: "Local admin", robots: { index: false, follow: false } };

export default function AdminPage() {
  if (process.env.LOCAL_ADMIN_ENABLED !== "true" || process.env.VERCEL) notFound();

  const titles = FILMS.map(({ tmdbId, title, year, kind, rating, runtime, genres, youtubeId, posterPath }) =>
    ({ tmdbId, title, year, kind, rating, runtime, genres, youtubeId, posterPath }));
  return <Catalogue films={titles} />;
}
