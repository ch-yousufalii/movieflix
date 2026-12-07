"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { TitleOverrides, VerifyReport } from "@/db/schema";
import { tmdbImage } from "@/lib/site";
import { decodeSubtitle, guessLanguage, LANGUAGES } from "@/lib/subtitles";
import { youtubeThumb, youtubeWatchUrl } from "@/lib/youtube";
import { fmtBytes, fmtEta, PausedError, preflight, unpackIfZip, Upload, type Progress } from "@/lib/uploader";

export type EditorAsset = {
  id: string;
  status: string;
  isActive: boolean;
  sizeBytes: number;
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  faststart: boolean | null;
  sha256: string | null;
  report: VerifyReport | null;
  createdAt: string;
};

export type EditorData = {
  id: number;
  tmdbId: number;
  slug: string;
  title: string;
  originalTitle: string | null;
  year: string | null;
  overview: string | null;
  posterPath: string | null;
  status: string;
  errorReason: string | null;
  overrides: TitleOverrides;
  licenseConfirmed: boolean;
  licenseNote: string | null;
  youtubeId: string | null;
  subtitles: { id: number; lang: string; label: string; cues: number }[];
  tmdbFetchedAt: string | null;
  hasTmdbData: boolean;
  assets: EditorAsset[];
  openUpload: { id: string; fileName: string; fileSize: number; done: number; total: number } | null;
  history: { action: string; at: string }[];
};

async function call(path: string, body?: unknown, method = "POST") {
  const res = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}

const card = "rounded-xl border border-white/10 p-5 space-y-4";
const btn = "rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50";
const primary = `${btn} bg-sky-500 text-black hover:bg-sky-400`;
const ghost = `${btn} border border-white/15 hover:bg-white/5`;
const danger = `${btn} border border-red-400/50 text-red-300 hover:bg-red-400/10`;
const field = "w-full rounded-md border border-white/15 bg-white/5 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-sky-400";

const STATUS_COLORS: Record<string, string> = {
  published: "bg-emerald-500/20 text-emerald-300",
  ready: "bg-sky-500/20 text-sky-300",
  error: "bg-red-500/20 text-red-300",
  unpublished: "bg-amber-500/20 text-amber-300",
};

