"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btn, btnPrimary, call, errText } from "./api";

type Server = { name: string; clientIdentifier: string; owned: boolean; version: string | null; connections: { uri: string; relay: boolean }[] };

/** Plex steps 2 and 3: check the plex.tv approval, then choose a server address reachable from the internet. */
export function PlexSignIn({ id }: { id: number }) {
  const router = useRouter();
  const [servers, setServers] = useState<Server[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function check() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await call<{ approved: boolean; servers?: Server[] }>(`/api/admin/sources/${id}/plex`, "GET");
      if (!r.approved) setMsg("Not approved yet. Approve MovieFlix on the plex.tv tab, then check again.");
      else setServers(r.servers ?? []);
    } catch (err) {
      setMsg(errText(err));
    } finally {
      setBusy(false);
    }
  }

  async function choose(serverId: string, uri: string) {
    setBusy(true);
    setMsg(null);
    try {
      await call(`/api/admin/sources/${id}/plex`, "POST", { serverId, uri });
      router.refresh();
    } catch (err) {
      setMsg(errText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-lg border border-amber-400/30 p-4 text-sm">
      <h2 className="font-semibold">Finish Plex sign-in</h2>
      {!servers && <button className={btnPrimary} disabled={busy} onClick={check}>{busy ? "Checking…" : "I've approved it on plex.tv"}</button>}
      {servers && !servers.length && <p className="text-white/60">This Plex account has no servers with a remote (non-LAN) https address. Turn on Remote Access in Plex, then check again.</p>}
      {servers?.map((s) => (
        <div key={s.clientIdentifier} className="space-y-1">
          <p className="font-medium">{s.name} {s.owned ? "" : <span className="text-xs text-white/50">(shared with you)</span>}</p>
          <ul className="flex flex-wrap gap-2">
            {s.connections.map((c) => (
              <li key={c.uri}><button className={btn} disabled={busy} onClick={() => choose(s.clientIdentifier, c.uri)}>{c.relay ? "Plex relay" : new URL(c.uri).host}</button></li>
            ))}
          </ul>
        </div>
      ))}
      <div className="flex gap-3 text-xs">
        {servers && <button className="text-sky-400 underline" onClick={check}>Refresh list</button>}
        <button className="text-sky-400 underline" disabled={busy} onClick={async () => {
          const tab = window.open("about:blank", "_blank");
          try {
            const r = await call<{ authUrl: string }>(`/api/admin/sources/${id}/plex`, "POST", { restart: true });
            if (tab) {
              tab.opener = null;
              tab.location.href = r.authUrl;
            }
            setServers(null);
            setMsg("A new plex.tv sign-in tab opened. Approve it, then check again.");
          } catch (err) {
            tab?.close();
            setMsg(errText(err));
          }
        }}>Restart sign-in</button>
      </div>
      {msg && <p role="alert" className="text-amber-200">{msg}</p>}
    </section>
  );
}
