"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btn, call, errText, input } from "./api";

export type ReviewView = {
  id: number;
  kind: string;
  title: string;
  year: number | null;
  connection: string;
  candidates: { tmdbId: number; title: string; year: number | null; score?: number }[];
};

/** A title-only suggestion never merges on its own: the admin confirms the right TMDB title, or rejects. */
export function SourceReviewRow({ item }: { item: ReviewView }) {
  const router = useRouter();
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const tmdbKind = item.kind === "series" ? "tv" : "movie";

  async function resolve(action: "confirm" | "reject", tmdbId?: number) {
    setBusy(true);
    setError(null);
    try {
      await call(`/api/admin/sources/items/${item.id}/match`, "POST", { action, tmdbId });
      setDone(action === "confirm" ? `matched to TMDB ${tmdbId}` : "rejected");
      router.refresh();
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  if (done) return <li className="rounded-lg border border-white/10 p-3 text-sm text-white/60">{item.title}: {done}</li>;
  return (
    <li className="space-y-2 rounded-lg border border-white/10 p-3 text-sm">
      <p>
        <span className="font-medium">{item.title}</span> {item.year ? `(${item.year})` : ""} <span className="text-xs text-white/50">{item.kind} · {item.connection}</span>
      </p>
      {item.candidates.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {item.candidates.map((c) => (
            <li key={c.tmdbId} className="flex items-center gap-1">
              <button className={btn} disabled={busy} onClick={() => resolve("confirm", c.tmdbId)}>
                {c.title} ({c.year ?? "?"}) {c.score !== undefined && <span className="text-xs text-white/50">· {c.score.toFixed(2)}</span>}
              </button>
              <a href={`https://www.themoviedb.org/${tmdbKind}/${c.tmdbId}`} target="_blank" rel="noopener noreferrer" className="text-xs text-sky-400 underline">TMDB</a>
            </li>
          ))}
        </ul>
      )}
      <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); const n = Number(manual); if (Number.isInteger(n) && n > 0) void resolve("confirm", n); else setError("Enter a TMDB id (the number in the themoviedb.org address)"); }}>
        <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder={`TMDB ${tmdbKind} id`} inputMode="numeric" className={`${input} max-w-40`} />
        <button className={btn} disabled={busy}>Confirm id</button>
        <button type="button" className="text-red-300 underline" disabled={busy} onClick={() => resolve("reject")}>Not in TMDB / reject</button>
      </form>
      {error && <p role="alert" className="text-red-400">{error}</p>}
    </li>
  );
}