export function TitleEditor({ data }: { data: EditorData }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function run(label: string, fn: () => Promise<unknown>, success?: string) {
    setBusy(label);
    setMsg(null);
    try {
      await fn();
      if (success) setMsg({ ok: true, text: success });
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Failed" });
    } finally {
      setBusy(null);
    }
  }

  const active = data.assets.find((a) => a.isActive) ?? null;
  const pending = data.assets.filter((a) => !a.isActive);
  const poster = tmdbImage(data.overrides.posterPath || data.posterPath, "w185");
  const hasVideo = !!data.youtubeId || (!!active && active.status === "verified");
  const canPublish = hasVideo && data.hasTmdbData && data.licenseConfirmed && data.status !== "error";

  return (
    <main className="space-y-6">
      <header className="flex gap-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {poster && <img src={poster} alt="" className="w-24 rounded-md" />}
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold">
            {data.overrides.title || data.title} {data.year && <span className="text-white/50">({data.year})</span>}
          </h1>
          {data.originalTitle && data.originalTitle !== data.title && <p className="text-sm text-white/50">{data.originalTitle}</p>}
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span data-testid="status" className={`rounded-full px-2.5 py-0.5 text-xs ${STATUS_COLORS[data.status] ?? "bg-white/10"}`}>{data.status}</span>
            <span className="text-white/50">TMDB {data.tmdbId}</span>
            <span className="text-white/50">· data from {data.tmdbFetchedAt ? new Date(data.tmdbFetchedAt).toLocaleDateString() : "never"}</span>
            <button onClick={() => run("refresh", () => call(`/api/admin/titles/${data.id}/refresh`), "TMDB data refreshed.")} disabled={!!busy} className="text-sky-400 underline">
              {busy === "refresh" ? "Refreshing…" : "Refresh from TMDB"}
            </button>
            {data.status === "published" && (
              <a href={`/movie/${data.tmdbId}`} target="_blank" className="text-sky-400 underline">View on site ↗</a>
            )}
          </p>
          {data.errorReason && <p className="text-sm text-red-300">Error: {data.errorReason}. Upload and verify a replacement to fix it.</p>}
        </div>
      </header>

      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`rounded-md px-4 py-2 text-sm ${msg.ok ? "bg-emerald-500/15 text-emerald-200" : "bg-red-500/15 text-red-200"}`}>
          {msg.text}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <VideoSection data={data} active={active} pending={pending} run={run} busy={busy} />
          <YouTubeSection data={data} run={run} busy={busy} />
          <SubtitlesSection data={data} run={run} busy={busy} />
        </div>
        <div className="space-y-6">
          <section className={card}>
            <h2 className="font-semibold">Publish</h2>
            <ul className="space-y-1 text-sm">
              <Check ok={hasVideo} label={data.youtubeId ? "Video: YouTube embed" : "Verified video (checks + test playback)"} />
              <Check ok={data.hasTmdbData} label="TMDB data" />
              <Check ok={data.licenseConfirmed} label="Licence confirmed" />
            </ul>
            <div className="flex gap-3">
              {data.status === "published" ? (
                <button onClick={() => run("publish", () => call(`/api/admin/titles/${data.id}/publish`, { publish: false }), "Unpublished. The title is hidden from the site and the player.")} disabled={!!busy} className={danger}>
                  Unpublish
                </button>
              ) : (
                <button onClick={() => run("publish", () => call(`/api/admin/titles/${data.id}/publish`, { publish: true }), "Published.")} disabled={!!busy || !canPublish} className={primary}>
                  Publish
                </button>
              )}
            </div>
          </section>
          <LicenseSection data={data} run={run} busy={busy} />
          <DetailsSection data={data} run={run} busy={busy} />
          <section className={card}>
            <h2 className="font-semibold">History</h2>
            <ul className="space-y-1 text-xs text-white/60">
              {data.history.map((h, i) => (
                <li key={i}>
                  <span className="tabular-nums">{new Date(h.at).toLocaleString()}</span> · {h.action.replaceAll("_", " ")}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}

function Check({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className={ok ? "text-emerald-300" : "text-white/50"}>
      {ok ? "✓" : "○"} {label}
    </li>
  );
}

type Run = (label: string, fn: () => Promise<unknown>, success?: string) => Promise<void>;

/** Subtitle tracks: upload .srt/.vtt per language; viewers choose them in the player. */
function SubtitlesSection({ data, run, busy }: { data: EditorData; run: Run; busy: string | null }) {
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [lang, setLang] = useState("");
  const [inputKey, setInputKey] = useState(0);

  async function pick(f: File | undefined) {
    if (!f) return;
    setFile({ name: f.name, text: decodeSubtitle(new Uint8Array(await f.arrayBuffer())) });
    setLang(guessLanguage(f.name) ?? "");
  }
  function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !lang) return;
    const label = LANGUAGES.find(([c]) => c === lang)?.[1] ?? lang;
    const replacing = data.subtitles.some((s) => s.lang === lang);
    void run("subtitle", async () => {
      await call(`/api/admin/titles/${data.id}/subtitles`, { lang, text: file.text });
      setFile(null);
      setLang("");
      setInputKey((k) => k + 1);
    }, `${label} subtitles ${replacing ? "replaced" : "added"}.`);
  }
  const field = "rounded-md border border-white/15 bg-white/5 px-3 py-2 text-sm";

  return (
    <section className={card}>
      <h2 className="font-semibold">Subtitles</h2>
      {data.youtubeId && <p className="text-sm text-white/60">This title plays from YouTube, which shows its own captions. Subtitles added here are used with an uploaded video.</p>}
      {data.subtitles.length > 0 ? (
        <ul className="space-y-2">
          {data.subtitles.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 rounded-md bg-white/5 px-3 py-2 text-sm">
              <span>
                <span className="font-medium">{s.label}</span> <span className="text-white/50">· {s.cues.toLocaleString()} lines</span>
              </span>
              <button
                onClick={() => run(`subtitle-del-${s.id}`, () => call(`/api/admin/subtitles/${s.id}`, undefined, "DELETE"), `${s.label} subtitles removed.`)}
                disabled={!!busy}
                className="text-sm text-red-300 hover:underline disabled:opacity-50"
              >
                {busy === `subtitle-del-${s.id}` ? "Removing…" : "Remove"}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-white/60">No subtitles yet.</p>
      )}
      <form onSubmit={upload} className="space-y-3">
        <label className="block text-sm">
          <span className="text-white/60">Add a subtitle file (.srt or .vtt)</span>
          <input
            key={inputKey}
            type="file"
            accept=".srt,.vtt,text/vtt,application/x-subrip"
            onChange={(e) => void pick(e.target.files?.[0])}
            className="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-white/10 file:px-3 file:py-2"
          />
        </label>
        {file && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-white/60">Language</span>
              <select value={lang} onChange={(e) => setLang(e.target.value)} className={`${field} mf-select`} required>
                <option value="" disabled>Choose…</option>
                {LANGUAGES.map(([c, l]) => (
                  <option key={c} value={c}>{l}{data.subtitles.some((s) => s.lang === c) ? " (replace)" : ""}</option>
                ))}
              </select>
            </label>
            <button disabled={!!busy || !lang} className={`${btn} bg-sky-500 text-black hover:bg-sky-400`}>
              {busy === "subtitle" ? "Uploading…" : "Upload subtitles"}
            </button>
          </div>
        )}
      </form>
    </section>
  );
}

/** A YouTube video as the title's source. Collapsed when unused so the editor stays uncluttered. */
function YouTubeSection({ data, run, busy }: { data: EditorData; run: Run; busy: string | null }) {
  const [url, setUrl] = useState("");
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (url.trim()) void run("youtube", () => call(`/api/admin/titles/${data.id}/youtube`, { url }), "YouTube video saved. It now plays on the site instead of an uploaded file.");
  };
  const form = (
    <form onSubmit={save} className="flex flex-wrap gap-2">
      <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" aria-label="YouTube link" className="min-w-0 flex-1 rounded-md border border-white/15 bg-white/5 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-sky-400" />
      <button disabled={!!busy || !url.trim()} className={`${btn} bg-sky-500 text-black hover:bg-sky-400`}>{busy === "youtube" ? "Checking…" : "Save"}</button>
    </form>
  );

  if (!data.youtubeId) {
    return (
      <details className={card}>
        <summary className="cursor-pointer font-semibold">Or play a YouTube video instead</summary>
        <p className="text-sm text-white/60">Paste a link to the full movie on YouTube. It must allow embedding.</p>
        {form}
      </details>
    );
  }
  return (
    <section className={card}>
      <h2 className="font-semibold">YouTube video</h2>
      <div className="flex gap-4 rounded-md bg-white/5 p-3 text-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={youtubeThumb(data.youtubeId)} alt="" className="aspect-video w-36 shrink-0 rounded object-cover" />
        <div className="min-w-0 space-y-1">
          <p className="font-medium text-emerald-300">Plays on the site{data.assets.some((a) => a.isActive) ? " (instead of the uploaded file)" : ""}</p>
          <a href={youtubeWatchUrl(data.youtubeId)} target="_blank" rel="noopener" className="break-all text-sky-400 underline">{youtubeWatchUrl(data.youtubeId)}</a>
        </div>
      </div>
      <details>
        <summary className="cursor-pointer text-sm text-white/60">Change the link</summary>
        <div className="mt-2">{form}</div>
      </details>
      <button
        onClick={() => run("youtube-remove", () => call(`/api/admin/titles/${data.id}/youtube`, { url: null }), "YouTube video removed.")}
        disabled={!!busy}
        className={`${btn} border border-red-400/50 text-red-300 hover:bg-red-400/10`}
      >
        {busy === "youtube-remove" ? "Removing…" : "Remove YouTube video"}
      </button>
      {data.status === "published" && !data.assets.some((a) => a.isActive && a.status === "verified") && (
        <p className="text-xs text-white/50">Removing it unpublishes the title, since it has no uploaded video.</p>
      )}
    </section>
  );
}

