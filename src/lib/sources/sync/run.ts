import "server-only";
import { and, desc, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { SyncCounts } from "@/db/schema";
import { audit } from "@/lib/audit";
import { invalidateTitle } from "@/lib/catalog";
import { HttpError } from "@/lib/http";
import { log } from "@/lib/log";
import { autoApprove } from "../auto-approve";
import { matchPending } from "../catalog/entries";
import { contextFor, describeError, getConnection } from "../connections";
import { SourceAuthError, type SourceItemInput } from "../core/types";
import { provider } from "../registry";

const { sourceItems, syncRuns, syncFailures, sourceConnections } = schema;
const STUCK_MS = 10 * 60 * 1000;

const emptyCounts = (): SyncCounts => ({ seen: 0, added: 0, updated: 0, removed: 0, failed: 0, matched: 0 });

/** Insert-or-update one page of items. Admin decisions (licence verification, playback, chosen file, rejected matches) survive. */
async function upsertPage(connectionId: number, runId: number, items: SourceItemInput[]) {
  if (!items.length) return { added: 0, updated: 0 };
  // A page can repeat an id (e.g. an item in two libraries); keep the last.
  const unique = [...new Map(items.map((i) => [i.externalId, i])).values()];
  const rows = unique.map((i) => ({
    connectionId,
    externalId: i.externalId,
    kind: i.kind,
    parentExternalId: i.parentExternalId ?? null,
    title: i.title.slice(0, 500),
    year: i.year && Number.isFinite(i.year) ? i.year : null,
    seasonNumber: i.seasonNumber ?? null,
    episodeNumber: i.episodeNumber ?? null,
    externalIds: i.externalIds,
    metadata: i.metadata,
    mediaInfo: i.mediaInfo ?? null,
    hasMetadata: true,
    hasMedia: i.hasMedia,
    monitored: i.monitored ?? null,
    licenceStatus: i.licence && i.licence.hint !== "none" ? ("unverified" as const) : ("unknown" as const),
    licenceEvidence: i.licence ?? {},
    lastSeenRunId: runId,
    removedAt: null,
  }));
  const ex = (c: string) => sql.raw(`excluded.${c}`);
  const cur = (c: string) => sql.raw(`source_items.${c}`);
  // The source's own licence statement changed → any earlier verification no longer applies.
  const licenceChanged = sql`(${ex("licence_evidence")} ? 'sourceLicence' and ${cur("licence_evidence")}->>'sourceLicence' is distinct from ${ex("licence_evidence")}->>'sourceLicence')`;
  const idsChanged = sql`(${cur("external_ids")} is distinct from ${ex("external_ids")} and ${cur("match_status")} not in ('rejected', 'confirmed'))`;
  const r = await getDb()
    .insert(sourceItems)
    .values(rows)
    .onConflictDoUpdate({
      target: [sourceItems.connectionId, sourceItems.externalId],
      set: {
        kind: ex("kind"),
        parentExternalId: ex("parent_external_id"),
        title: ex("title"),
        year: ex("year"),
        seasonNumber: ex("season_number"),
        episodeNumber: ex("episode_number"),
        externalIds: ex("external_ids"),
        metadata: ex("metadata"),
        mediaInfo: ex("media_info"),
        hasMedia: ex("has_media"),
        monitored: ex("monitored"),
        lastSeenRunId: ex("last_seen_run_id"),
        removedAt: sql`null`,
        licenceEvidence: sql`${cur("licence_evidence")} || ${ex("licence_evidence")}`,
        licenceStatus: sql`case when ${licenceChanged} then ${ex("licence_status")} when ${cur("licence_status")} = 'unknown' then ${ex("licence_status")} else ${cur("licence_status")} end`,
        playbackEnabled: sql`case when ${licenceChanged} then false else ${cur("playback_enabled")} end`,
        matchStatus: sql`case when ${idsChanged} and ${cur("kind")} in ('movie','series') then 'unmatched'::source_match_status else ${cur("match_status")} end`,
        matchCandidates: sql`case when ${idsChanged} then null else ${cur("match_candidates")} end`,
        catalogEntryId: sql`case when ${idsChanged} and ${cur("kind")} in ('movie','series') then null else ${cur("catalog_entry_id")} end`,
      },
    })
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  const added = r.filter((x) => x.inserted).length;
  return { added, updated: r.length - added };
}

/**
 * One sync run for one connection. Pages through the provider until done or the time budget runs out;
 * an unfinished pass resumes from its cursor on the next run. Items not seen during a complete pass are
 * marked removed (and lose playback). Then matching runs with whatever time is left.
 */
export async function runSync(connectionId: number, trigger: "manual" | "scheduled", budgetMs = 240_000) {
  const started = Date.now();
  const deadline = started + budgetMs;
  const db = getDb();
  const conn = await getConnection(connectionId);
  if (!conn.enabled) throw new HttpError(409, "The connection is disabled");
  if (!conn.credentialsEnc && conn.provider !== "internet_archive") throw new HttpError(409, "The connection has no credentials");
  if (conn.provider === "plex" && !conn.baseUrl) throw new HttpError(409, "Finish Plex sign-in and choose a server first");

  const [running] = await db
    .select({ id: syncRuns.id })
    .from(syncRuns)
    .where(and(eq(syncRuns.connectionId, connectionId), eq(syncRuns.status, "running"), gt(syncRuns.startedAt, new Date(started - STUCK_MS))))
    .limit(1);
  if (running) throw new HttpError(409, "A sync for this connection is already running");
  // Runs left "running" by a crashed function are closed out.
  await db.update(syncRuns).set({ status: "failed", error: "Interrupted", finishedAt: new Date() }).where(and(eq(syncRuns.connectionId, connectionId), eq(syncRuns.status, "running")));

  const [prev] = await db.select().from(syncRuns).where(eq(syncRuns.connectionId, connectionId)).orderBy(desc(syncRuns.id)).limit(1);
  const resume = prev?.status === "partial" && prev.cursor ? prev : null;
  const [run] = await db.insert(syncRuns).values({ connectionId, trigger, cursor: resume?.cursor ?? null, passStartedRunId: resume?.passStartedRunId ?? null }).returning();
  const passStart = resume?.passStartedRunId ?? run.id;
  if (!resume) await db.update(syncRuns).set({ passStartedRunId: run.id }).where(eq(syncRuns.id, run.id));

  const p = provider(conn.provider);
  const ctx = contextFor(conn);
  const counts = emptyCounts();
  let cursor = resume?.cursor ?? null;
  let finishedPass = false;

  const fail = async (stage: string, error: string, externalId?: string) => {
    counts.failed++;
    await db.insert(syncFailures).values({ syncRunId: run.id, stage, error: error.slice(0, 1000), externalId: externalId ?? null });
  };

  try {
    for (;;) {
      const page = await p.listItems(ctx, cursor);
      counts.seen += page.items.length;
      try {
        const r = await upsertPage(connectionId, run.id, page.items);
        counts.added += r.added;
        counts.updated += r.updated;
      } catch (err) {
        // One bad page shouldn't lose the rest; store items one by one to find the culprit.
        for (const item of page.items) {
          try {
            const r = await upsertPage(connectionId, run.id, [item]);
            counts.added += r.added;
            counts.updated += r.updated;
          } catch (e) {
            await fail("store", describeError(e), item.externalId);
          }
        }
        log.warn("source_sync_page_retry", { connectionId, error: describeError(err) });
      }
      cursor = page.next ?? null;
      await db.update(syncRuns).set({ cursor, counts }).where(eq(syncRuns.id, run.id));
      if (!cursor) {
        finishedPass = true;
        break;
      }
      if (Date.now() > deadline - 20_000) break;
    }

    if (finishedPass) {
      const [{ alive }] = await db.select({ alive: sql<number>`count(*)::int` }).from(sourceItems).where(and(eq(sourceItems.connectionId, connectionId), isNull(sourceItems.removedAt)));
      const unseenWhere = and(eq(sourceItems.connectionId, connectionId), isNull(sourceItems.removedAt), or(isNull(sourceItems.lastSeenRunId), lt(sourceItems.lastSeenRunId, passStart)));
      const [{ unseen }] = await db.select({ unseen: sql<number>`count(*)::int` }).from(sourceItems).where(unseenWhere);
      if (unseen > 0 && unseen === alive && counts.seen === 0) {
        // The source suddenly reports nothing at all: far more likely a permissions or library change than a real wipe.
        await fail("remove", `The source returned no items, so ${unseen} existing items were kept. Check the connection's library access, then sync again.`);
      } else if (unseen > 0 && p.getItem) {
        // A listing can silently miss items (flaky search APIs), so each missing item is confirmed with the
        // source's own item API before it is removed. Unchecked ones wait for the next pass.
        const missing = await db.select({ id: sourceItems.id, externalId: sourceItems.externalId }).from(sourceItems).where(unseenWhere).limit(200);
        for (const m of missing) {
          if (Date.now() > deadline - 15_000) break;
          try {
            const fresh = await p.getItem(ctx, m.externalId);
            if (fresh) await upsertPage(connectionId, run.id, [fresh]);
            else {
              await db.update(sourceItems).set({ removedAt: new Date(), playbackEnabled: false }).where(eq(sourceItems.id, m.id));
              counts.removed++;
            }
          } catch (err) {
            if (err instanceof SourceAuthError) throw err;
            await fail("remove", `Couldn't confirm whether it still exists: ${describeError(err)}`, m.externalId);
          }
        }
      } else if (unseen > 0) {
        const removed = await db.update(sourceItems).set({ removedAt: new Date(), playbackEnabled: false }).where(unseenWhere).returning({ id: sourceItems.id });
        counts.removed = removed.length;
      }
    }

    // Auto-approval first: it is what makes films playable; TMDB title matching only adds suggestions.
    const approved = conn.settings.autoApprove ? await autoApprove(connectionId, Math.max(deadline, Date.now() + 30_000)) : null;
    const m = await matchPending(connectionId, Math.max(deadline, Date.now() + 15_000));
    counts.matched = m.matched;

    const status = finishedPass ? "completed" : "partial";
    await db.update(syncRuns).set({ status, counts, cursor: finishedPass ? null : cursor, finishedAt: new Date() }).where(eq(syncRuns.id, run.id));
    await db.update(sourceConnections).set({ lastSyncedAt: new Date(), status: "ok", lastError: null }).where(eq(sourceConnections.id, connectionId));
    if (counts.removed) invalidateTitle(); // a removed item may have been behind a Watch button
    await audit("source_sync_finished", { connectionId, runId: run.id, status, counts, trigger });
    return { runId: run.id, status, counts, match: m, approved };
  } catch (err) {
    const message = describeError(err);
    const authFailed = err instanceof SourceAuthError;
    // Keep the cursor after partial progress so the next run resumes instead of starting the pass again.
    const resumable = !authFailed && !!cursor && !finishedPass;
    await db.update(syncRuns).set({ status: resumable ? "partial" : "failed", counts, cursor: resumable ? cursor : null, error: message, finishedAt: new Date() }).where(eq(syncRuns.id, run.id));
    await db.update(sourceConnections).set({ status: authFailed ? "auth_expired" : "error", lastError: message }).where(eq(sourceConnections.id, connectionId));
    await fail("fetch", message);
    await audit("source_sync_failed", { connectionId, runId: run.id, error: message });
    log.warn("source_sync_failed", { connectionId, error: message });
    return { runId: run.id, status: resumable ? ("partial" as const) : ("failed" as const), counts, error: message };
  }
}
