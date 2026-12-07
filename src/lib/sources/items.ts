import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { audit } from "@/lib/audit";
import { invalidateTitle } from "@/lib/catalog";
import { HttpError } from "@/lib/http";
import { describeError } from "./connections";
import { freshItem, loadItemWithConnection } from "./playback/authorize";
import { playbackState } from "./playback/state";
import { provider } from "./registry";

const { sourceItems } = schema;

async function load(itemId: number) {
  const row = await loadItemWithConnection(itemId);
  if (!row) throw new HttpError(404, "Item not found");
  return row;
}

export type LicenceDecision = "verified_public_domain" | "verified_licensed" | "rejected" | "unverified";

/** The admin's licence decision, with their evidence. Rejecting or un-verifying switches playback off. */
export async function setLicence(itemId: number, decision: LicenceDecision, note: string, admin: string) {
  const row = await load(itemId);
  if (decision.startsWith("verified") && note.trim().length < 10) throw new HttpError(400, "Write down the evidence (at least a sentence): licence link, rights holder, or the research that shows it's public domain");
  const evidence = { ...row.item.licenceEvidence, adminNote: note.trim(), verifiedBy: admin, verifiedAt: new Date().toISOString() };
  const playbackEnabled = decision.startsWith("verified") ? row.item.playbackEnabled : false;
  await getDb().update(sourceItems).set({ licenceStatus: decision, licenceEvidence: evidence, playbackEnabled }).where(eq(sourceItems.id, itemId));
  await audit("source_licence_set", { itemId, connectionId: row.conn.id, decision, note: note.trim() });
  if (row.item.playbackEnabled && !playbackEnabled) invalidateTitle();
  return { licenceStatus: decision, playbackEnabled };
}

/** Video files the admin can choose from (asks the source now). */
export async function itemFiles(itemId: number) {
  const row = await load(itemId);
  let fresh;
  try {
    fresh = await freshItem(row);
  } catch (err) {
    throw new HttpError(502, `The source didn't answer: ${describeError(err)}`);
  }
  if (!fresh) throw new HttpError(404, "The item is no longer on the source");
  return { files: (fresh.metadata.files as unknown[] | undefined) ?? [], playTarget: row.item.playTarget };
}

/** Switch visitor playback on or off. On requires every other condition to hold already. */
export async function setPlayback(itemId: number, enabled: boolean, playTarget?: string | null) {
  const row = await load(itemId);
  const p = provider(row.conn.provider);
  if (enabled) {
    const state = playbackState(row.item, row.conn, p.capabilities.playback && !!p.playback, { ignoreToggle: true });
    if (!state.playbackAuthorized) throw new HttpError(409, state.reasons.join(" "));
    const fresh = await freshItem(row).catch((err) => {
      throw new HttpError(502, `The source didn't answer: ${describeError(err)}`);
    });
    if (!fresh) throw new HttpError(409, "The item is no longer on the source");
    const files = (fresh.metadata.files as { name: string }[] | undefined) ?? [];
    const target = playTarget ?? row.item.playTarget ?? (files.length === 1 ? files[0].name : null);
    if (files.length && (!target || !files.some((f) => f.name === target))) throw new HttpError(400, "Choose which video file to play");
    await getDb().update(sourceItems).set({ playbackEnabled: true, playTarget: target, metadata: fresh.metadata, hasMedia: fresh.hasMedia, mediaInfo: fresh.mediaInfo ?? null }).where(eq(sourceItems.id, itemId));
    if (!row.item.catalogEntryId) {
      await audit("source_playback_enabled", { itemId, connectionId: row.conn.id, playTarget: target, unmatched: true });
      invalidateTitle();
      return { playbackEnabled: true, warning: "Playback is on, but the item isn't matched to a TMDB title yet, so no Watch button shows on the site until it is." };
    }
  } else {
    await getDb().update(sourceItems).set({ playbackEnabled: false }).where(eq(sourceItems.id, itemId));
  }
  await audit(enabled ? "source_playback_enabled" : "source_playback_disabled", { itemId, connectionId: row.conn.id });
  invalidateTitle();
  return { playbackEnabled: enabled };
}
