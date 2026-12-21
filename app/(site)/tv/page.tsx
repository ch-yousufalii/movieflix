import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscoverPage } from "@/_components/discover-page";

export const metadata: Metadata = {
  title: "Watch TV Shows Online Free · Hindi & Other Dubs",
  description: "Watch TV shows and web series online free, in Hindi dubbed and other languages. Seasons, episodes, trailers and cast for every series.",
  alternates: { canonical: "/tv" },
};

export default function TvPage(props: PageProps<"/tv">) {
  return (
    <Suspense fallback={<p className="px-12 py-8 text-white/50">Loading…</p>}>
      {props.searchParams.then((sp) => <DiscoverPage base="/tv" kind="tv" sp={sp} title="TV Shows" />)}
    </Suspense>
  );
}
