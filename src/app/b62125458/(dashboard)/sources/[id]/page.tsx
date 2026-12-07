import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb, schema } from "@/db";
import { ConnectionActions } from "@/components/admin/sources/connection-actions";
import { PlexSignIn } from "@/components/admin/sources/plex-signin";
import { SourceItemRow, type SourceItemView } from "@/components/admin/sources/source-item-row";
import { requireAdmin } from "@/lib/auth/session";
import { playbackState } from "@/lib/sources/playback/state";
import { PROVIDERS } from "@/lib/sources/registry";

const PAGE = 50;

export default function ConnectionPage(props: PageProps<"/b62125458/sources/[id]">) {
  return (
    <main className="space-y-6">
      <Link href="/b62125458/sources" className="text-sm text-sky-400 underline">← Media sources</Link>
      <Suspense fallback={<p className="text-white/50">Loading…</p>}>
        <Connection params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

type Props = Pick<PageProps<"/b62125458/sources/[id]">, "params" | "searchParams">;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

async function Connection({ params, searchParams }: Props) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const sp = await searchParams;
  const db = getDb();
  const { sourceConnections: sc, sourceItems: si, syncRuns: sr, syncFailures: sf, catalogEntries: ce } = schema;
  const [conn] = await db.select().from(sc).where(eq(sc.id, id)).limit(1);
  if (!conn) notFound();
  const p = PROVIDERS[conn.provider];
  const canPlay = p.capabilities.playback && !!p.playback;

  const filter = {
    kind: str(sp.kind),
    match: str(sp.match),
    licence: str(sp.licence),
    playable: str(sp.playable),
    removed: str(sp.removed),
    q: str(sp.q)?.trim(),
    page: Math.max(1, Number(str(sp.page)) || 1),
  };
  const where: SQL[] = [eq(si.connectionId, id)];
  if (filter.kind && ["movie", "series", "season", "episode"].includes(filter.kind)) where.push(eq(si.kind, filter.kind as "movie"));
  if (filter.match && schema.sourceMatchStatus.enumValues.includes(filter.match as "matched")) where.push(eq(si.matchStatus, filter.match as "matched"));
  if (filter.licence && schema.licenceStatus.enumValues.includes(filter.licence as "unknown")) where.push(eq(si.licenceStatus, filter.licence as "unknown"));
  if (filter.playable === "1") where.push(eq(si.playbackEnabled, true));
  where.push(filter.removed === "1" ? isNotNull(si.removedAt) : isNull(si.removedAt));
  if (filter.q) where.push(ilike(si.title, `%${filter.q.replace(/[%_\\]/g, "\\$&")}%`));

  const [rows, [{ total }], runs] = await Promise.all([
    db
      .select({ item: si, entry: { kind: ce.kind, tmdbId: ce.tmdbId, title: ce.title } })
      .from(si)
      .leftJoin(ce, eq(ce.id, si.catalogEntryId))
      .where(and(...where))
      .orderBy(asc(si.title), asc(si.seasonNumber), asc(si.episodeNumber))
      .limit(PAGE)
      .offset((filter.page - 1) * PAGE),
    db.select({ total: sql<number>`count(*)::int` }).from(si).where(and(...where)),
    db.select().from(sr).where(eq(sr.connectionId, id)).orderBy(desc(sr.startedAt)).limit(15),
  ]);
  const failures = runs.length
    ? await db.select().from(sf).where(inArray(sf.syncRunId, runs.map((r) => r.id))).orderBy(desc(sf.createdAt)).limit(50)
    : [];

  const openCtx = { http: null as never, baseUrl: conn.baseUrl, credentials: null, settings: conn.settings, connectionId: conn.id };
  const items: SourceItemView[] = rows.map(({ item, entry }) => ({
    id: item.id,
    kind: item.kind,
    title: item.title,
    year: item.year,
    seasonNumber: item.seasonNumber,
    episodeNumber: item.episodeNumber,
    externalIds: item.externalIds,
    hasMedia: item.hasMedia,
    monitored: item.monitored,
    licenceStatus: item.licenceStatus,
    licenceEvidence: item.licenceEvidence,
    playbackEnabled: item.playbackEnabled,
    playTarget: item.playTarget,
    matchStatus: item.matchStatus,
    entry: entry?.title ? entry : null,
    removedAt: item.removedAt?.toISOString() ?? null,
    quality: item.mediaInfo?.quality ?? (item.mediaInfo?.height ? `${item.mediaInfo.height}p` : null),
    openUrl: p.openUrl?.(openCtx, item) ?? null,
    state: playbackState(item, conn, canPlay),
  }));

  const qs = (patch: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...filter, page: String(filter.page), ...patch })) if (v && !(k === "page" && v === "1")) u.set(k, v);
    const s = u.toString();
    return s ? `?${s}` : "?";
  };
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const detail = (conn.statusDetail ?? {}) as Record<string, unknown>;

  return (
    <>
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{conn.name}</h1>
        <p className="text-sm text-white/60">
          {p.label}
          {conn.baseUrl ? ` · ${conn.baseUrl}` : ""} · status <strong>{conn.status.replace("_", " ")}</strong>
          {conn.lastCheckedAt ? ` (checked ${conn.lastCheckedAt.toISOString().slice(0, 16).replace("T", " ")})` : ""}
        </p>
        {conn.lastError && <p className="text-sm text-red-300">Last error: {conn.lastError}</p>}
        <p className="text-xs text-white/50">
          {canPlay ? "Items can play for visitors once you verify their licence and switch playback on." : "Metadata and inventory only: items from this source never get a Watch button."}
        </p>
      </header>

      {conn.provider === "plex" && !conn.baseUrl && <PlexSignIn id={conn.id} />}

      <ConnectionActions id={conn.id} enabled={conn.enabled} fields={p.fields} canSync={conn.provider !== "plex" || !!conn.baseUrl} autoApprove={conn.provider === "internet_archive" ? !!conn.settings.autoApprove : undefined} />

      {Object.keys(detail).length > 0 && (
        <section className="space-y-1 text-sm">
          <h2 className="font-semibold">Server</h2>
          <ul className="text-white/70">
            {Object.entries(detail).map(([k, v]) => (
              <li key={k}>
                <span className="text-white/40">{k}:</span>{" "}
                {Array.isArray(v) ? v.map((x) => (typeof x === "object" && x ? `${(x as { name?: string }).name ?? ""} [${(x as { id?: string }).id ?? ""}]` : String(x))).join(", ") || "none" : String(v ?? "")}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-semibold">Sync log</h2>
        {runs.length === 0 ? <p className="text-sm text-white/60">Never synced.</p> : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-white/50"><tr><th className="py-1">Started</th><th>Trigger</th><th>Status</th><th>Seen</th><th>New</th><th>Updated</th><th>Removed</th><th>Matched</th><th>Failed</th><th>Took</th></tr></thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id} className="border-t border-white/10 tabular-nums">
                  <td className="py-1">{r.startedAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                  <td>{r.trigger}</td>
                  <td className={r.status === "failed" ? "text-red-300" : r.status === "completed" ? "text-emerald-300" : "text-amber-300"} title={r.error ?? undefined}>{r.status}</td>
                  <td>{r.counts.seen}</td><td>{r.counts.added}</td><td>{r.counts.updated}</td><td>{r.counts.removed}</td><td>{r.counts.matched}</td><td>{r.counts.failed}</td>
                  <td>{r.finishedAt ? `${Math.round((r.finishedAt.getTime() - r.startedAt.getTime()) / 1000)} s` : "…"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {failures.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">Failed imports</h2>
          <ul className="space-y-1 text-xs text-white/70">
            {failures.map((f) => (
              <li key={f.id}><span className="text-white/40">{f.createdAt.toISOString().slice(0, 16).replace("T", " ")} · {f.stage}{f.externalId ? ` · ${f.externalId}` : ""}</span> · {f.error}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-semibold">Items ({total})</h2>
        <form className="flex flex-wrap gap-2 text-sm">
          <input name="q" defaultValue={filter.q} placeholder="Search title" className="rounded-md border border-white/15 bg-black/30 px-3 py-1.5" />
          <select name="kind" defaultValue={filter.kind ?? ""} className="rounded-md border border-white/15 bg-black/30 px-2 py-1.5">
            <option value="">All kinds</option><option value="movie">Movies</option><option value="series">Series</option><option value="season">Seasons</option><option value="episode">Episodes</option>
          </select>
          <select name="match" defaultValue={filter.match ?? ""} className="rounded-md border border-white/15 bg-black/30 px-2 py-1.5">
            <option value="">Any match</option>{schema.sourceMatchStatus.enumValues.map((m) => <option key={m} value={m}>{m.replace("_", " ")}</option>)}
          </select>
          {canPlay && (
            <select name="licence" defaultValue={filter.licence ?? ""} className="rounded-md border border-white/15 bg-black/30 px-2 py-1.5">
              <option value="">Any licence</option>{schema.licenceStatus.enumValues.map((m) => <option key={m} value={m}>{m.replaceAll("_", " ")}</option>)}
            </select>
          )}
          {canPlay && <label className="flex items-center gap-1"><input type="checkbox" name="playable" value="1" defaultChecked={filter.playable === "1"} /> playable</label>}
          <label className="flex items-center gap-1"><input type="checkbox" name="removed" value="1" defaultChecked={filter.removed === "1"} /> removed</label>
          <button className="rounded-md border border-white/15 px-3 py-1.5 hover:bg-white/5">Filter</button>
        </form>
        <ul className="space-y-2">
          {items.map((it) => <SourceItemRow key={it.id} item={it} canPlay={canPlay} />)}
        </ul>
        {pages > 1 && (
          <nav className="flex gap-3 text-sm">
            {filter.page > 1 && <Link href={qs({ page: String(filter.page - 1) })} className="text-sky-400 underline">← Previous</Link>}
            <span className="text-white/50">Page {filter.page} of {pages}</span>
            {filter.page < pages && <Link href={qs({ page: String(filter.page + 1) })} className="text-sky-400 underline">Next →</Link>}
          </nav>
        )}
      </section>
    </>
  );
}
