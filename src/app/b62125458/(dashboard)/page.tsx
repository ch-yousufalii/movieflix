import { desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth/session";
import { formatBytes } from "@/lib/format";

const FREE_STORAGE_BYTES = 10 * 1e9; // R2 free tier: 10 GB-month
const STATUSES = schema.titleStatus.enumValues;
type Status = (typeof STATUSES)[number];

export default function LibraryPage(props: PageProps<"/b62125458">) {
  return (
    <main className="space-y-6">
      <h1 className="text-2xl font-semibold">Library</h1>
      <Suspense fallback={<p className="text-white/50">Loading library…</p>}>
        <Library searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

async function Library({ searchParams }: { searchParams: PageProps<"/b62125458">["searchParams"] }) {
  await requireAdmin();
  const sp = await searchParams;
  const status = STATUSES.includes(sp.status as Status) ? (sp.status as Status) : undefined;
  const db = getDb();
  const { titles, videoAssets } = schema;

  const [rows, [storage]] = await Promise.all([
    db
      .select({
        id: titles.id,
        tmdbId: titles.tmdbId,
        title: titles.title,
        status: titles.status,
        updatedAt: titles.updatedAt,
        sizeBytes: videoAssets.sizeBytes,
      })
      .from(titles)
      .leftJoin(videoAssets, sql`${videoAssets.titleId} = ${titles.id} and ${videoAssets.isActive}`)
      .where(status ? eq(titles.status, status) : undefined)
      .orderBy(desc(titles.updatedAt))
      .limit(500),
    db
      .select({ used: sql<string>`coalesce(sum(${videoAssets.sizeBytes}), 0)` })
      .from(videoAssets)
      .where(sql`${videoAssets.status} <> 'deleted'`),
  ]);

  const used = Number(storage.used);
  const pct = Math.min(100, (used / FREE_STORAGE_BYTES) * 100);

  return (
    <>
      <section aria-label="Storage" className="rounded-lg border border-white/10 p-4">
        <div className="flex justify-between text-sm">
          <span>R2 storage used</span>
          <span className="tabular-nums">
            {formatBytes(used)} of {formatBytes(FREE_STORAGE_BYTES)} free
          </span>
        </div>
        <div className="mt-2 h-2 rounded bg-white/10">
          <div
            className={`h-2 rounded ${pct > 90 ? "bg-red-400" : "bg-sky-400"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </section>

      <div className="flex flex-wrap gap-2 text-sm">
        <FilterLink label="All" active={!status} href="/b62125458" />
        {STATUSES.map((s) => (
          <FilterLink key={s} label={s} active={status === s} href={`/b62125458?status=${s}`} />
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="text-white/60">
          No titles yet.{" "}
          <Link href="/b62125458/titles/new" className="text-sky-400 underline">
            Add the first one
          </Link>
          .
        </p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-white/50">
            <tr>
              <th className="py-2 font-normal">Title</th>
              <th className="font-normal">Status</th>
              <th className="font-normal">File size</th>
              <th className="font-normal">TMDB id</th>
              <th className="font-normal">Updated</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-white/5">
                <td className="py-2">
                  <Link href={`/b62125458/titles/${r.id}`} className="hover:underline">
                    {r.title}
                  </Link>
                </td>
                <td>{r.status}</td>
                <td className="tabular-nums">{r.sizeBytes ? formatBytes(r.sizeBytes) : "-"}</td>
                <td className="tabular-nums">{r.tmdbId}</td>
                <td className="tabular-nums">{r.updatedAt.toISOString().slice(0, 16).replace("T", " ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function FilterLink({ label, href, active }: { label: string; href: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-3 py-1 ${active ? "border-sky-400 text-sky-300" : "border-white/15 text-white/60 hover:text-white"}`}
    >
      {label}
    </Link>
  );
}
