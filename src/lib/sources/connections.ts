import "server-only";
import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { audit } from "@/lib/audit";
import { env } from "@/lib/env";
import { HttpError } from "@/lib/http";
import { errMessage, log } from "@/lib/log";
import { hit } from "@/lib/rate-limit";
import { makeHttp } from "./core/http";
import { normaliseServerUrl } from "./core/net-guard";
import { SourceHttpError } from "./core/safe-fetch";
import { decryptJson, encryptJson } from "./core/secrets";
import { SourceAuthError, type ProviderContext, type ProviderId } from "./core/types";
import { createPin, checkPin, listServers, type PlexCredentials, type PlexSettings } from "./providers/plex";
import { provider } from "./registry";

const { sourceConnections } = schema;
export type ConnectionRow = typeof sourceConnections.$inferSelect;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Private/LAN hosts are allowed only when explicitly enabled AND not in production. */
export function urlPolicy() {
  return { allowPrivate: process.env.NODE_ENV !== "production" && env().SOURCES_ALLOW_PRIVATE_HOSTS === "true" };
}

/** normaliseServerUrl with its message turned into a 400 for the admin. */
function checkedUrl(input: string) {
  try {
    return normaliseServerUrl(input, urlPolicy());
  } catch (err) {
    throw new HttpError(400, errMessage(err));
  }
}

function key() {
  const k = env().SOURCES_ENCRYPTION_KEY;
  if (!k) throw new HttpError(503, "Set SOURCES_ENCRYPTION_KEY (openssl rand -hex 32) before adding media sources");
  return k;
}

/** Per-connection outbound limit, shared across server instances. Waits for the next window when exceeded. */
function throttle(connectionId: number) {
  return async () => {
    for (let i = 0; i < 3; i++) {
      if (await hit(`source:${connectionId}`, env().SOURCES_RATE_LIMIT_PER_MINUTE)) return;
      await sleep(60_000 - (Date.now() % 60_000) + 50);
    }
    throw new SourceHttpError("Rate limit for this connection reached", 429, "http");
  };
}

export function httpFor(connectionId: number) {
  return makeHttp(urlPolicy(), throttle(connectionId));
}

export function contextFor(row: ConnectionRow): ProviderContext {
  const credentials = row.credentialsEnc ? decryptJson(row.credentialsEnc, key()) : null;
  return { http: httpFor(row.id), baseUrl: row.baseUrl, credentials, settings: row.settings, connectionId: row.id };
}

export async function getConnection(id: number) {
  const [row] = await getDb().select().from(sourceConnections).where(eq(sourceConnections.id, id)).limit(1);
  if (!row) throw new HttpError(404, "Connection not found");
  return row;
}

/** The connection as the admin UI may see it: no credentials, only whether they are set. */
export function publicConnection(row: ConnectionRow) {
  const { credentialsEnc, ...rest } = row;
  const p = provider(row.provider);
  return { ...rest, hasCredentials: !!credentialsEnc, label: p.label, capabilities: p.capabilities };
}

/** Readable message for an error from a provider call. Never includes URLs with tokens or the credentials. */
export function describeError(err: unknown) {
  if (err instanceof SourceAuthError) return err.message;
  if (err instanceof SourceHttpError) return err.message;
  if (err instanceof HttpError) return err.message;
  return errMessage(err).slice(0, 300);
}