function LicenseSection({ data, run, busy }: { data: EditorData; run: Run; busy: string | null }) {
  const [confirmed, setConfirmed] = useState(data.licenseConfirmed);
  const [note, setNote] = useState(data.licenseNote ?? "");
  return (
    <section className={card}>
      <h2 className="font-semibold">Licence</h2>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-1" />
        I confirm MovieFlix holds a licence to stream this title.
      </label>
      <label className="block space-y-1 text-sm">
        <span className="text-white/60">Licence note (who granted it, reference, end date)</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className={field} />
      </label>
      <button onClick={() => run("license", () => call(`/api/admin/titles/${data.id}`, { licenseConfirmed: confirmed, licenseNote: note }, "PATCH"), "Licence saved.")} disabled={!!busy} className={ghost}>
        Save licence
      </button>
    </section>
  );
}

function DetailsSection({ data, run, busy }: { data: EditorData; run: Run; busy: string | null }) {
  const [title, setTitle] = useState(data.overrides.title ?? "");
  const [overview, setOverview] = useState(data.overrides.overview ?? "");
  const [posterPath, setPosterPath] = useState(data.overrides.posterPath ?? "");
  return (
    <section className={card}>
      <h2 className="font-semibold">Details</h2>
      <p className="text-xs text-white/50">Leave a field empty to use TMDB’s value.</p>
      <label className="block space-y-1 text-sm">
        <span className="text-white/60">Title (TMDB: {data.title})</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="text-white/60">Overview</span>
        <textarea value={overview} onChange={(e) => setOverview(e.target.value)} rows={4} placeholder={data.overview ?? ""} className={field} />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="text-white/60">Poster path from TMDB images (e.g. /abc123.jpg)</span>
        <input value={posterPath} onChange={(e) => setPosterPath(e.target.value)} placeholder={data.posterPath ?? ""} className={field} />
      </label>
      <button onClick={() => run("details", () => call(`/api/admin/titles/${data.id}`, { overrides: { title, overview, posterPath } }, "PATCH"), "Details saved.")} disabled={!!busy} className={ghost}>
        Save details
      </button>
    </section>
  );
}

