import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { invalidateTitle } from "@/lib/catalog";
import { HttpError } from "@/lib/http";
import { log } from "@/lib/log";
import { contextFor, describeError } from "../connections";
import type { PlaybackGrant, SourceItemInput } from "../core/types";
import { provider } from "../registry";
import { playbackState } from "./state";

const { sourceItems, sourceConnections } = schema;
const GRANT_TTL_MS = 30 * 60 * 1000;

export async function loadItemWithConnection(itemId: number) {
  const [row] = await getDb()
    .select({ item: sourceItems, conn: sourceConnections })
    .from(sourceItems)
    .innerJoin(sourceConnections, eq(sourceConnections.id, sourceItems.connectionId))
    .where(eq(sourceItems.id, itemId))
    .limit(1);
  return row ?? null;
}

type Row = NonNullable<Awaited<ReturnType<typeof loadItemWithConnection>>>;

/** Asks the source about the item right now. Null when the item is gone. Marks it removed if so. */
export async function freshItem(row: Row): Promise<SourceItemInput | null> {
  const p = provider(row.conn.provider);
  if (!p.getItem) return null;
  const fresh = await p.getItem(contextFor(row.conn), row.item.externalId);
  if (!fresh) {
    await getDb().update(sourceItems).set({ removedAt: new Date(), playbackEnabled: false }).where(eq(sourceItems.id, row.item.id));
    invalidateTitle();
    log.warn("source_item_gone", { itemId: row.item.id, provider: row.conn.provider });
  }
  return fresh;
}

/**
 * Issues a playback grant for a visitor. Re-checks every fact from the database, then asks the source
 * whether the item still exists with the same licence statement. Anything off → 404 and playback stops.
 */
export async function issueSourcePlayback(itemId: number): Promise<PlaybackGrant & { issuedAt: number; expiresAt: number }> {
  const row = await loadItemWithConnection(itemId);
  if (!row) throw new HttpError(404, "Not available");
  const p = provider(row.conn.provider);
  const state = playbackState(row.item, row.conn, p.capabilities.playback && !!p.playback);
  if (!state.playbackAuthorized) throw new HttpError(404, "Not available");

  let fresh: SourceItemInput | null;
  try {
    fresh = await freshItem(row);
  } catch (err) {
    log.warn("source_playback_check_failed", { itemId, error: describeError(err) });
    throw new HttpError(503, "The source isn't answering right now. Try again shortly.");
  }
  if (!fresh) throw new HttpError(404, "Not available");
  const stored = row.item.licenceEvidence.sourceLicence ?? null;
  const now = fresh.licence?.sourceLicence ?? null;
  if (fresh.licence && stored !== now) {
    await getDb().update(sourceItems).set({ licenceStatus: "unverified", playbackEnabled: false, licenceEvidence: { ...row.item.licenceEvidence, ...fresh.licence } }).where(and(eq(sourceItems.id, itemId)));
    invalidateTitle();
    log.warn("source_licence_changed", { itemId, from: stored, to: now });
    throw new HttpError(404, "Not available");
  }
  const grant = await p.playback!(contextFor(row.conn), fresh, row.item.playTarget);
  const issuedAt = Date.now();
  return { ...grant, issuedAt, expiresAt: grant.expiresAt ?? issuedAt + GRANT_TTL_MS };
}
