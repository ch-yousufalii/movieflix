import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { onTeamHost, signedInAs } from "@/_lib/admin-auth";
import { FILMS } from "@/_lib/films";
import { Catalogue } from "../admin/catalogue";

export const metadata: Metadata = { title: "Team admin", robots: { index: false, follow: false } };

async function Admin({ searchParams }: { searchParams: PageProps<"/team">["searchParams"] }) {
  if (!(await onTeamHost())) notFound();
  const email = await signedInAs();
  if (!email) {
    const { error } = await searchParams;
    const field = "w-full rounded-md border border-white/20 bg-black px-3 py-2";
    return (
      <form action="/team/session" method="post" className="mx-auto mt-24 w-full max-w-sm space-y-4 px-5">
        <h1 className="text-2xl font-bold">MovieFlix team</h1>
        {error && <p role="alert" className="text-red-400">{error === "wait" ? "Too many attempts. Try again in 15 minutes." : "Wrong email or password."}</p>}
        <label className="block">Email<input name="email" type="email" required autoComplete="username" className={field} /></label>
        <label className="block">Password<input name="password" type="password" required autoComplete="current-password" className={field} /></label>
        <button className="w-full rounded-md bg-brand py-2 font-bold text-white">Sign in</button>
      </form>
    );
  }
  const titles = FILMS.map(({ tmdbId, title, year, kind, rating, runtime, genres, youtubeId, posterPath }) =>
    ({ tmdbId, title, year, kind, rating, runtime, genres, youtubeId, posterPath }));
  return <Catalogue films={titles} api="/team/api" account={email} />;
}

export default function TeamPage({ searchParams }: PageProps<"/team">) {
  return <Suspense><Admin searchParams={searchParams} /></Suspense>;
}
