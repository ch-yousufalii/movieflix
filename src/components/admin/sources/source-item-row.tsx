"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btn, btnPrimary, call, errText, input } from "./api";

export type SourceItemView = {
  id: number;
  kind: string;
  title: string;
  year: number | null;
  seasonNumber: number | null;
  episodeNumber: number | null;
  externalIds: { tmdb?: number; imdb?: string; tvdb?: number };
  hasMedia: boolean;
  monitored: boolean | null;
  licenceStatus: string;
  licenceEvidence: { sourceLicence?: string | null; hint?: string; attribution?: string; note?: string; adminNote?: string; verifiedBy?: string; verifiedAt?: string };
  playbackEnabled: boolean;
  playTarget: string | null;
  matchStatus: string;
  entry: { kind: string; tmdbId: number | null; title: string } | null;
  removedAt: string | null;
  quality: string | null;
  openUrl: string | null;
  state: { metadataAvailable: boolean; mediaAvailable: boolean; licenceVerified: boolean; playbackAuthorized: boolean; reasons: string[] };
};

type File = { name: string; format: string; sizeBytes?: number; height?: number; durationSeconds?: number };

const Flag = ({ on, label }: { on: boolean; label: string }) => (
  <span className={`rounded px-1.5 py-0.5 text-[11px] ${on ? "bg-emerald-500/15 text-emerald-300" : "bg-white/5 text-white/40"}`}>{label}</span>
);

const LICENCE_LABEL: Record<string, string> = {
  unknown: "licence unknown",
  unverified: "licence stated, unverified",
  verified_public_domain: "verified public domain",
  verified_licensed: "verified licensed",
  rejected: "licence rejected",
};

