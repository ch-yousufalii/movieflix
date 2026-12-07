import { desc, inArray } from "drizzle-orm";
import { Suspense } from "react";
import { getDb, schema } from "@/db";
import { ReviewRow, type ReviewItem } from "@/components/admin/review-row";
import { requireAdmin } from "@/lib/auth/session";

export default function MatchingPage() {
  return (
    <main className="space-y-6">
      <h1 className="text-2xl font-semibold">Review queue</h1>
      <Suspense fallback={<p className="text-white/50">Loading…</p>}>
        <Queue />
      </Suspense>
    </main>
  );
}

async function Queue() {
  await requireAdmin();
  const m = schema.matchCandidates;
  const rows = await getDb().select().from(m).where(inArray(m.status, ["needs_review", "auto"])).orderBy(desc(m.status), desc(m.createdAt)).limit(200);
  if (!rows.length) return <p className="text-white/60">Nothing to review.</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <ReviewRow key={r.id} item={{ ...r, candidates: (r.candidates as ReviewItem["candidates"]) ?? [] }} />
      ))}
    </ul>
  );
}