export async function createConnection(input: { provider: ProviderId; name: string; baseUrl?: string; fields: Record<string, string> }) {
  const p = provider(input.provider);
  key(); // fail early without an encryption key
  const baseUrl = p.needsBaseUrl ? checkedUrl(input.baseUrl ?? "") : null;
  const db = getDb();
  const [row] = await db.insert(sourceConnections).values({ provider: input.provider, name: input.name, baseUrl, status: "pending" }).returning();
  try {
    if (input.provider === "plex") {
      // Plex: start the official PIN sign-in. The admin approves on plex.tv; we never see their password.
      const clientId = randomUUID();
      const pin = await createPin(httpFor(row.id), clientId);
      const credentials: PlexCredentials = { clientId };
      await db.update(sourceConnections).set({ credentialsEnc: encryptJson(credentials, key()), settings: { pinId: pin.pinId } satisfies PlexSettings }).where(eq(sourceConnections.id, row.id));
      await audit("source_connection_created", { connectionId: row.id, provider: input.provider, name: input.name });
      return { connection: publicConnection(await getConnection(row.id)), plexAuthUrl: pin.authUrl };
    }
    const r = await p.connect!(httpFor(row.id), baseUrl, input.fields, row.id);
    await db.update(sourceConnections).set({ credentialsEnc: r.credentials === null ? null : encryptJson(r.credentials, key()), settings: r.settings ?? {} }).where(eq(sourceConnections.id, row.id));
  } catch (err) {
    await db.delete(sourceConnections).where(eq(sourceConnections.id, row.id));
    throw new HttpError(400, `Could not connect: ${describeError(err)}`);
  }
  const tested = await testConnection(row.id);
  if (tested.status !== "ok") {
    // Don't keep a connection that has never worked (wrong key, wrong app, unreachable).
    await db.delete(sourceConnections).where(eq(sourceConnections.id, row.id));
    throw new HttpError(400, `Could not connect: ${tested.lastError ?? tested.status}`);
  }
  await audit("source_connection_created", { connectionId: row.id, provider: input.provider, name: input.name, baseUrl });
  return { connection: tested };
}

/** Replace credentials (e.g. after they expired). Same rules as creating. */
export async function updateCredentials(id: number, fields: Record<string, string>) {
  const row = await getConnection(id);
  const p = provider(row.provider);
  if (!p.connect || row.provider === "plex") throw new HttpError(400, "This source signs in differently");
  let r;
  try {
    r = await p.connect(httpFor(id), row.baseUrl, fields, id);
  } catch (err) {
    throw new HttpError(400, `Could not connect: ${describeError(err)}`);
  }
  await getDb().update(sourceConnections).set({ credentialsEnc: encryptJson(r.credentials, key()), settings: { ...row.settings, ...r.settings } }).where(eq(sourceConnections.id, id));
  await audit("source_credentials_rotated", { connectionId: id });
  return testConnection(id);
}

/** Checks reachability and credentials, and records the result on the connection. */
export async function testConnection(id: number) {
  const row = await getConnection(id);
  const db = getDb();
  const p = provider(row.provider);
  let status: ConnectionRow["status"];
  let lastError: string | null = null;
  let statusDetail: unknown = null;
  try {
    const r = await p.test(contextFor(row));
    status = row.enabled ? "ok" : "disabled";
    statusDetail = r.detail;
  } catch (err) {
    status = err instanceof SourceAuthError ? "auth_expired" : row.provider === "plex" && !row.baseUrl ? "pending" : "error";
    lastError = describeError(err);
    log.warn("source_test_failed", { connectionId: id, provider: row.provider, error: lastError });
  }
  const [updated] = await db.update(sourceConnections).set({ status, lastError, statusDetail, lastCheckedAt: new Date() }).where(eq(sourceConnections.id, id)).returning();
  await audit("source_connection_tested", { connectionId: id, status, error: lastError });
  return publicConnection(updated);
}

/** Plex step 2: poll the PIN. Returns the account's reachable servers once approved. */
export async function plexPoll(id: number) {
  const row = await getConnection(id);
  if (row.provider !== "plex") throw new HttpError(400, "Not a Plex connection");
  const creds = decryptJson<PlexCredentials>(row.credentialsEnc!, key());
  const settings = row.settings as PlexSettings;
  const http = httpFor(id);
  if (!creds.accountToken) {
    if (!settings.pinId) throw new HttpError(400, "Start the Plex sign-in again");
    const token = await checkPin(http, creds.clientId, settings.pinId);
    if (!token) return { approved: false as const };
    creds.accountToken = token;
    await getDb().update(sourceConnections).set({ credentialsEnc: encryptJson(creds, key()) }).where(eq(sourceConnections.id, id));
    await audit("source_plex_signed_in", { connectionId: id });
  }
  const { servers } = await listServers(http, creds.clientId, creds.accountToken);
  return { approved: true as const, servers }; // names and addresses only; tokens stay on the server
}

