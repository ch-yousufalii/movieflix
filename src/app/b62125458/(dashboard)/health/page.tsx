import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth/session";
import { healthReport } from "@/lib/health";
import { formatBytes } from "@/lib/format";

export default function HealthPage() {
  return (
    <main className="space-y-6">
      <h1 className="text-2xl font-semibold">Library health</h1>
      <Suspense fallback={<p className="text-white/50">Checking storage and database…</p>}>
        <Report />
      </Suspense>
    </main>
  );
}

function Section({ title, count, children, good }: { title: string; count: number; children: React.ReactNode; good: string }) {
  return (
    <section className="rounded-xl border border-white/10 p-5">
      <h2 className={`font-semibold ${count ? "text-amber-200" : "text-emerald-300"}`}>{title} · {count}</h2>
      <div className="mt-2 text-sm">{count ? children : <p className="text-white/50">{good}</p>}</div>
    </section>
  );
}

const link = (id: number, title: string) => <Link href={`/b62125458/titles/${id}`} className="text-sky-400 underline">{title}</Link>;

async function Report() {
  await requireAdmin();
  const r = await healthReport();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {r.storageError && <p role="alert" className="rounded-md bg-red-500/15 p-3 text-sm text-red-200 lg:col-span-2">Could not list storage: {r.storageError}</p>}
      <Section title="Missing or changed video objects" count={r.missingObjects.length} good="Every active video is in storage at the right size.">
        <ul className="space-y-1">{r.missingObjects.map((m) => <li key={m.key}>{link(m.titleId, m.title)}: {m.reason}</li>)}</ul>
      </Section>
      <Section title="Titles in error" count={r.errorTitles.length} good="No titles are in error.">
        <ul className="space-y-1">{r.errorTitles.map((m) => <li key={m.titleId}>{link(m.titleId, m.title)}: {m.reason}</li>)}</ul>
      </Section>
      <Section title="Titles without a video" count={r.titlesWithoutVideo.length} good="Every title has an active video.">
        <ul className="space-y-1">{r.titlesWithoutVideo.map((m) => <li key={m.titleId}>{link(m.titleId, m.title)} <span className="text-white/50">({m.status})</span></li>)}</ul>
      </Section>
      <Section title="Stray objects in storage" count={r.strayObjects.length} good="No objects without a database record.">
        <ul className="space-y-1 font-mono text-xs">{r.strayObjects.map((o) => <li key={o.key}>{o.key} · {formatBytes(o.size)}</li>)}</ul>
      </Section>
      <Section title="TMDB data older than 30 days" count={r.staleTmdb.length} good="All TMDB data is fresh.">
        <ul className="space-y-1">{r.staleTmdb.map((m) => <li key={m.titleId}>{link(m.titleId, m.title)}: {m.fetchedAt?.slice(0, 10) ?? "never"}</li>)}</ul>
      </Section>
      <Section title="Failed or stuck uploads" count={r.failedUploads.length} good="No failed uploads.">
        <ul className="space-y-1">{r.failedUploads.map((m) => <li key={m.assetId}>{link(m.titleId, m.title)}: {m.status} since {m.updatedAt.slice(0, 16).replace("T", " ")}</li>)}</ul>
      </Section>
    </div>
  );
}
