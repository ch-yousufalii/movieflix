import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscoverPage } from "@/_components/discover-page";

export const metadata: Metadata = {
  title: "Watch Anime Online Free · Hindi Dubbed Anime",
  description: "Watch anime series and films online free, including Hindi dubbed anime. Trailers, episodes, ratings and cast for every title.",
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
