import { desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";
import { getDb, schema } from "@/db";
import { AddSourceForm, type ProviderOption } from "@/components/admin/sources/add-source-form";
import { requireAdmin } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { listConnections } from "@/lib/sources/connections";
import { PROVIDERS } from "@/lib/sources/registry";

export default function SourcesPage() {
  return (
    <main className="space-y-6">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold">Media sources</h1>
        <Link href="/b62125458/sources/review" className="text-sm text-sky-400 underline">Matching review queue</Link>
      </div>
      <Suspense fallback={<p className="text-white/50">Loading…</p>}>
        <Overview />
      </Suspense>
    </main>
  );
}

const STATUS_STYLE: Record<string, string> = {
  ok: "text-emerald-300",
  pending: "text-amber-300",
  error: "text-red-300",
  auth_expired: "text-red-300",
  disabled: "text-white/40",
};

async function Overview() {
  await requireAdmin();
  const db = getDb();
  const { sourceItems: si, catalogEntries: ce, syncRuns: sr, syncFailures: sf, sourceConnections: sc } = schema;

  const [conns, perConn, [entries], [items], runs, [failures]] = await Promise.all([
    listConnections(),
    db
      .select({
        connectionId: si.connectionId,
        alive: sql<number>`count(*) filter (where ${si.removedAt} is null)::int`,
        removed: sql<number>`count(*) filter (where ${si.removedAt} is not null)::int`,
        playable: sql<number>`count(*) filter (where ${si.playbackEnabled})::int`,
      })
      .from(si)
      .groupBy(si.connectionId),
    db.select({ movies: sql<number>`count(*) filter (where ${ce.kind} = 'movie')::int`, tv: sql<number>`count(*) filter (where ${ce.kind} = 'tv')::int`, pending: sql<number>`count(*) filter (where ${ce.tmdbFetchedAt} is null)::int` }).from(ce),
    db
      .select({
        total: sql<number>`count(*) filter (where ${si.removedAt} is null)::int`,
        matched: sql<number>`count(*) filter (where ${si.matchStatus} in ('matched','confirmed','inherited') and ${si.removedAt} is null)::int`,
        review: sql<number>`count(*) filter (where ${si.matchStatus} = 'needs_review' and ${si.removedAt} is null)::int`,
        unmatched: sql<number>`count(*) filter (where ${si.matchStatus} = 'unmatched' and ${si.kind} in ('movie','series') and ${si.removedAt} is null)::int`,
        withMedia: sql<number>`count(*) filter (where ${si.hasMedia} and ${si.removedAt} is null)::int`,
        playable: sql<number>`count(*) filter (where ${si.playbackEnabled} and ${si.removedAt} is null)::int`,
      })
      .from(si),
    db.select({ run: sr, name: sc.name }).from(sr).innerJoin(sc, eq(sc.id, sr.connectionId)).orderBy(desc(sr.startedAt)).limit(10),
    db.select({ n: sql<number>`count(*)::int` }).from(sf).where(sql`${sf.createdAt} > now() - interval '7 days'`),
  ]);
  const counts = new Map(perConn.map((c) => [c.connectionId, c]));
  const providers: ProviderOption[] = Object.values(PROVIDERS).map((p) => ({ id: p.id, label: p.label, needsBaseUrl: p.needsBaseUrl, playback: p.capabilities.playback, fields: p.fields }));
  const keyMissing = !env().SOURCES_ENCRYPTION_KEY;

  return (
    <>
      {keyMissing && <p role="alert" className="rounded-lg border border-red-500/40 p-3 text-sm text-red-300">SOURCES_ENCRYPTION_KEY isn&apos;t set. Add it (openssl rand -hex 32) before connecting sources.</p>}
      <section aria-label="Catalogue statistics" className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {[
          ["Catalogue movies", entries.movies],
          ["Catalogue series", entries.tv],
          ["Awaiting TMDB data", entries.pending],
          ["Source items", items.total],
          ["Matched", items.matched],
          ["Needs review", items.review],
          ["With media file", items.withMedia],
          ["Playable", items.playable],
        ].map(([label, n]) => (
          <div key={label} className="rounded-lg border border-white/10 p-3">
            <p className="text-xl font-semibold tabular-nums">{n}</p>
            <p className="text-xs text-white/50">{label}</p>
          </div>
        ))}
      </section>
      <p className="text-xs text-white/50">
        {items.unmatched} movies/series aren&apos;t matched yet (each sync works through more; title-only items go to the review queue). {failures.n} import failures in the last 7 days (see each source).
      </p>

      <section className="space-y-2">
        <h2 className="font-semibold">Connections</h2>
        {conns.length === 0 ? (
          <p className="text-sm text-white/60">No sources yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-white/50">
              <tr><th className="py-2">Name</th><th>Type</th><th>Status</th><th>Items</th><th>Playable</th><th>Last sync</th></tr>
            </thead>
            <tbody>
              {conns.map((c) => {
                const n = counts.get(c.id);
                return (
                  <tr key={c.id} className="border-t border-white/10">
                    <td className="py-2"><Link href={`/b62125458/sources/${c.id}`} className="text-sky-400 underline">{c.name}</Link></td>
                    <td>{c.label}</td>
                    <td className={STATUS_STYLE[c.status]}>{c.status.replace("_", " ")}{!c.enabled && c.status !== "disabled" ? " (disabled)" : ""}</td>
                    <td className="tabular-nums">{n?.alive ?? 0}{n?.removed ? <span className="text-white/40"> (+{n.removed} removed)</span> : null}</td>
                    <td className="tabular-nums">{c.capabilities.playback ? n?.playable ?? 0 : "n/a"}</td>
                    <td className="text-white/60">{c.lastSyncedAt ? c.lastSyncedAt.toISOString().slice(0, 16).replace("T", " ") : "never"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <AddSourceForm providers={providers} />

      <section className="space-y-2">
        <h2 className="font-semibold">Recent syncs</h2>
        {runs.length === 0 ? <p className="text-sm text-white/60">None yet.</p> : (
          <ul className="space-y-1 text-sm">
            {runs.map(({ run, name }) => (
              <li key={run.id} className="text-white/70">
                <span className="text-white/40">{run.startedAt.toISOString().slice(0, 16).replace("T", " ")}</span> · {name} · <span className={run.status === "failed" ? "text-red-300" : run.status === "completed" ? "text-emerald-300" : "text-amber-300"}>{run.status}</span> · {run.counts.seen} seen, {run.counts.added} new, {run.counts.removed} removed, {run.counts.failed} failed
                {run.error ? <span className="text-red-300"> · {run.error}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
