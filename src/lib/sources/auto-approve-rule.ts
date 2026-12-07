// Automatic approval rule for Internet Archive films (pure, unit tested).
//
// US copyright: works published 95+ years ago are in the public domain (before 1931 during 2026).
// Only the release year decides it, never the uploader's licence field. Outside the US, terms differ.

export const RULE_ID = "rule:us-95-year-term";

/** Latest release year that is out of US copyright on `now`. */
export function usCutoffYear(now = new Date()) {
  return now.getUTCFullYear() - 96;
}

export type PlayableFile = { name: string; sizeBytes?: number; durationSeconds?: number };

/**
 * Which file to play without asking. One file → it. Several copies of the same film (durations within 10%,
 * e.g. original + 512kb derivative) → the largest. Different-length files are parts of a serial → null,
 * left for the admin to choose.
 */
export function chooseAutoFile(files: PlayableFile[]): string | null {
  if (!files.length) return null;
  if (files.length === 1) return files[0].name;
  const durations = files.map((f) => f.durationSeconds ?? 0);
  const max = Math.max(...durations);
  if (!max || durations.some((d) => d < max * 0.9)) return null;
  return [...files].sort((a, b) => (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0))[0].name;
}

export function ruleNote(year: number, cutoff: number) {
  return `Approved automatically (${RULE_ID}): release year ${year} is ${cutoff} or earlier, so the US copyright term has expired. The year comes from archive.org's item date/title, not its licence field. Terms outside the US differ; turn playback off here if a rights holder objects.`;
}
