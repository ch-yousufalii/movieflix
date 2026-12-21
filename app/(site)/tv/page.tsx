import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscoverPage } from "@/_components/discover-page";

export const metadata: Metadata = {
  title: "TV Series Online · Trailers, Episodes & Cast",
  description: "Discover TV shows with seasons, episodes, trailers and cast. Watch selected series online for free.",
  alternates: { canonical: "/tv" },
};

export default function TvPage(props: PageProps<"/tv">) {
  return (
    <Suspense fallback={<p className="px-12 py-8 text-white/50">Loading…</p>}>
      {props.searchParams.then((sp) => <DiscoverPage base="/tv" kind="tv" sp={sp} title="TV Shows" />)}
    </Suspense>
  );
}
