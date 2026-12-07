"use client";

import Link from "next/link";
import { useState } from "react";
import { cleanFileName } from "@/lib/matching";
import { TmdbSearch } from "./tmdb-search";

type Info = { videoId: string; title: string; channel: string; thumbnail: string };

/** "Inception (2010) Full Movie | Hindi Dubbed HD" -> { title: "Inception", year: 2010 } */
function guessMovie(videoTitle: string) {
  const s = videoTitle
    .split(/\s[|•]\s|\s\|\s?/)[0] // drop "| Channel" / "• extra"
    .replace(/\b(full\s+movie|full\s+hd|movie|official\s+trailer|trailer|teaser|hindi\s+dubbed|dubbed|in\s+hindi|hindi|official|new|south|latest|blockbuster|superhit|hd|4k|1080p|720p|480p)\b/gi, " ");
  return cleanFileName(s);
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

export function YouTubeImport() {
  const [url, setUrl] = useState("");
  const [info, setInfo] = useState<Info | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ titleId: number; name: string } | null>(null);

  async function check(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return;
    setChecking(true);
    setError(null);
    setInfo(null);
    setDone(null);
    try {
      setInfo(await post<Info>("/api/admin/youtube/check", { url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Check failed");
    } finally {
      setChecking(false);
    }
  }

  const field = "rounded-md border border-white/15 bg-white/5 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-sky-400";
  const guess = info ? guessMovie(info.title) : null;

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-xl border border-white/10 p-5">
        <h2 className="font-semibold">1. Paste the YouTube link</h2>
        <form onSubmit={check} className="flex flex-wrap gap-2">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=…"
            aria-label="YouTube link"
            inputMode="url"
            className={`${field} min-w-0 flex-1`}
          />
          <button disabled={checking} className="rounded-md bg-sky-500 px-4 py-2 text-sm font-medium text-black hover:bg-sky-400 disabled:opacity-60">
            {checking ? "Checking…" : "Check"}
          </button>
        </form>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        {info && (
          <div className="flex gap-4 rounded-lg bg-white/5 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={info.thumbnail} alt="" className="aspect-video w-40 shrink-0 rounded object-cover" />
            <div className="min-w-0 text-sm">
              <p className="font-medium">{info.title}</p>
              <p className="text-white/60">{info.channel}</p>
              <p className="mt-2 text-emerald-300">✓ Public and embeddable</p>
            </div>
          </div>
        )}
      </section>

      {info && !done && (
        <section className="space-y-3 rounded-xl border border-white/10 p-5">
          <h2 className="font-semibold">2. Pick the matching movie</h2>
          <p className="text-sm text-white/60">The poster, cast and details on the site come from TMDB. Importing publishes the title straight away.</p>
          <TmdbSearch
            key={info.videoId}
            initialQuery={guess?.title ?? ""}
            initialYear={guess?.year ? String(guess.year) : ""}
            pickLabel="Import & publish"
            autoSearch
            onPick={async (h) => {
              const { titleId } = await post<{ titleId: number }>("/api/admin/youtube/import", { url, tmdbId: h.id });
              setDone({ titleId, name: h.title });
            }}
          />
        </section>
      )}

      {done && (
        <section role="status" className="space-y-2 rounded-xl border border-emerald-400/30 bg-emerald-400/5 p-5 text-sm">
          <p className="font-semibold text-emerald-300">✓ {done.name} is live</p>
          <div className="flex flex-wrap gap-4">
            <a href={`/watch/${done.titleId}`} target="_blank" rel="noopener" className="text-sky-400 underline">Open on the site</a>
            <Link href={`/b62125458/titles/${done.titleId}`} className="text-sky-400 underline">Edit the title</Link>
            <button
              onClick={() => {
                setUrl("");
                setInfo(null);
                setDone(null);
              }}
              className="text-sky-400 underline"
            >
              Import another
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
