import { and, asc, eq, isNull } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";
import { getDb, schema } from "@/db";
import { SourceReviewRow } from "@/components/admin/sources/source-review-row";
import { requireAdmin } from "@/lib/auth/session";

export default function SourceReviewPage() {
  return (
    <main className="space-y-6">
      <Link href="/b62125458/sources" className="text-sm text-sky-400 underline">← Media sources</Link>
      <h1 className="text-2xl font-semibold">Matching review</h1>
      <p className="text-sm text-white/60">These items have no TMDB, IMDb or TVDB id, so they were only searched by title. Nothing here is merged until you confirm it.</p>
      <Suspense fallback={<p className="text-white/50">Loading…</p>}>
        <Queue />
      </Suspense>
    </main>
  );
}

async function Queue() {
  await requireAdmin();
  const { sourceItems: si, sourceConnections: sc } = schema;
  const rows = await getDb()
    .select({ item: si, connection: sc.name })
    .from(si)
    .innerJoin(sc, eq(sc.id, si.connectionId))
    .where(and(eq(si.matchStatus, "needs_review"), isNull(si.removedAt)))
    .orderBy(asc(si.title))
    .limit(200);
  if (!rows.length) return <p className="text-white/60">Nothing to review.</p>;
  return (
    <ul className="space-y-3">
      {rows.map(({ item, connection }) => (
        <SourceReviewRow key={item.id} item={{ id: item.id, kind: item.kind, title: item.title, year: item.year, connection, candidates: item.matchCandidates ?? [] }} />
      ))}
    </ul>
  );
}
