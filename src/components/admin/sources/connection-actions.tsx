"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btn, btnPrimary, call, errText, input } from "./api";

type Field = { name: string; label: string; secret?: boolean; optional?: boolean; help?: string };

/** `autoApprove` is only passed for Internet Archive connections (undefined hides the control). */
export function ConnectionActions({ id, enabled, fields, canSync, autoApprove }: { id: number; enabled: boolean; fields: Field[]; canSync: boolean; autoApprove?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [creds, setCreds] = useState<Record<string, string> | null>(null);

  async function run(label: string, fn: () => Promise<string>) {
    setBusy(label);
    setMsg(null);
    try {
      setMsg({ ok: true, text: await fn() });
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: errText(err) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button className={btn} disabled={!!busy} onClick={() => run("test", async () => {
          const r = await call<{ connection: { status: string; lastError: string | null } }>(`/api/admin/sources/${id}/test`);
          return r.connection.status === "ok" ? "Connection works." : `Status: ${r.connection.status}${r.connection.lastError ? `: ${r.connection.lastError}` : ""}`;
        })}>{busy === "test" ? "Testing…" : "Test connection"}</button>
        <button className={btnPrimary} disabled={!!busy || !enabled || !canSync} onClick={() => run("sync", async () => {
          const r = await call<{ status: string; counts: Record<string, number>; error?: string }>(`/api/admin/sources/${id}/sync`);
          if (r.status === "failed") throw new Error(`Sync failed: ${r.error}`);
          const c = r.counts;
          return `Sync ${r.status}: ${c.seen} seen, ${c.added} new, ${c.updated} updated, ${c.removed} removed, ${c.matched} matched, ${c.failed} failed.${r.status === "partial" ? " Run it again to continue." : ""}`;
        })}>{busy === "sync" ? "Syncing (up to 4 min)…" : "Sync now"}</button>
        <button className={btn} disabled={!!busy} onClick={() => run("toggle", async () => {
          await call(`/api/admin/sources/${id}`, "PATCH", { enabled: !enabled });
          return enabled ? "Disabled. Its items no longer play or sync." : "Enabled.";
        })}>{enabled ? "Disable" : "Enable"}</button>
        {autoApprove !== undefined && (
          <>
            <button className={btn} disabled={!!busy} onClick={() => run("auto", async () => {
              await call(`/api/admin/sources/${id}`, "PATCH", { settings: { autoApprove: !autoApprove } });
              return autoApprove ? "Auto-approval off. Films already approved stay playable." : "Auto-approval on: films from 1930 or earlier are approved on each sync.";
            })}>{autoApprove ? "Auto-approve pre-1931: on" : "Auto-approve pre-1931: off"}</button>
            {autoApprove && <button className={btn} disabled={!!busy} onClick={() => run("approve", async () => {
              const r = await call<Record<string, number>>(`/api/admin/sources/${id}/auto-approve`);
              return `Approved ${r.approved}, serials left for you ${r.skippedSerial}, no playable file ${r.noFile}, gone ${r.gone}, failed ${r.failed}, still to check ${r.remaining}.`;
            })}>{busy === "approve" ? "Approving (up to 4 min)…" : "Run auto-approval now"}</button>}
          </>
        )}
        {fields.some((f) => f.secret) && <button className={btn} disabled={!!busy} onClick={() => setCreds(creds ? null : {})}>Replace credentials</button>}
        {confirmDelete ? (
          <span className="flex items-center gap-2 text-sm">
            Delete the connection, its stored credentials and all its items?
            <button className="rounded-md bg-red-700 px-3 py-1.5 hover:bg-red-600" disabled={!!busy} onClick={() => run("delete", async () => {
              await call(`/api/admin/sources/${id}`, "DELETE");
              router.push("/b62125458/sources");
              return "Deleted.";
            })}>Delete</button>
            <button className={btn} onClick={() => setConfirmDelete(false)}>Cancel</button>
          </span>
        ) : (
          <button className="rounded-md border border-red-500/40 px-3 py-1.5 text-sm text-red-300 hover:bg-red-500/10" onClick={() => setConfirmDelete(true)}>Disconnect</button>
        )}
      </div>
      {creds && (
        <form className="space-y-2 rounded-md border border-white/10 p-3" autoComplete="off" onSubmit={(e) => {
          e.preventDefault();
          void run("creds", async () => {
            await call(`/api/admin/sources/${id}`, "PATCH", { fields: creds });
            setCreds(null);
            return "Credentials replaced and tested.";
          });
        }}>
          {fields.map((f) => (
            <label key={f.name} className="block space-y-1 text-sm">
              <span className="text-white/70">{f.label}</span>
              <input type={f.secret ? "password" : "text"} autoComplete={f.secret ? "new-password" : "off"} value={creds[f.name] ?? ""} onChange={(e) => setCreds((s) => ({ ...s, [f.name]: e.target.value }))} className={input} />
            </label>
          ))}
          <button className={btnPrimary} disabled={!!busy}>Save</button>
        </form>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-emerald-300" : "text-red-400"}`}>{msg.text}</p>}
    </div>
  );
}
