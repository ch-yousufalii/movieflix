import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscoverPage } from "@/_components/discover-page";

export const metadata: Metadata = {
  title: "Watch Free Movies Online · Hindi Dubbed & More",
  description: "Browse and watch free movies online in Hindi dubbed and other languages. Filter by genre, year and rating, with trailers and cast for every film.",
  alternates: { canonical: "/movies" },
};

export default function MoviesPage(props: PageProps<"/movies">) {
  return (
    <Suspense fallback={<p className="px-12 py-8 text-white/50">Loading…</p>}>
      {props.searchParams.then((sp) => <DiscoverPage base="/movies" kind="movie" sp={sp} title="Movies" />)}
    </Suspense>
  );
}
