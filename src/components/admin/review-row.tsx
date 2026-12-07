"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { TmdbSearch } from "./tmdb-search";

type Cand = { id: number; title: string; originalTitle: string; year: string | null; score: number };
export type ReviewItem = { id: number; sourceName: string; cleanedTitle: string; cleanedYear: number | null; status: string; score: number | null; tmdbId: number | null; candidates: Cand[] };

export function ReviewRow({ item }: { item: ReviewItem }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ status: string; titleId: number | null } | null>(null);
  const [searching, setSearching] = useState(false);

  async function resolve(action: "confirm" | "reject", tmdbId?: number) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/matching/${item.id}/confirm`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, tmdbId }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      setDone(data);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <li className="rounded-lg border border-white/10 p-4 text-sm text-white/60">
        {item.sourceName}: {done.status}
        {done.titleId && <> · <Link href={`/b62125458/titles/${done.titleId}`} className="text-sky-400 underline">open title</Link></>}
      </li>
    );
  }
  return (
    <li className="space-y-3 rounded-lg border border-white/10 p-4 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-medium break-all">{item.sourceName}</p>
        <p className="text-xs text-white/50">
          {item.status === "auto" ? "auto-matched, spot check" : "needs review"} · cleaned as “{item.cleanedTitle}”{item.cleanedYear ? ` (${item.cleanedYear})` : ""}
        </p>
      </div>
      {item.candidates.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {item.candidates.map((c) => (
            <li key={c.id}>
              <button onClick={() => resolve("confirm", c.id)} disabled={busy} className={`rounded-md border px-3 py-1.5 text-left hover:bg-sky-400/10 ${c.id === item.tmdbId ? "border-sky-400/70" : "border-white/15"}`}>
                {c.title} ({c.year ?? "?"}) <span className="text-xs text-white/50">score {c.score.toFixed(2)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-3">
        <button onClick={() => setSearching((s) => !s)} className="text-sky-400 underline">{searching ? "Hide search" : "Search TMDB"}</button>
        <button onClick={() => resolve("reject")} disabled={busy} className="text-red-300 underline">Reject</button>
      </div>
      {searching && <TmdbSearch compact initialQuery={item.cleanedTitle} initialYear={item.cleanedYear ? String(item.cleanedYear) : ""} pickLabel="Confirm" onPick={(h) => resolve("confirm", h.id)} />}
      {error && <p role="alert" className="text-red-400">{error}</p>}
    </li>
  );
}
