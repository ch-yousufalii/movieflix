"use client";

import { useEffect, useRef, useState } from "react";
import { tmdbImage } from "@/lib/site";

export type TmdbHit = { id: number; title: string; originalTitle: string; year: string | null; overview: string; posterPath: string | null; linkedTitleId: number | null };

/** Search TMDB and pick a result. Used by Add title and the review queue. */
export function TmdbSearch({ initialQuery = "", initialYear = "", onPick, pickLabel = "Add", compact = false, autoSearch = false }: { initialQuery?: string; initialYear?: string; onPick: (hit: TmdbHit) => void | Promise<void>; pickLabel?: string; compact?: boolean; autoSearch?: boolean }) {
  const [q, setQ] = useState(initialQuery);
  const [year, setYear] = useState(initialYear);
  const [hits, setHits] = useState<TmdbHit[] | null>(null);
  const [busy, setBusy] = useState<number | "search" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function search(e?: React.FormEvent) {
    e?.preventDefault();
    if (!q.trim()) return;
    setBusy("search");
    setError(null);
    try {
      const p = new URLSearchParams({ q });
      if (year) p.set("year", year);
      const res = await fetch(`/api/admin/tmdb/search?${p}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Search failed");
      setHits(data.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setBusy(null);
    }
  }

  async function pick(h: TmdbHit) {
    setBusy(h.id);
    setError(null);
    try {
      await onPick(h);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  // Run the first search on mount when asked (e.g. YouTube import pre-fills the movie name).
  const searched = useRef(false);
  useEffect(() => {
    if (!autoSearch || searched.current || !initialQuery) return;
    searched.current = true;
    void search();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const field = "rounded-md border border-white/15 bg-white/5 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-sky-400";
  return (
    <div className="space-y-4">
      <form onSubmit={search} className="flex flex-wrap gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title" aria-label="Title" className={`${field} min-w-0 flex-1`} />
        <input value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="Year" aria-label="Year" className={`${field} w-24`} />
        <button disabled={busy === "search"} className="rounded-md bg-sky-500 px-4 py-2 text-sm font-medium text-black hover:bg-sky-400 disabled:opacity-60">
          {busy === "search" ? "Searching…" : "Search TMDB"}
        </button>
      </form>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {hits && hits.length === 0 && <p className="text-sm text-white/60">No TMDB results. Try the original title or drop the year.</p>}
      {hits && hits.length > 0 && (
        <ul className={`space-y-2 ${compact ? "max-h-80 overflow-y-auto" : ""}`}>
          {hits.map((h) => {
            const img = tmdbImage(h.posterPath, "w92");
            return (
              <li key={h.id} className="flex gap-3 rounded-lg border border-white/10 p-3">
                <div className="h-[69px] w-[46px] shrink-0 overflow-hidden rounded bg-white/5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {img && <img src={img} alt="" className="h-full w-full object-cover" />}
                </div>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">
                    {h.title} {h.year && <span className="text-white/50">({h.year})</span>}
                  </p>
                  {h.originalTitle !== h.title && <p className="text-xs text-white/50">{h.originalTitle}</p>}
                  {!compact && <p className="mt-1 line-clamp-2 text-white/60">{h.overview}</p>}
                  <p className="mt-1 text-xs text-white/40">TMDB {h.id}</p>
                </div>
                <div className="self-center">
                  {h.linkedTitleId && pickLabel === "Add" ? (
                    <a href={`/b62125458/titles/${h.linkedTitleId}`} className="text-sm text-sky-400 underline">Already added</a>
                  ) : (
                    <button onClick={() => pick(h)} disabled={busy !== null} className="rounded-md border border-sky-400/60 px-3 py-1.5 text-sm text-sky-300 hover:bg-sky-400/10 disabled:opacity-50">
                      {busy === h.id ? "…" : pickLabel}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
