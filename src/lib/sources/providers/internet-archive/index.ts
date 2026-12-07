import type { Provider } from "../../core/types";
import { DEFAULT_QUERY, docToItem, downloadUrl, IA_BASE, metadataToItem, SCRAPE_FIELDS, type IaMetadataResponse, type IaSearchDoc } from "./parse";

export type IaSettings = { query?: string; autoApprove?: boolean };

// 250: big pages with descriptions sometimes take >30 s; pages under ~250 have returned wrong results.
const PAGE = 250;

/** Source A: public-domain films from the Internet Archive. No credentials; licence verified per item by the admin. */
export const internetArchive: Provider<null, IaSettings> = {
  id: "internet_archive",
  label: "Internet Archive (public domain)",
  capabilities: { media: true, playback: true, tv: false },
  needsBaseUrl: false,
  fields: [{ name: "query", label: "Archive search query", optional: true, help: `Default: ${DEFAULT_QUERY}` }],
  async connect(_http, _baseUrl, input) {
    return { credentials: null, settings: input.query?.trim() ? { query: input.query.trim() } : {} };
  },

  async test(ctx) {
    const q = ctx.settings.query || DEFAULT_QUERY;
    // count=500: smaller pages from the scrape API have returned wrong totals.
    const url = `${IA_BASE}/services/search/v1/scrape?fields=identifier&count=500&q=${encodeURIComponent(q)}`;
    const r = await ctx.http.json<{ total: number }>(url);
    return { ok: true, detail: { query: q, itemsMatching: r.total } };
  },

  async listItems(ctx, cursor) {
    const q = ctx.settings.query || DEFAULT_QUERY;
    const params = new URLSearchParams({ fields: SCRAPE_FIELDS.join(","), q, count: String(PAGE) });
    if (cursor) params.set("cursor", cursor);
    const r = await ctx.http.json<{ items: IaSearchDoc[]; cursor?: string }>(`${IA_BASE}/services/search/v1/scrape?${params}`);
    return { items: (r.items ?? []).map(docToItem), next: r.cursor ?? null };
  },

  async getItem(ctx, externalId) {
    const r = await ctx.http.json<IaMetadataResponse>(`${IA_BASE}/metadata/${encodeURIComponent(externalId)}`);
    return metadataToItem(externalId, r);
  },

  async playback(_ctx, item, playTarget) {
    const files = (item.metadata.files as { name: string }[] | undefined) ?? [];
    const chosen = playTarget ?? (files.length === 1 ? files[0].name : null);
    if (!chosen || !files.some((f) => f.name === chosen)) throw new Error("No video file chosen, or the chosen file is no longer on archive.org");
    return {
      url: downloadUrl(item.externalId, chosen),
      contentType: "video/mp4",
      attribution: { text: item.licence?.attribution ?? item.title, href: `${IA_BASE}/details/${item.externalId}`, licence: item.licence?.sourceLicence ?? null },
    };
  },

  openUrl: (_ctx, item) => `${IA_BASE}/details/${encodeURIComponent(item.externalId)}`,
};
