// Subtitle helpers shared by the admin (browser) and the server. Pure functions, unit tested.

export const LANGUAGES = [
  ["en", "English"], ["hi", "Hindi"], ["ur", "Urdu"], ["ar", "Arabic"], ["bn", "Bengali"], ["ta", "Tamil"],
  ["te", "Telugu"], ["ml", "Malayalam"], ["kn", "Kannada"], ["mr", "Marathi"], ["pa", "Punjabi"], ["gu", "Gujarati"],
  ["ne", "Nepali"], ["si", "Sinhala"], ["es", "Spanish"], ["fr", "French"], ["de", "German"], ["it", "Italian"],
  ["pt", "Portuguese"], ["ru", "Russian"], ["tr", "Turkish"], ["fa", "Persian"], ["id", "Indonesian"], ["ms", "Malay"],
  ["th", "Thai"], ["vi", "Vietnamese"], ["zh", "Chinese"], ["ja", "Japanese"], ["ko", "Korean"],
] as const;

export const languageLabel = (code: string) => LANGUAGES.find(([c]) => c === code)?.[1] ?? code;

// Three-letter codes (ISO 639-2) common in release file names.
const ISO3: Record<string, string> = {
  eng: "en", hin: "hi", urd: "ur", ara: "ar", ben: "bn", tam: "ta", tel: "te", mal: "ml", kan: "kn", mar: "mr", pan: "pa",
  guj: "gu", nep: "ne", sin: "si", spa: "es", fre: "fr", fra: "fr", ger: "de", deu: "de", ita: "it", por: "pt", rus: "ru",
  tur: "tr", per: "fa", fas: "fa", ind: "id", may: "ms", msa: "ms", tha: "th", vie: "vi", chi: "zh", zho: "zh", jpn: "ja", kor: "ko",
};

/** "Movie.en.srt", "Movie.eng.srt", "Movie_Hindi.srt" -> "en" / "hi"; null when unclear. */
export function guessLanguage(fileName: string): string | null {
  const parts = fileName.toLowerCase().replace(/\.(srt|vtt)$/, "").split(/[.\s_\-[\]()]+/).filter(Boolean).reverse();
  for (const p of parts) {
    if (LANGUAGES.some(([c]) => c === p)) return p;
    if (ISO3[p]) return ISO3[p];
    const byName = LANGUAGES.find(([, label]) => label.toLowerCase() === p);
    if (byName) return byName[0];
  }
  return null;
}

/** Decodes subtitle bytes: UTF-8 (with or without BOM), UTF-16 by BOM, else Windows-1252 for old Latin files. */
export function decodeSubtitle(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

const TIMING = /^(\d{1,2}:)?\d{1,2}:\d{2}[,.]\d{1,3}\s*-->\s*(\d{1,2}:)?\d{1,2}:\d{2}[,.]\d{1,3}/;

/** Normalises a timestamp to WebVTT's hh:mm:ss.mmm. */
function ts(t: string) {
  const [clock, frac = "0"] = t.trim().replace(",", ".").split(".");
  const parts = clock.split(":");
  while (parts.length < 3) parts.unshift("0");
  return `${parts.map((p) => p.padStart(2, "0")).join(":")}.${frac.padEnd(3, "0").slice(0, 3)}`;
}

/** SRT or WebVTT text -> clean WebVTT. Throws when no cues are found. */
export function toWebVtt(input: string): string {
  const text = input.replace(/^﻿/, "").replace(/\r\n?/g, "\n").trim();
  const isVtt = /^WEBVTT/.test(text);
  const out: string[] = ["WEBVTT", ""];
  let cues = 0;
  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split("\n");
    const at = lines.findIndex((l) => TIMING.test(l.trim()));
    if (at < 0) {
      if (isVtt && /^(STYLE|REGION)\b/.test(lines[0])) out.push(block, ""); // keep VTT styling blocks
      continue;
    }
    const [start, rest] = lines[at].split("-->");
    const [end, ...settings] = rest.trim().split(/\s+/);
    const body = lines
      .slice(at + 1)
      .map((l) => l.replace(/\{\\[^}]*\}/g, "")) // drop SSA-style {\an8} tags some SRTs carry
      .filter((l) => l.trim() !== "");
    if (!body.length) continue;
    out.push(`${ts(start)} --> ${ts(end)}${isVtt && settings.length ? " " + settings.join(" ") : ""}`, ...body, "");
    cues++;
  }
  if (!cues) throw new Error("No subtitle lines were found. Use a .srt or .vtt file.");
  return out.join("\n");
}
