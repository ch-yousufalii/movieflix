import { Fragment } from "react";
import { AdSlot } from "@/_components/ad-slot";
import type { Metadata } from "next";
import { MediaRow } from "@/_components/media";
import { homeRows } from "@/_lib/catalogue";
import { watchLinks } from "@/_lib/films";

export const metadata: Metadata = {
  title: "New & Popular Movies and Shows · Watch Online Free",
  description: "The newest and most popular movies, TV shows and anime this week, with trailers. Watch selected titles in English online for free.",
  alternates: { canonical: "/new" },
};

const KEYS = ["trending", "top10movies", "top10tv", "now-playing", "upcoming"];

export default async function NewPage() {
  const rows = await homeRows();
  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-6 py-8 sm:px-12">
      <div className="flex flex-wrap items-center gap-6">
        <h1 className="mf-heading text-2xl sm:text-3xl">New &amp; <b>Popular</b></h1>
        <AdSlot id="new-top" className="flex-[1_1_320px]" />
      </div>
      {KEYS.map((k) => rows.find((r) => r.key === k)).filter((r) => !!r).map((r, i, visible) => (
        <Fragment key={r.key}>
          <MediaRow row={r} streamable={watchLinks} />
          {i === 1 && visible.length > 2 && <AdSlot id="new-between-rows" />}
        </Fragment>
      ))}
    </main>
  );
}
