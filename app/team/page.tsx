import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { onTeamHost, signedInAs } from "@/_lib/admin-auth";
import { FILMS } from "@/_lib/films";
import { r2, uploads } from "@/_lib/r2";

export const metadata: Metadata = { title: "Team admin", robots: { index: false, follow: false } };

const gb = (bytes: number) => (bytes / 1e9).toFixed(2) + " GB";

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
  const store = r2();
  const videos = store ? await uploads(store) : [];
  const used = videos.reduce((sum, v) => sum + v.bytes, 0);
  return (
    <main className="mx-auto w-full max-w-4xl space-y-8 px-5 py-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">MovieFlix team</h1>
        <form action="/team/session" method="post" className="flex items-center gap-3 text-sm">{email}<button name="signout" className="rounded-md border border-white/30 px-3 py-1">Sign out</button></form>
      </header>
      <ul className="grid gap-4 sm:grid-cols-3">
        {[["YouTube titles", FILMS.length], ["Uploaded videos", videos.length], ["Video storage", `${gb(used)} of 10 GB free`]].map(([label, value]) =>
          <li key={label} className="rounded-lg border border-white/15 p-4"><span className="text-sm text-white/60">{label}</span><strong className="block text-xl">{value}</strong></li>)}
      </ul>
      <section>
        <h2 className="mb-3 text-lg font-bold">Uploaded videos</h2>
        <ul className="divide-y divide-white/10">
          {videos.map((v) => <li key={v.key} className="flex flex-wrap justify-between gap-2 py-2">
            <a className="hover:underline" href={`https://www.movieflix.xyz/${v.kind}/${v.id}`}>{v.title}</a>
            <span className="text-sm text-white/60">{gb(v.bytes)} · {new Date(v.uploaded).toISOString().slice(0, 10)}</span>
          </li>)}
        </ul>
      </section>
      <p className="text-sm text-white/60">
        Uploading still happens in the local admin on your computer. Visitors: <a className="underline" href="https://analytics.google.com">Google Analytics</a>.
        Ad earnings: <a className="underline" href="https://publishers.adsterra.com">Adsterra</a>.
      </p>
    </main>
  );
}

export default function TeamPage({ searchParams }: PageProps<"/team">) {
  return <Suspense><Admin searchParams={searchParams} /></Suspense>;
}
