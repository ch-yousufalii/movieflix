import type { Provider } from "../../core/types";
import { radarrToItem, type RadarrMovie } from "./parse";

export type ArrCredentials = { apiKey: string };

/** Source D: a Radarr install. Library inventory only; Radarr serves no video. */
export const radarr: Provider<ArrCredentials> = {
  id: "radarr",
  label: "Radarr",
  capabilities: { media: true, playback: false, tv: false },
  needsBaseUrl: true,
  fields: [{ name: "apiKey", label: "API key", secret: true, help: "Radarr → Settings → General → Security" }],
  async connect(_http, _baseUrl, input) {
    if (!/^[a-z0-9]{20,64}$/i.test(input.apiKey?.trim() ?? "")) throw new Error("Paste the API key from Radarr → Settings → General");
    return { credentials: { apiKey: input.apiKey.trim() } };
  },
  async test(ctx) {
    const s = await ctx.http.json<{ appName?: string; version?: string; instanceName?: string }>(`${ctx.baseUrl}/api/v3/system/status`, { headers: { "X-Api-Key": ctx.credentials.apiKey } });
    if (s?.appName && s.appName.toLowerCase() !== "radarr") throw new Error(`That URL is ${s.appName}, not Radarr`);
    return { ok: true, detail: { app: s.appName, version: s.version, instance: s.instanceName } };
  },
  async listItems(ctx) {
    // Radarr returns the whole library in one response; there is no paging.
    const movies = await ctx.http.json<RadarrMovie[]>(`${ctx.baseUrl}/api/v3/movie`, { headers: { "X-Api-Key": ctx.credentials.apiKey } });
    return { items: (movies ?? []).map(radarrToItem), next: null };
  },
  async getItem(ctx, externalId) {
    if (!/^\d+$/.test(externalId)) return null;
    try {
      return radarrToItem(await ctx.http.json<RadarrMovie>(`${ctx.baseUrl}/api/v3/movie/${externalId}`, { headers: { "X-Api-Key": ctx.credentials.apiKey } }));
    } catch (e) {
      if ((e as { status?: number }).status === 404) return null;
      throw e;
    }
  },
  openUrl: (ctx, item) => (ctx.baseUrl && typeof item.metadata.titleSlug === "string" ? `${ctx.baseUrl}/movie/${encodeURIComponent(item.metadata.titleSlug)}` : ctx.baseUrl),
};
