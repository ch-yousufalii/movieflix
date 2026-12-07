import type { Metadata } from "next";
import { MediaRow } from "@/components/media";
import { homeRows, streamable } from "@/lib/catalogue";

export const metadata: Metadata = {
  title: "New & Popular Movies and Shows · Watch Online Free",
  description: "The newest and most popular movies, TV shows and anime this week, with trailers. Watch online free in Hindi and other dubs.",
  alternates: { canonical: "/new" },
};

const KEYS = ["trending", "top10movies", "top10tv", "now-playing", "upcoming"];

export default async function NewPage() {
  const [rows, playable] = await Promise.all([homeRows(), streamable()]);
  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-6 py-8 sm:px-12">
      <h1 className="mf-heading text-2xl sm:text-3xl">New &amp; <b>Popular</b></h1>
      {KEYS.map((k) => rows.find((r) => r.key === k)).filter((r) => !!r).map((r) => <MediaRow key={r.key} row={r} streamable={playable} />)}
    </main>
  );
}
