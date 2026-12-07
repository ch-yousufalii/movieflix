import type { Provider } from "../../core/types";
import type { ArrCredentials } from "../radarr";
import { episodeToItem, seriesToItems, type SonarrEpisode, type SonarrSeries } from "./parse";

const SERIES_PER_PAGE = 10;

/** Source E: a Sonarr install. Series, seasons and episode availability; Sonarr serves no video. */
export const sonarr: Provider<ArrCredentials> = {
  id: "sonarr",
  label: "Sonarr",
  capabilities: { media: true, playback: false, tv: true },
  needsBaseUrl: true,
  fields: [{ name: "apiKey", label: "API key", secret: true, help: "Sonarr → Settings → General → Security" }],
  async connect(_http, _baseUrl, input) {
    if (!/^[a-z0-9]{20,64}$/i.test(input.apiKey?.trim() ?? "")) throw new Error("Paste the API key from Sonarr → Settings → General");
    return { credentials: { apiKey: input.apiKey.trim() } };
  },
  async test(ctx) {
    const s = await ctx.http.json<{ appName?: string; version?: string; instanceName?: string }>(`${ctx.baseUrl}/api/v3/system/status`, { headers: { "X-Api-Key": ctx.credentials.apiKey } });
    if (s?.appName && s.appName.toLowerCase() !== "sonarr") throw new Error(`That URL is ${s.appName}, not Sonarr`);
    return { ok: true, detail: { app: s.appName, version: s.version, instance: s.instanceName } };
  },
  /** Cursor = index of the next series whose episodes to fetch. Series and seasons come with the first page. */
  async listItems(ctx, cursor) {
    const h = { "X-Api-Key": ctx.credentials.apiKey };
    const all = (await ctx.http.json<SonarrSeries[]>(`${ctx.baseUrl}/api/v3/series`, { headers: h })) ?? [];
    all.sort((a, b) => a.id - b.id);
    const start = cursor ? Number(cursor) : 0;
    const items = start === 0 ? all.flatMap(seriesToItems) : [];
    for (const s of all.slice(start, start + SERIES_PER_PAGE)) {
      const eps = await ctx.http.json<SonarrEpisode[]>(`${ctx.baseUrl}/api/v3/episode?seriesId=${s.id}&includeEpisodeFile=true`, { headers: h });
      items.push(...(eps ?? []).map(episodeToItem));
    }
    const next = start + SERIES_PER_PAGE < all.length ? String(start + SERIES_PER_PAGE) : null;
    return { items, next };
  },
  openUrl: (ctx, item) => (ctx.baseUrl && typeof item.metadata.titleSlug === "string" ? `${ctx.baseUrl}/series/${encodeURIComponent(item.metadata.titleSlug)}` : ctx.baseUrl),
};