function VideoSection({ data, active, pending, run, busy }: { data: EditorData; active: EditorAsset | null; pending: EditorAsset[]; run: Run; busy: string | null }) {
  const router = useRouter();
  const upload = useRef<Upload | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [pre, setPre] = useState<string[] | null>(null);
  const [unpacking, setUnpacking] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "running" | "paused">("idle");

  async function choose(picked: File | undefined) {
    if (!picked) return;
    setPre(null);
    // A .zip is unpacked in the browser first; the video inside is what gets checked and uploaded.
    setUnpacking(/\.zip$/i.test(picked.name) ? "Opening zip…" : null);
    const { file, problems } = await unpackIfZip(picked, (done, total) => setUnpacking(`Unpacking zip… ${Math.round((done / total) * 100)}%`));
    setUnpacking(null);
    if (problems.length) {
      setPre(problems);
      return;
    }
    const check = await preflight(file);
    if (check.problems.length) {
      setPre(check.problems);
      return;
    }
    if (check.warnings.length) setPre(check.warnings);
    const u = new Upload(file, data.id, setProgress);
    upload.current = u;
    setState("running");
    try {
      await u.start();
      setState("idle");
      router.refresh();
    } catch (err) {
      setState(err instanceof PausedError ? "paused" : "idle");
      if (!(err instanceof PausedError)) router.refresh();
    }
  }

  async function resume() {
    const u = upload.current;
    if (!u) return;
    setState("running");
    try {
      await u.resume();
      setState("idle");
      router.refresh();
    } catch (err) {
      setState(err instanceof PausedError ? "paused" : "idle");
    }
  }

  async function cancel() {
    await upload.current?.cancel().catch(() => {});
    upload.current = null;
    setProgress(null);
    setState("idle");
    router.refresh();
  }

  const pct = progress ? Math.round((progress.sent / progress.total) * 100) : 0;

  return (
    <section className={card}>
      <h2 className="font-semibold">Video</h2>
      {active ? (
        <div className="rounded-md bg-white/5 p-3 text-sm">
          <p className="font-medium text-emerald-300">Active video{active.status === "verified" ? " · verified" : ""}</p>
          <AssetFacts a={active} />
          <AssetPreview asset={active} />
        </div>
      ) : (
        <p className="text-sm text-white/60">No active video yet.</p>
      )}

      {data.openUpload && state === "idle" && (
        <p className="rounded-md bg-amber-500/15 px-3 py-2 text-sm text-amber-200">
          An upload of <strong>{data.openUpload.fileName}</strong> stopped at {data.openUpload.done} of {data.openUpload.total} parts. Choose the same file below to resume from there.
        </p>
      )}

      <div className="space-y-2">
        <label className="block text-sm">
          <span className="text-white/60">{active ? "Replace with a new MP4 or .zip (the current one keeps playing until the new one is verified)" : "Upload the MP4 (H.264 + AAC), or a .zip containing it"}</span>
          <input
            type="file"
            accept="video/mp4,.mp4,.zip,application/zip"
            disabled={state !== "idle" || !!unpacking}
            onChange={(e) => {
              void choose(e.target.files?.[0]);
              e.target.value = "";
            }}
            className="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-sky-500 file:px-3 file:py-2 file:text-black"
            data-testid="video-file"
          />
        </label>
        {unpacking && <p className="text-sm text-white/60" aria-live="polite">{unpacking}</p>}
        {pre && (
          <ul role="alert" className="space-y-1 text-sm text-amber-200">
            {pre.map((p) => (
              <li key={p}>⚠ {p}</li>
            ))}
          </ul>
        )}
      </div>

      {progress && (
        <div className="space-y-2" aria-live="polite">
          <div className="h-2 rounded bg-white/10">
            <div className="h-2 rounded bg-sky-400 transition-[width]" style={{ width: `${pct}%` }} />
          </div>
          <p className="flex flex-wrap justify-between gap-2 text-xs text-white/60 tabular-nums">
            <span data-testid="upload-phase">
              {progress.phase === "uploading" && `${pct}% · ${fmtBytes(progress.sent)} of ${fmtBytes(progress.total)}${progress.resumed ? " (resumed)" : ""}`}
              {progress.phase === "checking" && "Checking the file…"}
              {progress.phase === "completing" && "Finishing upload…"}
              {progress.phase === "verifying" && (progress.message ?? "Verifying…")}
              {progress.phase === "done" && "Uploaded and checked."}
              {progress.phase === "paused" && `Paused at ${pct}%`}
              {progress.phase === "error" && <span className="text-red-300">{progress.message}</span>}
            </span>
            {progress.phase === "uploading" && <span>{fmtBytes(progress.speed)}/s · {fmtEta(progress.etaSeconds)} left</span>}
          </p>
          <div className="flex gap-2">
            {state === "running" && progress.phase === "uploading" && <button onClick={() => upload.current?.pause()} className={ghost}>Pause</button>}
            {state === "paused" && <button onClick={resume} className={primary}>Resume</button>}
            {state !== "idle" && <button onClick={cancel} className={danger}>Cancel</button>}
          </div>
        </div>
      )}

      {pending.map((a) => (
        <PendingAsset key={a.id} a={a} run={run} busy={busy} />
      ))}
    </section>
  );
}

