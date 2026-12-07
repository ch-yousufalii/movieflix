import type { Http, Provider } from "../../core/types";
import { jfToItem, type JfItem } from "./parse";

export type JellyfinCredentials = { token: string; userId: string | null };
export type JellyfinSettings = { libraryIds?: string[]; serverName?: string };

const PAGE = 200;
const FIELDS = "ProviderIds,Overview,Genres,MediaSources,ParentId,PremiereDate";

function authHeader(connectionId: number, token?: string) {
  const parts = [`Client="MovieFlix"`, `Device="MovieFlix server"`, `DeviceId="movieflix-${connectionId}"`, `Version="1.0.0"`];
  if (token) parts.push(`Token="${token}"`);
  return { Authorization: `MediaBrowser ${parts.join(", ")}` };
}

type Cursor = { l: number; s: number };

/** Source B: a Jellyfin server the admin owns or is authorised to use. */
export const jellyfin: Provider<JellyfinCredentials, JellyfinSettings> = {
  id: "jellyfin",
  label: "Jellyfin",
  capabilities: { media: true, playback: false, tv: true },
  needsBaseUrl: true,
  fields: [
    { name: "username", label: "Username", optional: true, help: "Sign in as a Jellyfin user (the password is exchanged for a token and not stored)…" },
    { name: "password", label: "Password", secret: true, optional: true },
    { name: "apiKey", label: "…or an API key", secret: true, optional: true, help: "Dashboard → API Keys. Use either a user sign-in or an API key." },
    { name: "libraryIds", label: "Library ids (comma separated)", optional: true, help: "Leave empty to read every library the account can see." },
  ],

  async connect(http: Http, baseUrl, input, connectionId) {
    const libraryIds = input.libraryIds?.split(",").map((s) => s.trim()).filter(Boolean);
    const settings = libraryIds?.length ? { libraryIds } : {};
    if (input.apiKey?.trim()) return { credentials: { token: input.apiKey.trim(), userId: null }, settings };
    if (!input.username?.trim()) throw new Error("Enter a username and password, or an API key");
    const r = await http.json<{ AccessToken: string; User: { Id: string } }>(`${baseUrl}/Users/AuthenticateByName`, {
      method: "POST",
      headers: authHeader(connectionId),
      body: { Username: input.username.trim(), Pw: input.password ?? "" },
    });
    if (!r?.AccessToken) throw new Error("Jellyfin did not return an access token");
    return { credentials: { token: r.AccessToken, userId: r.User?.Id ?? null }, settings };
  },

  async test(ctx) {
    const h = authHeader(ctx.connectionId, ctx.credentials.token);
    const info = await ctx.http.json<{ ServerName?: string; Version?: string; Id?: string }>(`${ctx.baseUrl}/System/Info`, { headers: h });
    const libs = await libraries(ctx.http, ctx.baseUrl!, h, ctx.credentials.userId);
    return { ok: true, detail: { serverName: info.ServerName, version: info.Version, libraries: libs } };
  },

  async listItems(ctx, cursor) {
    const h = authHeader(ctx.connectionId, ctx.credentials.token);
    const libs = ctx.settings.libraryIds?.length ? ctx.settings.libraryIds : [null];
    const c: Cursor = cursor ? JSON.parse(cursor) : { l: 0, s: 0 };
    const params = new URLSearchParams({
      Recursive: "true",
      IncludeItemTypes: "Movie,Series,Season,Episode",
      Fields: FIELDS,
      StartIndex: String(c.s),
      Limit: String(PAGE),
      EnableImages: "false",
      EnableTotalRecordCount: "true",
      SortBy: "SortName",
    });
    if (ctx.credentials.userId) params.set("userId", ctx.credentials.userId);
    const lib = libs[c.l];
    if (lib) params.set("ParentId", lib);
    const r = await ctx.http.json<{ Items: JfItem[]; TotalRecordCount: number }>(`${ctx.baseUrl}/Items?${params}`, { headers: h });
    const items = (r.Items ?? []).map(jfToItem).filter((x) => x !== null);
    const nextStart = c.s + (r.Items?.length ?? 0);
    let next: Cursor | null = null;
    if (r.Items?.length && nextStart < r.TotalRecordCount) next = { l: c.l, s: nextStart };
    else if (c.l + 1 < libs.length) next = { l: c.l + 1, s: 0 };
    return { items, next: next ? JSON.stringify(next) : null };
  },

  async getItem(ctx, externalId) {
    const h = authHeader(ctx.connectionId, ctx.credentials.token);
    const params = new URLSearchParams({ Ids: externalId, Fields: FIELDS });
    if (ctx.credentials.userId) params.set("userId", ctx.credentials.userId);
    const r = await ctx.http.json<{ Items: JfItem[] }>(`${ctx.baseUrl}/Items?${params}`, { headers: h });
    return r.Items?.[0] ? jfToItem(r.Items[0]) : null;
  },

  // Playback for visitors is off by design (a browser stream URL would carry the server token).
  // Authorised people open the item in Jellyfin's own app, which enforces its own sign-in.
  openUrl: (ctx, item) => (ctx.baseUrl ? `${ctx.baseUrl}/web/#/details?id=${encodeURIComponent(item.externalId)}` : null),
};

async function libraries(http: Http, baseUrl: string, h: Record<string, string>, userId: string | null) {
  type View = { Id: string; Name: string; CollectionType?: string };
  const r = userId
    ? await http.json<{ Items: View[] }>(`${baseUrl}/UserViews?userId=${encodeURIComponent(userId)}`, { headers: h })
    : await http.json<{ Items: View[] }>(`${baseUrl}/Library/MediaFolders`, { headers: h });
  return (r.Items ?? []).filter((v) => !v.CollectionType || v.CollectionType === "movies" || v.CollectionType === "tvshows").map((v) => ({ id: v.Id, name: v.Name, type: v.CollectionType ?? null }));
}
