"use client";

import { useState } from "react";

type Result = { title: string; status: string; reason?: string };

export function CuratedImport({ count }: { count: number }) {
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function run() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/youtube/curated", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      setResults(data.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3 rounded-lg border border-white/10 p-4 text-sm">
      <h2 className="font-semibold">Verified official films ({count})</h2>
      <p className="text-white/60">Full films their rights holders post on YouTube (today: the Blender Foundation&apos;s open movies). Each video&apos;s channel is checked again before it goes live.</p>
      <button onClick={run} disabled={busy} className="rounded-md bg-sky-600 px-3 py-1.5 font-medium hover:bg-sky-500 disabled:opacity-50">{busy ? "Importing…" : "Import all"}</button>
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {results && (
        <ul className="space-y-0.5 text-xs">
          {results.map((r) => (
            <li key={r.title} className={r.status === "skipped" ? "text-amber-300" : "text-white/70"}>{r.title}: {r.status}{r.reason ? ` (${r.reason})` : ""}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
