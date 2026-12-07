// File name → TMDB match. Pure functions, unit tested.

const RELEASE_TAGS = new RegExp(
  "\\b(" +
    [
      "2160p", "1080p", "720p", "576p", "480p", "4k", "uhd", "hdr", "hdr10", "dv", "sdr",
      "bluray", "blu-ray", "bdrip", "brrip", "bdremux", "remux", "web-?dl", "web-?rip", "webrip", "hdtv", "dvdrip", "dvd",
      "x264", "x265", "h\\.?264", "h\\.?265", "hevc", "avc", "10bit", "8bit",
      "aac", "ac3", "dts", "ddp?5\\.1", "atmos", "flac", "opus", "5\\.1", "7\\.1", "2\\.0",
      "proper", "repack", "extended", "unrated", "remastered", "directors\\.?cut", "limited", "internal",
      "multi", "dual", "dubbed", "subbed", "eng", "jap", "jpn",
    ].join("|") +
    ")\\b.*$",
  "i",
);

export type CleanedName = { title: string; year: number | null };

export function cleanFileName(name: string): CleanedName {
  let s = name.replace(/^.*[\\/]/, ""); // basename
  s = s.replace(/\.(mp4|mkv|avi|mov|m4v|webm|zip)$/i, "");
  s = s.replace(/\[[^\]]*\]|\{[^}]*\}/g, " "); // [Group] {tags}
  s = s.replace(/[._]+/g, " ");

  // Year: last plausible 4-digit year, possibly in parentheses. Text after it is release junk.
  let year: number | null = null;
  const years = [...s.matchAll(/\(?\b(19[0-9]{2}|20[0-9]{2})\b\)?/g)];
  const maxYear = new Date().getFullYear() + 1;
  const hit = years.reverse().find((m) => Number(m[1]) <= maxYear && m.index! > 0);
  if (hit) {
    year = Number(hit[1]);
    s = s.slice(0, hit.index);
  }
  s = s.replace(RELEASE_TAGS, "");
  s = s.replace(/\([^)]*\)/g, " ");
  s = s.replace(/\s-\s*[A-Za-z0-9]+$/, ""); // trailing "- GROUP"
  s = s.replace(/\s+/g, " ").replace(/[\s\-–—:,]+$/, "").trim();
  return { title: s, year };
}

export function normalize(s: string) {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9぀-ヿ一-鿿]+/g, " ")
    .replace(/\b(the|a|an)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function bigrams(s: string) {
  const t = ` ${s} `;
  const out = new Map<string, number>();
  for (let i = 0; i < t.length - 1; i++) {
    const g = t.slice(i, i + 2);
    out.set(g, (out.get(g) ?? 0) + 1);
  }
  return out;
}

/** Dice coefficient on character bigrams, 0..1. */
export function similarity(a: string, b: string) {
  const na = normalize(a);
  const nb = normalize(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const A = bigrams(na);
  const B = bigrams(nb);
  let overlap = 0;
  let total = 0;
  for (const [g, n] of A) {
    overlap += Math.min(n, B.get(g) ?? 0);
    total += n;
  }
  for (const n of B.values()) total += n;
  return (2 * overlap) / total;
}

export type Candidate = { id: number; title: string; original_title: string; release_date?: string };
export type Scored = Candidate & { score: number };

export const AUTO_THRESHOLD = 0.9;
export const AUTO_MARGIN = 0.1;

export function scoreCandidate(cleaned: CleanedName, c: Candidate): number {
  const titleScore = Math.max(similarity(cleaned.title, c.title), similarity(cleaned.title, c.original_title));
  const cYear = c.release_date ? Number(c.release_date.slice(0, 4)) : null;
  let yearAdj = 0;
  if (cleaned.year && cYear) yearAdj = cleaned.year === cYear ? 0.1 : Math.abs(cleaned.year - cYear) === 1 ? 0.03 : -0.15;
  return Math.max(0, Math.min(1, titleScore * 0.95 + yearAdj));
}

/** Scores and ranks results; `auto` only when the best clears the threshold with a clear lead. */
export function rankCandidates(cleaned: CleanedName, results: Candidate[]) {
  const ranked: Scored[] = results
    .map((c) => ({ ...c, score: Math.round(scoreCandidate(cleaned, c) * 1000) / 1000 }))
    .sort((a, b) => b.score - a.score);
  const [best, second] = ranked;
  const auto = !!best && best.score >= AUTO_THRESHOLD && (!second || best.score - second.score >= AUTO_MARGIN);
  return { ranked: ranked.slice(0, 5), best: (best ?? null) as Scored | null, auto };
}
