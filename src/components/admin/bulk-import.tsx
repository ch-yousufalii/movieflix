"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { fmtBytes, Upload } from "@/lib/uploader";

type Cand = { id: number; title: string; originalTitle: string; year: string | null; score: number };
type Row = { id: number; sourceName: string; cleanedTitle: string; cleanedYear: number | null; tmdbId: number | null; score: number | null; status: string; titleId: number | null; candidates: Cand[] };
type Up = { state: "waiting" | "uploading" | "done" | "error"; pct: number; message?: string };

const BATCH = 10;

async function post(path: string, body: unknown) {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}

export function BulkImport() {
  const [text, setText] = useState("");
  const files = useRef(new Map<string, File>());
  const [rows, setRows] = useState<Row[]>([]);
  const [scanning, setScanning] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ups, setUps] = useState<Record<number, Up>>({});
  const [running, setRunning] = useState(false);

  function pickFiles(list: FileList | null) {
    if (!list) return;
    for (const f of Array.from(list)) files.current.set(f.name, f);
    setText((t) => [...new Set([...t.split("\n").map((s) => s.trim()).filter(Boolean), ...Array.from(list).map((f) => f.name)])].join("\n"));
  }

  async function scan() {
    const names = [...new Set(text.split("\n").map((s) => s.trim()).filter(Boolean))];
    if (!names.length) return;
    setError(null);
    setScanning({ done: 0, total: names.length });
    try {
      for (let i = 0; i < names.length; i += BATCH) {
        const { rows: got } = await post("/api/admin/import/scan", { names: names.slice(i, i + BATCH) });
        setRows((r) => [...r, ...got]);
        setScanning({ done: Math.min(i + BATCH, names.length), total: names.length });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scan failed");
    } finally {
      setScanning(null);
    }
  }

  async function confirmAuto() {
    for (const r of rows.filter((r) => r.status === "auto")) {
      try {
        const res = await post(`/api/admin/matching/${r.id}/confirm`, { action: "confirm" });
        setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, status: "confirmed", titleId: res.titleId } : x)));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Confirm failed");
      }
    }
  }

  /** Uploads the selected files for confirmed matches, one at a time. Test playback stays per title. */
  async function uploadConfirmed() {
    setRunning(true);
    for (const r of rows.filter((r) => r.status === "confirmed" && r.titleId && files.current.has(r.sourceName))) {
      if (ups[r.id]?.state === "done") continue;
      setUps((u) => ({ ...u, [r.id]: { state: "uploading", pct: 0 } }));
      const up = new Upload(files.current.get(r.sourceName)!, r.titleId!, (p) =>
        setUps((u) => ({ ...u, [r.id]: { state: p.phase === "error" ? "error" : "uploading", pct: Math.round((p.sent / p.total) * 100), message: p.message } })),
      );
      try {
        const { report } = await up.start();
        setUps((u) => ({ ...u, [r.id]: { state: report.ok ? "done" : "error", pct: 100, message: report.ok ? "Checks passed. Test playback on the title page" : "Verification failed" } }));
      } catch (err) {
        setUps((u) => ({ ...u, [r.id]: { state: "error", pct: 0, message: err instanceof Error ? err.message : "Upload failed" } }));
      }
    }
    setRunning(false);
  }

  const counts = rows.reduce<Record<string, number>>((m, r) => ((m[r.status] = (m[r.status] ?? 0) + 1), m), {});
  const field = "w-full rounded-md border border-white/15 bg-white/5 px-3 py-2 text-sm font-mono outline-none focus-visible:ring-2 focus-visible:ring-sky-400";
  const btn = "rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50";

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <label className="block text-sm">
          <span className="text-white/60">Select the MP4 files or .zip files containing them (names are read now; uploads start only when you ask)</span>
          <input type="file" multiple accept="video/mp4,.mp4,.zip,application/zip" onChange={(e) => pickFiles(e.target.files)} className="mt-1 block text-sm file:mr-3 file:rounded-md file:border-0 file:bg-white/10 file:px-3 file:py-2" />
        </label>
        <label className="block text-sm">
          <span className="text-white/60">…or paste one file name per line</span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder="Some.Movie.2019.1080p.BluRay.x264.mp4" className={field} />
        </label>
        <button onClick={scan} disabled={!!scanning || !text.trim()} className={`${btn} bg-sky-500 text-black hover:bg-sky-400`}>
          {scanning ? `Matching ${scanning.done} of ${scanning.total}…` : "Match with TMDB"}
        </button>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      </div>

      {rows.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>{rows.length} files: {counts.auto ?? 0} auto-matched, {counts.needs_review ?? 0} need review, {counts.confirmed ?? 0} confirmed</span>
            <button onClick={confirmAuto} disabled={!counts.auto} className={`${btn} border border-white/15 hover:bg-white/5`}>Confirm all auto matches</button>
            <button onClick={uploadConfirmed} disabled={running || !rows.some((r) => r.status === "confirmed" && files.current.has(r.sourceName))} className={`${btn} border border-white/15 hover:bg-white/5`}>
              {running ? "Uploading…" : "Upload files for confirmed titles"}
            </button>
            <Link href="/b62125458/matching" className="text-sky-400 underline">Open review queue</Link>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="text-white/50">
              <tr><th className="py-2 font-normal">File</th><th className="font-normal">Cleaned</th><th className="font-normal">Best match</th><th className="font-normal">Score</th><th className="font-normal">Status</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const best = r.candidates?.[0];
                const u = ups[r.id];
                return (
                  <tr key={r.id} className="border-t border-white/5 align-top">
                    <td className="max-w-xs py-2 break-all">
                      {r.sourceName}
                      {files.current.has(r.sourceName) && <span className="block text-xs text-white/40">{fmtBytes(files.current.get(r.sourceName)!.size)}</span>}
                    </td>
                    <td>{r.cleanedTitle} {r.cleanedYear && <span className="text-white/50">({r.cleanedYear})</span>}</td>
                    <td>{best ? `${best.title} (${best.year ?? "?"})` : <span className="text-white/40">none</span>}</td>
                    <td className="tabular-nums">{r.score?.toFixed(2) ?? "-"}</td>
                    <td>
                      {r.titleId ? <Link href={`/b62125458/titles/${r.titleId}`} className="text-sky-400 underline">{r.status}</Link> : r.status}
                      {u && <span className={`block text-xs ${u.state === "error" ? "text-red-300" : "text-white/50"}`}>{u.state === "uploading" ? `${u.pct}%` : u.message}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