export function SourceItemRow({ item, canPlay }: { item: SourceItemView; canPlay: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(item.licenceEvidence.adminNote ?? "");
  const [files, setFiles] = useState<File[] | null>(null);
  const [target, setTarget] = useState<string | null>(item.playTarget);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function act(fn: () => Promise<string>) {
    setBusy(true);
    setMsg(null);
    try {
      setMsg({ ok: true, text: await fn() });
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: errText(err) });
    } finally {
      setBusy(false);
    }
  }

  const label = item.kind === "episode" ? `S${item.seasonNumber ?? "?"}E${item.episodeNumber ?? "?"} · ${item.title}` : item.title;
  const ev = item.licenceEvidence;

  return (
    <li className={`rounded-lg border p-3 text-sm ${item.removedAt ? "border-white/5 opacity-60" : "border-white/10"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => setOpen((o) => !o)} className="min-w-0 flex-1 text-left font-medium hover:underline">
          {label} {item.year ? <span className="text-white/50">({item.year})</span> : null}
          <span className="ml-2 text-xs text-white/40">{item.kind}</span>
        </button>
        <Flag on={item.state.metadataAvailable} label="metadata" />
        <Flag on={item.state.mediaAvailable} label={item.quality ? `file · ${item.quality}` : "file"} />
        {canPlay && <Flag on={item.state.licenceVerified} label={LICENCE_LABEL[item.licenceStatus] ?? item.licenceStatus} />}
        {canPlay && <Flag on={item.state.playbackAuthorized} label={item.state.playbackAuthorized ? "playable" : "not playable"} />}
        {item.monitored !== null && <Flag on={item.monitored} label={item.monitored ? "monitored" : "unmonitored"} />}
        {item.removedAt && <span className="text-xs text-red-300">removed from source</span>}
      </div>
      <p className="mt-1 text-xs text-white/50">
        {item.entry ? <>Catalogue: {item.entry.title} {item.entry.tmdbId ? `(TMDB ${item.entry.kind} ${item.entry.tmdbId})` : ""}</> : `Match: ${item.matchStatus.replace("_", " ")}`}
        {item.externalIds.imdb ? ` · ${item.externalIds.imdb}` : ""}
        {item.externalIds.tvdb ? ` · TVDB ${item.externalIds.tvdb}` : ""}
        {item.openUrl && <> · <a href={item.openUrl} target="_blank" rel="noopener noreferrer" className="text-sky-400 underline">open in source</a></>}
      </p>
      {open && canPlay && (
        <div className="mt-3 space-y-3 border-t border-white/10 pt-3">
          <div className="space-y-1 text-xs text-white/60">
            {ev.note && <p>{ev.note}</p>}
            {ev.sourceLicence && <p>Stated licence: <a href={ev.sourceLicence} target="_blank" rel="noopener noreferrer" className="text-sky-400 underline">{ev.sourceLicence}</a></p>}
            {ev.attribution && <p>Attribution: {ev.attribution}</p>}
            {ev.verifiedBy && <p>Last decision by {ev.verifiedBy} on {ev.verifiedAt?.slice(0, 10)}.</p>}
          </div>
          <label className="block space-y-1">
            <span className="text-xs text-white/70">Your evidence (required to verify): research done, rights holder, licence reference</span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={input} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className={btn} disabled={busy} onClick={() => act(async () => { await call(`/api/admin/sources/items/${item.id}/licence`, "POST", { decision: "verified_public_domain", note }); return "Marked verified public domain."; })}>Verify: public domain</button>
            <button className={btn} disabled={busy} onClick={() => act(async () => { await call(`/api/admin/sources/items/${item.id}/licence`, "POST", { decision: "verified_licensed", note }); return "Marked verified licensed."; })}>Verify: licensed to us</button>
            <button className="rounded-md border border-red-500/40 px-3 py-1.5 text-sm text-red-300 hover:bg-red-500/10" disabled={busy} onClick={() => act(async () => { await call(`/api/admin/sources/items/${item.id}/licence`, "POST", { decision: "rejected", note }); return "Rejected. Playback is off."; })}>Reject</button>
          </div>
          {item.state.licenceVerified && !item.removedAt && (
            <div className="space-y-2">
              {!files ? (
                <button className={btn} disabled={busy} onClick={() => act(async () => {
                  const r = await call<{ files: File[]; playTarget: string | null }>(`/api/admin/sources/items/${item.id}/files`, "GET");
                  setFiles(r.files);
                  if (!target && r.files.length === 1) setTarget(r.files[0].name);
                  return r.files.length ? `${r.files.length} playable file(s) found.` : "No browser-playable MP4 on the source.";
                })}>Choose video file</button>
              ) : (
                <ul className="space-y-1">
                  {files.map((f) => (
                    <li key={f.name}>
                      <label className="flex items-center gap-2 text-xs">
                        <input type="radio" name={`file-${item.id}`} checked={target === f.name} onChange={() => setTarget(f.name)} />
                        <span className="break-all">{f.name}</span>
                        <span className="text-white/40">{[f.format, f.height ? `${f.height}p` : null, f.sizeBytes ? `${(f.sizeBytes / 1e6).toFixed(0)} MB` : null, f.durationSeconds ? `${Math.round(f.durationSeconds / 60)} min` : null].filter(Boolean).join(" · ")}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex gap-2">
                {item.playbackEnabled ? (
                  <button className={btn} disabled={busy} onClick={() => act(async () => { await call(`/api/admin/sources/items/${item.id}/playback`, "POST", { enabled: false }); return "Playback off."; })}>Turn playback off</button>
                ) : (
                  <button className={btnPrimary} disabled={busy} onClick={() => act(async () => {
                    const r = await call<{ warning?: string }>(`/api/admin/sources/items/${item.id}/playback`, "POST", { enabled: true, playTarget: target });
                    return r.warning ?? "Playback on. The Watch button appears on the site within a minute.";
                  })}>Turn playback on</button>
                )}
              </div>
            </div>
          )}
          {!item.state.playbackAuthorized && item.state.reasons.length > 0 && <p className="text-xs text-amber-200/80">Not playable: {item.state.reasons.join(" ")}</p>}
        </div>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-xs ${msg.ok ? "text-emerald-300" : "text-red-400"}`}>{msg.text}</p>}
    </li>
  );
}