function AssetFacts({ a }: { a: EditorAsset }) {
  return (
    <p className="mt-1 text-xs text-white/60 tabular-nums">
      {fmtBytes(a.sizeBytes)}
      {a.durationSeconds ? ` · ${Math.round(a.durationSeconds / 60)} min` : ""}
      {a.width ? ` · ${a.width}×${a.height}` : ""}
      {a.videoCodec ? ` · ${a.videoCodec}/${a.audioCodec ?? "no audio"}` : ""}
      {a.sha256 ? ` · sha256 ${a.sha256.slice(0, 12)}…` : ""}
    </p>
  );
}

function AssetPreview({ asset, onWatched }: { asset: EditorAsset; onWatched?: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLVideoElement>(null);
  const [seeked, setSeeked] = useState(false);
  if (!url) {
    return (
      <div className="mt-2">
        <button
          onClick={async () => {
            try {
              setUrl((await call(`/api/admin/assets/${asset.id}/preview`)).url);
            } catch (e) {
              setErr(e instanceof Error ? e.message : "Failed");
            }
          }}
          className={ghost}
        >
          Test playback
        </button>
        {err && <p className="text-sm text-red-300">{err}</p>}
      </div>
    );
  }
  return (
    <div className="mt-2 space-y-2">
      <video
        ref={ref}
        src={url}
        controls
        preload="metadata"
        playsInline
        className="aspect-video w-full rounded bg-black"
        onSeeked={() => {
          setSeeked(true);
          onWatched?.();
        }}
        data-testid="preview-video"
      />
      <button onClick={() => ref.current && (ref.current.currentTime = (ref.current.duration || 0) / 2)} className={ghost}>
        Seek to the middle
      </button>
      {seeked && <span className="ml-2 text-xs text-emerald-300">Seek worked</span>}
    </div>
  );
}

function PendingAsset({ a, run, busy }: { a: EditorAsset; run: Run; busy: string | null }) {
  const [watched, setWatched] = useState(false);
  const r = a.report;
  return (
    <div className="space-y-3 rounded-md border border-white/10 p-3 text-sm" data-testid="pending-asset">
      <p className="font-medium">
        New upload · <span className="text-white/60">{a.status}</span>
      </p>
      <AssetFacts a={a} />
      {r && (
        <ul className="space-y-1" data-testid="verify-report">
          {r.checks.map((c) => (
            <li key={c.id} className={!c.ok ? "text-red-300" : c.warn ? "text-amber-200" : "text-emerald-300"}>
              {!c.ok ? "✗" : c.warn ? "⚠" : "✓"} {c.label}
              {c.detail && <span className="block pl-4 text-xs break-all text-white/50">{c.detail}</span>}
            </li>
          ))}
          <li className={r.ok ? "font-medium text-emerald-300" : "font-medium text-red-300"}>{r.ok ? "Verification passed" : "Verification failed"}</li>
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {a.status !== "uploading" && (
          <button onClick={() => run("verify", () => fetch(`/api/admin/assets/${a.id}/verify`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }))} disabled={!!busy} className={ghost}>
            {busy === "verify" ? "Verifying…" : r ? "Verify again" : "Verify"}
          </button>
        )}
        <button onClick={() => run("delete", () => call(`/api/admin/assets/${a.id}`, undefined, "DELETE"), "Upload deleted.")} disabled={!!busy} className={danger}>
          Delete
        </button>
      </div>
      {r?.ok && a.status === "uploaded" && (
        <div className="space-y-2 border-t border-white/10 pt-3">
          <p className="text-white/70">Last check: watch the start and seek to the middle, then confirm.</p>
          <AssetPreview asset={a} onWatched={() => setWatched(true)} />
          <button onClick={() => run("confirm", () => call(`/api/admin/assets/${a.id}/confirm`), "Video verified and active.")} disabled={!!busy || !watched} className={primary}>
            Playback looks good: make this the active video
          </button>
        </div>
      )}
    </div>
  );
}
