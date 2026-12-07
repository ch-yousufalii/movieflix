// Internet Archive → SourceItemInput. Pure, unit tested with recorded responses.
import type { LicenceEvidence, MediaInfo } from "@/db/schema";
import type { SourceItemInput } from "../../core/types";

export const IA_BASE = "https://archive.org";
/**
 * Default catalogue: feature films dated 1930 or earlier (candidates for automatic approval under the US
 * term) plus any whose uploader states a public-domain licence (those always need the admin's check).
 */
export const DEFAULT_QUERY = "collection:(feature_films) AND mediatype:(movies) AND (date:[1870-01-01 TO 1930-12-31] OR licenseurl:*publicdomain*)";
export const SCRAPE_FIELDS = ["identifier", "title", "date", "year", "addeddate", "licenseurl", "creator", "format", "subject", "description", "collection"];

/** Formats every major browser plays in <video>. Ogg and Matroska are left out (no Safari). */
const BROWSER_FORMATS = new Set(["h.264", "h.264 IA", "MPEG4", "512Kb MPEG4"]);

export type IaSearchDoc = {
  identifier: string;
  title?: string | string[];
  date?: string;
  year?: string | number;
  addeddate?: string;
  licenseurl?: string;
  creator?: string | string[];
  /** A list from the search API, but a single string from the metadata API when there is one format. */
  format?: string | string[];
  subject?: string | string[];
  description?: string | string[];
  collection?: string | string[];
};

export type IaFile = { name: string; format?: string; size?: string; length?: string; height?: string; width?: string; source?: string };
export type IaMetadataResponse = {
  is_dark?: boolean;
  metadata?: IaSearchDoc & Record<string, unknown>;
  files?: IaFile[];
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const list = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

export function stripHtml(s: string) {
  return s.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/[ \t ]+/g, " ").trim();
}

/**
 * Release year. The archive's `year`/`date` are often the upload date, so a year in the title wins,
 * and a date in the same year as `addeddate` is ignored.
 */
export function releaseYear(doc: IaSearchDoc): number | null {
  const title = first(doc.title) ?? "";
  // 1888: the oldest surviving film. Anything earlier is a typo (e.g. "1803" for 1903), so treat it as unknown.
  const inTitle = /\((1[89]\d\d|20\d\d)\)/.exec(title)?.[1];
  if (inTitle) return Number(inTitle) >= 1888 ? Number(inTitle) : null;
  const y = Number(String(doc.date ?? doc.year ?? "").slice(0, 4));
  const added = Number(String(doc.addeddate ?? "").slice(0, 4));
  if (!y || y < 1888 || y > new Date().getFullYear()) return null;
  if (added && y >= added) return null;
  return y;
}

/** The cleaned title used for TMDB matching: no "(1923)", no "[Dubbed]". */
export function cleanTitle(raw: string) {
  return raw.replace(/\[[^\]]*\]/g, " ").replace(/\((1[89]\d\d|20\d\d)\)/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Reads the uploader-stated licence. This is a hint only: archive.org does not check it, so it can
 * never mark an item verified on its own.
 */
export function classifyLicence(url: string | undefined | null): "public_domain" | "cc_by" | "cc_restricted" | "none" {
  if (!url) return "none";
  const u = url.toLowerCase();
  // Public Domain Mark, CC0, and the retired CC "public domain dedication" (licenses/publicdomain/).
  if (/creativecommons\.org\/(publicdomain\/(mark|zero)|licenses\/publicdomain)\//.test(u)) return "public_domain";
  if (/creativecommons\.org\/licenses\/[a-z-]*(nc|nd)/.test(u)) return "cc_restricted";
  if (/creativecommons\.org\/licenses\/by(-sa)?\//.test(u)) return "cc_by";
  return "none";
}

/** US: works published 95+ years ago (before 1931 in 2026) are out of copyright. Supporting evidence only. */
export function usTermExpired(year: number | null, now = new Date()) {
  return year !== null && year < now.getUTCFullYear() - 95;
}

export function licenceEvidence(doc: IaSearchDoc, year: number | null): LicenceEvidence {
  const hint = classifyLicence(doc.licenseurl);
  const notes = [
    hint === "none" ? "No licence stated on archive.org." : `Uploader states ${doc.licenseurl}. archive.org does not verify this.`,
    usTermExpired(year) ? `Release year ${year} is older than the US 95-year term.` : year ? `Release year ${year} may still be under copyright; check renewal and foreign rights.` : "Release year unknown.",
  ];
  const creator = list(doc.creator).join(", ");
  return {
    sourceLicence: doc.licenseurl ?? null,
    hint,
    attribution: `${first(doc.title) ?? doc.identifier}${creator ? ` by ${creator}` : ""}, from the Internet Archive (${IA_BASE}/details/${doc.identifier})`,
    note: notes.join(" "),
  };
}

export function docToItem(doc: IaSearchDoc): SourceItemInput {
  const rawTitle = first(doc.title) ?? doc.identifier;
  const year = releaseYear(doc);
  const formats = list(doc.format);
  const description = first(doc.description);
  return {
    externalId: doc.identifier,
    kind: "movie",
    title: cleanTitle(rawTitle) || rawTitle,
    year,
    externalIds: {},
    metadata: {
      rawTitle,
      overview: description ? stripHtml(description).slice(0, 2000) : null,
      creator: list(doc.creator),
      subjects: list(doc.subject).slice(0, 20),
      collections: list(doc.collection),
      detailsUrl: `${IA_BASE}/details/${doc.identifier}`,
      thumbnail: `${IA_BASE}/services/img/${encodeURIComponent(doc.identifier)}`,
    },
    mediaInfo: { formats },
    hasMedia: formats.some((f) => BROWSER_FORMATS.has(f)),
    licence: licenceEvidence(doc, year),
  };
}

/** Browser-playable video files in an item, largest first. */
export function playableFiles(files: IaFile[] = []) {
  return files
    .filter((f) => f.format && BROWSER_FORMATS.has(f.format) && /\.mp4$/i.test(f.name))
    .map((f) => ({ name: f.name, format: f.format!, sizeBytes: Number(f.size) || undefined, durationSeconds: Number(f.length) || undefined, width: Number(f.width) || undefined, height: Number(f.height) || undefined }))
    .sort((a, b) => (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0));
}

export function downloadUrl(identifier: string, fileName: string) {
  return `${IA_BASE}/download/${encodeURIComponent(identifier)}/${fileName.split("/").map(encodeURIComponent).join("/")}`;
}

/** Full item record from the metadata API. Null when the item is gone or taken down ("dark"). */
export function metadataToItem(identifier: string, r: IaMetadataResponse): SourceItemInput | null {
  if (!r || r.is_dark || !r.metadata) return null;
  const item = docToItem({ ...r.metadata, identifier });
  const files = playableFiles(r.files);
  const best = files[0];
  const mediaInfo: MediaInfo = { ...item.mediaInfo, container: best ? "mp4" : undefined, sizeBytes: best?.sizeBytes, durationSeconds: best?.durationSeconds, width: best?.width, height: best?.height };
  return { ...item, hasMedia: files.length > 0, mediaInfo, metadata: { ...item.metadata, files } };
}
