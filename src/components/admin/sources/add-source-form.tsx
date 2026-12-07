"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnPrimary, call, errText, input } from "./api";

export type ProviderOption = {
  id: string;
  label: string;
  needsBaseUrl: boolean;
  playback: boolean;
  fields: { name: string; label: string; secret?: boolean; optional?: boolean; help?: string }[];
};

const NOTES: Record<string, string> = {
  internet_archive: "Public-domain films. Every item needs your licence check before it can play.",
  jellyfin: "Reads your libraries. Visitors can't play from Jellyfin (the stream would expose your server token).",
  plex: "Signs in through plex.tv. Reads your libraries. No visitor playback (Plex's terms are for personal use).",
  radarr: "Library inventory only. Radarr has no video.",
  sonarr: "Series, seasons and episode availability only. Sonarr has no video.",
};

export function AddSourceForm({ providers }: { providers: ProviderOption[] }) {
  const router = useRouter();
  const [pid, setPid] = useState(providers[0]?.id ?? "");
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const p = providers.find((x) => x.id === pid)!;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    // Open the plex.tv tab now, inside the click, or popup blockers stop it; it's pointed at plex.tv below.
    const tab = pid === "plex" ? window.open("about:blank", "_blank") : null;
    try {
      const r = await call<{ connection: { id: number }; plexAuthUrl?: string }>("/api/admin/sources", "POST", { provider: pid, name: name || p.label, baseUrl: p.needsBaseUrl ? baseUrl : undefined, fields });
      setFields({}); // drop secrets from memory
      if (r.plexAuthUrl && tab) {
        tab.opener = null;
        tab.location.href = r.plexAuthUrl;
      }
      router.push(`/b62125458/sources/${r.connection.id}`);
    } catch (err) {
      tab?.close();
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-white/10 p-4" autoComplete="off">
      <h2 className="font-semibold">Add a source</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="text-white/70">Type</span>
          <select value={pid} onChange={(e) => { setPid(e.target.value); setFields({}); }} className={input}>
            {providers.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-white/70">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={p.label} maxLength={80} className={input} />
        </label>
      </div>
      <p className="text-xs text-white/50">{NOTES[pid]}</p>
      {p.needsBaseUrl && (
        <label className="block space-y-1 text-sm">
          <span className="text-white/70">Server URL</span>
          <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://media.example.com" required className={input} />
          <span className="text-xs text-white/40">Must be reachable from the internet over https. Local and private addresses are refused.</span>
        </label>
      )}
      {p.fields.map((f) => (
        <label key={f.name} className="block space-y-1 text-sm">
          <span className="text-white/70">{f.label}{f.optional ? "" : " *"}</span>
          <input
            type={f.secret ? "password" : "text"}
            value={fields[f.name] ?? ""}
            onChange={(e) => setFields((s) => ({ ...s, [f.name]: e.target.value }))}
            required={!f.optional}
            autoComplete={f.secret ? "new-password" : "off"}
            className={input}
          />
          {f.help && <span className="text-xs text-white/40">{f.help}</span>}
        </label>
      ))}
      {pid === "plex" && <p className="text-xs text-white/50">A plex.tv sign-in page opens in a new tab. Approve MovieFlix there, then come back.</p>}
      <button disabled={busy} className={btnPrimary}>{busy ? "Connecting…" : pid === "plex" ? "Sign in with Plex" : "Connect"}</button>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
    </form>
  );
}
