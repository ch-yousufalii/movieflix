import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscoverPage } from "@/_components/discover-page";

export const metadata: Metadata = {
  title: "Watch Anime in English Online",
  description: "Discover anime series and films, with trailers, episodes, ratings and cast. Watch selected titles online for free.",
  alternates: { canonical: "/anime" },
};

export default function AnimePage(props: PageProps<"/anime">) {
  return (
    <Suspense fallback={<p className="px-12 py-8 text-white/50">Loading…</p>}>
      {props.searchParams.then((sp) => (
        <DiscoverPage base="/anime" kind={sp.type === "movie" ? "movie" : "tv"} sp={sp} anime title={sp.type === "movie" ? "Anime films" : "Anime series"} />
      ))}
    </Suspense>
  );
}