/** Plex: start sign-in again (the PIN expired, or a different account is wanted). */
export async function plexRestart(id: number) {
  const row = await getConnection(id);
  if (row.provider !== "plex") throw new HttpError(400, "Not a Plex connection");
  const clientId = row.credentialsEnc ? decryptJson<PlexCredentials>(row.credentialsEnc, key()).clientId : randomUUID();
  const pin = await createPin(httpFor(id), clientId);
  await getDb()
    .update(sourceConnections)
    .set({ credentialsEnc: encryptJson({ clientId } satisfies PlexCredentials, key()), settings: { ...(row.settings as PlexSettings), pinId: pin.pinId }, status: "pending", baseUrl: null })
    .where(eq(sourceConnections.id, id));
  await audit("source_plex_signin_restarted", { connectionId: id });
  return { authUrl: pin.authUrl };
}

/** Plex step 3: choose a server and address. The server token is taken from plex.tv, never from the browser. */
export async function plexChooseServer(id: number, serverId: string, uri: string) {
  const row = await getConnection(id);
  const creds = decryptJson<PlexCredentials>(row.credentialsEnc!, key());
  if (!creds.accountToken) throw new HttpError(400, "Sign in to Plex first");
  const { raw, servers } = await listServers(httpFor(id), creds.clientId, creds.accountToken);
  const server = servers.find((s) => s.clientIdentifier === serverId);
  const conn = server?.connections.find((c) => c.uri === uri);
  const token = raw.find((r) => r.clientIdentifier === serverId)?.accessToken;
  if (!server || !conn || !token) throw new HttpError(400, "That server or address isn't available to this Plex account");
  const baseUrl = checkedUrl(conn.uri);
  await getDb()
    .update(sourceConnections)
    .set({ baseUrl, credentialsEnc: encryptJson({ ...creds, serverToken: token }, key()), settings: { ...(row.settings as PlexSettings), pinId: undefined, serverId, serverName: server.name } })
    .where(eq(sourceConnections.id, id));
  await audit("source_plex_server_chosen", { connectionId: id, serverId, serverName: server.name });
  return testConnection(id);
}

export async function setEnabled(id: number, enabled: boolean) {
  const row = await getConnection(id);
  await getDb()
    .update(sourceConnections)
    .set({ enabled, status: enabled ? (row.status === "disabled" ? "ok" : row.status) : "disabled" })
    .where(eq(sourceConnections.id, id));
  await audit(enabled ? "source_connection_enabled" : "source_connection_disabled", { connectionId: id });
  return enabled ? testConnection(id) : publicConnection(await getConnection(id));
}

export async function updateSettings(id: number, patch: Record<string, unknown>) {
  const row = await getConnection(id);
  const [u] = await getDb().update(sourceConnections).set({ settings: { ...row.settings, ...patch } }).where(eq(sourceConnections.id, id)).returning();
  await audit("source_settings_changed", { connectionId: id, keys: Object.keys(patch) });
  return publicConnection(u);
}

/** Disconnect: deletes the connection, its stored credentials and every item it contributed. */
export async function deleteConnection(id: number) {
  const row = await getConnection(id);
  await getDb().delete(sourceConnections).where(eq(sourceConnections.id, id));
  await audit("source_connection_deleted", { connectionId: id, provider: row.provider, name: row.name });
}

export async function listConnections() {
  const rows = await getDb().select().from(sourceConnections).orderBy(desc(sourceConnections.createdAt));
  return rows.map(publicConnection);
}
