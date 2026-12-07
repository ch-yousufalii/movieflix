import type { Http, Provider } from "../../core/types";
import { PLEX_TYPE, plexToItem, usableServers, type PlexMeta, type PlexResource } from "./parse";

export const PLEX_TV = "https://plex.tv";
export type PlexCredentials = { clientId: string; accountToken?: string; serverToken?: string };
export type PlexSettings = { pinId?: number; serverId?: string; serverName?: string; sectionKeys?: string[] };

const PAGE = 200;
const product = (clientId: string) => ({ "X-Plex-Product": "MovieFlix", "X-Plex-Client-Identifier": clientId, "X-Plex-Version": "1.0.0" });
const serverHeaders = (c: PlexCredentials) => ({ ...product(c.clientId), "X-Plex-Token": c.serverToken ?? "" });

// ── Official plex.tv PIN sign-in (https://forums.plex.tv/t/authenticating-with-plex/609370) ──

export async function createPin(http: Http, clientId: string) {
  const r = await http.json<{ id: number; code: string }>(`${PLEX_TV}/api/v2/pins?strong=true`, { method: "POST", headers: product(clientId) });
  const authUrl = `https://app.plex.tv/auth#?${new URLSearchParams({ clientID: clientId, code: r.code, "context[device][product]": "MovieFlix" })}`;
  return { pinId: r.id, authUrl };
}

/** Null until the admin has approved the PIN on plex.tv. */
export async function checkPin(http: Http, clientId: string, pinId: number) {
  const r = await http.json<{ authToken?: string | null }>(`${PLEX_TV}/api/v2/pins/${pinId}`, { headers: product(clientId) });
  return r.authToken || null;
}

export async function listServers(http: Http, clientId: string, accountToken: string) {
  const r = await http.json<PlexResource[]>(`${PLEX_TV}/api/v2/resources?includeHttps=1&includeRelay=1`, { headers: { ...product(clientId), "X-Plex-Token": accountToken } });
  return { servers: usableServers(r ?? []), raw: r ?? [] };
}

type Section = { key: string; title: string; type: string };
async function sections(http: Http, baseUrl: string, c: PlexCredentials) {
  const r = await http.json<{ MediaContainer: { Directory?: Section[] } }>(`${baseUrl}/library/sections`, { headers: serverHeaders(c) });
  return (r.MediaContainer.Directory ?? []).filter((d) => d.type === "movie" || d.type === "show");
}

/** Walk order inside a show library: shows, then seasons, then episodes. */
const PASSES: Record<string, number[]> = { movie: [PLEX_TYPE.movie], show: [PLEX_TYPE.show, PLEX_TYPE.season, PLEX_TYPE.episode] };
type Cursor = { sec: number; pass: number; start: number };

/** Source C: a Plex Media Server, signed in through plex.tv. */
export const plex: Provider<PlexCredentials, PlexSettings> = {
  id: "plex",
  label: "Plex",
  capabilities: { media: true, playback: false, tv: true },
  needsBaseUrl: false, // chosen from the account's servers after sign-in
  fields: [],

  async test(ctx) {
    if (!ctx.credentials.serverToken || !ctx.baseUrl) throw new Error("Finish Plex sign-in and choose a server first");
    const id = await ctx.http.json<{ MediaContainer: { machineIdentifier?: string; version?: string } }>(`${ctx.baseUrl}/identity`, { headers: serverHeaders(ctx.credentials) });
    if (ctx.settings.serverId && id.MediaContainer.machineIdentifier !== ctx.settings.serverId) throw new Error("That address now answers as a different Plex server");
    const libs = await sections(ctx.http, ctx.baseUrl, ctx.credentials);
    return { ok: true, detail: { server: ctx.settings.serverName, version: id.MediaContainer.version, libraries: libs.map((l) => ({ id: l.key, name: l.title, type: l.type })) } };
  },

  async listItems(ctx, cursor) {
    const all = await sections(ctx.http, ctx.baseUrl!, ctx.credentials);
    const libs = ctx.settings.sectionKeys?.length ? all.filter((s) => ctx.settings.sectionKeys!.includes(s.key)) : all;
    const c: Cursor = cursor ? JSON.parse(cursor) : { sec: 0, pass: 0, start: 0 };
    const sec = libs[c.sec];
    if (!sec) return { items: [], next: null };
    const type = PASSES[sec.type][c.pass];
    const params = new URLSearchParams({ type: String(type), includeGuids: "1", "X-Plex-Container-Start": String(c.start), "X-Plex-Container-Size": String(PAGE) });
    const r = await ctx.http.json<{ MediaContainer: { totalSize?: number; size?: number; Metadata?: PlexMeta[] } }>(`${ctx.baseUrl}/library/sections/${encodeURIComponent(sec.key)}/all?${params}`, { headers: serverHeaders(ctx.credentials) });
    const got = r.MediaContainer.Metadata ?? [];
    const items = got.map(plexToItem).filter((x) => x !== null);
    const total = r.MediaContainer.totalSize ?? c.start + got.length;
    let next: Cursor | null = null;
    if (got.length && c.start + got.length < total) next = { ...c, start: c.start + got.length };
    else if (c.pass + 1 < PASSES[sec.type].length) next = { sec: c.sec, pass: c.pass + 1, start: 0 };
    else if (c.sec + 1 < libs.length) next = { sec: c.sec + 1, pass: 0, start: 0 };
    return { items, next: next ? JSON.stringify(next) : null };
  },

  async getItem(ctx, externalId) {
    if (!/^\d+$/.test(externalId)) return null;
    try {
      const r = await ctx.http.json<{ MediaContainer: { Metadata?: PlexMeta[] } }>(`${ctx.baseUrl}/library/metadata/${externalId}?includeGuids=1`, { headers: serverHeaders(ctx.credentials) });
      const m = r.MediaContainer.Metadata?.[0];
      return m ? plexToItem(m) : null;
    } catch (e) {
      if ((e as { status?: number }).status === 404) return null;
      throw e;
    }
  },

  // Visitor playback is off: Plex's terms are for personal, non-commercial use, and a stream URL carries the token.
  openUrl: (ctx, item) =>
    ctx.settings.serverId ? `https://app.plex.tv/desktop/#!/server/${ctx.settings.serverId}/details?key=${encodeURIComponent(`/library/metadata/${item.externalId}`)}` : null,
};
