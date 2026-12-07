// Minimal ISO-BMFF (MP4) inspector. Isomorphic: give it a reader over a File (browser)
// or an R2 object (server, via range reads). Reads only box headers and the `moov` box.

export type ByteReader = (offset: number, length: number) => Promise<Uint8Array>;

export type Mp4Track = {
  kind: "video" | "audio" | "other";
  codec: string; // sample entry fourcc, e.g. avc1, mp4a, hvc1
  /** For mp4a: MPEG-4 objectTypeIndication from esds (0x40 = AAC). */
  objectType?: number;
  width?: number;
  height?: number;
};

export type Mp4Info = {
  ftyp: boolean;
  /** moov appears before mdat (index at the front: playback starts without downloading the file). */
  faststart: boolean;
  durationSeconds: number | null;
  tracks: Mp4Track[];
  videoCodec: string | null; // "h264" | raw fourcc
  audioCodec: string | null; // "aac" | raw fourcc / "mp3"
  width: number | null;
  height: number | null;
};

export class Mp4Error extends Error {}

const MAX_MOOV_BYTES = 64 * 1024 * 1024;
const HEAD_BYTES = 64 * 1024;

const td = new TextDecoder("latin1");
const fourcc = (b: Uint8Array, o: number) => td.decode(b.subarray(o, o + 4));
const u32 = (b: Uint8Array, o: number) =>
  ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
const u64 = (b: Uint8Array, o: number) => u32(b, o) * 2 ** 32 + u32(b, o + 4);
const u16 = (b: Uint8Array, o: number) => (b[o] << 8) + b[o + 1];

type Box = { type: string; start: number; headerSize: number; size: number };

/** Reads top-level box headers until both moov and mdat are found. */
async function topLevelBoxes(read: ByteReader, fileSize: number, head: Uint8Array) {
  const boxes: Box[] = [];
  let offset = 0;
  for (let i = 0; i < 10_000 && offset + 8 <= fileSize; i++) {
    const hdr = offset + 16 <= head.length ? head.subarray(offset, offset + 16) : await read(offset, Math.min(16, fileSize - offset));
    if (hdr.length < 8) break;
    let size = u32(hdr, 0);
    const type = fourcc(hdr, 4);
    let headerSize = 8;
    if (size === 1) {
      if (hdr.length < 16) throw new Mp4Error("Truncated 64-bit box header");
      size = u64(hdr, 8);
      headerSize = 16;
    } else if (size === 0) {
      size = fileSize - offset;
    }
    if (size < headerSize) throw new Mp4Error(`Corrupt box "${type}" at byte ${offset}`);
    boxes.push({ type, start: offset, headerSize, size });
    if (boxes.some((b) => b.type === "moov") && boxes.some((b) => b.type === "mdat")) break;
    offset += size;
  }
  return boxes;
}

function* children(buf: Uint8Array, start: number, end: number) {
  let o = start;
  while (o + 8 <= end) {
    let size = u32(buf, o);
    const type = fourcc(buf, o + 4);
    let header = 8;
    if (size === 1) {
      size = u64(buf, o + 8);
      header = 16;
    } else if (size === 0) size = end - o;
    if (size < header || o + size > end) return;
    yield { type, body: o + header, end: o + size };
    o += size;
  }
}

function find(buf: Uint8Array, start: number, end: number, path: string[]): { body: number; end: number } | null {
  let range = { body: start, end };
  for (const t of path) {
    let next = null;
    for (const c of children(buf, range.body, range.end)) if (c.type === t) { next = c; break; }
    if (!next) return null;
    range = next;
  }
  return range;
}

/** Reads a descriptor length (1–4 bytes, 7 bits each). */
function descLen(b: Uint8Array, o: number) {
  let len = 0;
  let i = 0;
  for (; i < 4; i++) {
    const v = b[o + i];
    len = (len << 7) | (v & 0x7f);
    if (!(v & 0x80)) break;
  }
  return { len, bytes: i + 1 };
}

/** objectTypeIndication from an esds box body. */
function esdsObjectType(b: Uint8Array, body: number, end: number) {
  let o = body + 4; // version + flags
  if (b[o] !== 0x03) return undefined;
  o += 1 + descLen(b, o + 1).bytes;
  o += 2; // ES_ID
  const flags = b[o++];
  if (flags & 0x80) o += 2;
  if (flags & 0x40) o += 1 + b[o];
  if (flags & 0x20) o += 2;
  if (o >= end || b[o] !== 0x04) return undefined;
  o += 1 + descLen(b, o + 1).bytes;
  return b[o];
}

function parseTrack(b: Uint8Array, body: number, end: number): Mp4Track {
  const track: Mp4Track = { kind: "other", codec: "unknown" };
  const tkhd = find(b, body, end, ["tkhd"]);
  if (tkhd) {
    const v = b[tkhd.body];
    const wOff = tkhd.body + (v === 1 ? 88 : 76);
    if (wOff + 8 <= tkhd.end) {
      track.width = u32(b, wOff) >>> 16;
      track.height = u32(b, wOff + 4) >>> 16;
    }
  }
  const hdlr = find(b, body, end, ["mdia", "hdlr"]);
  if (hdlr) {
    const h = fourcc(b, hdlr.body + 8);
    track.kind = h === "vide" ? "video" : h === "soun" ? "audio" : "other";
  }
  const stsd = find(b, body, end, ["mdia", "minf", "stbl", "stsd"]);
  if (stsd) {
    // stsd: version/flags(4) entry_count(4), then sample entries (boxes).
    const first = children(b, stsd.body + 8, stsd.end).next();
    if (!first.done) {
      const entry = first.value;
      track.codec = entry.type;
      if (track.kind === "video" && entry.body + 32 <= entry.end) {
        // VisualSampleEntry: 6 reserved + 2 dref + 16 predefined, then width/height.
        track.width ||= u16(b, entry.body + 24);
        track.height ||= u16(b, entry.body + 26);
      }
      if (entry.type === "mp4a") {
        // AudioSampleEntry fields are 28 bytes, then child boxes (esds).
        const esds = find(b, entry.body + 28, entry.end, ["esds"]);
        if (esds) track.objectType = esdsObjectType(b, esds.body, esds.end);
      }
    }
  }
  return track;
}

function videoCodecName(fcc: string) {
  return fcc === "avc1" || fcc === "avc3" ? "h264" : fcc === "hvc1" || fcc === "hev1" ? "hevc" : fcc;
}

function audioCodecName(t: Mp4Track) {
  if (t.codec !== "mp4a") return t.codec;
  if (t.objectType === undefined || t.objectType === 0x40 || (t.objectType >= 0x66 && t.objectType <= 0x68)) return "aac";
  if (t.objectType === 0x69 || t.objectType === 0x6b) return "mp3";
  return `mp4a.${t.objectType.toString(16)}`;
}

export async function inspectMp4(read: ByteReader, fileSize: number): Promise<Mp4Info> {
  if (fileSize < 16) throw new Mp4Error("File is too small to be an MP4");
  const head = await read(0, Math.min(HEAD_BYTES, fileSize));
  const ftyp = fourcc(head, 4) === "ftyp";
  if (!ftyp) throw new Mp4Error("Not an MP4 file: it does not start with an `ftyp` header");

  const boxes = await topLevelBoxes(read, fileSize, head);
  const moov = boxes.find((b) => b.type === "moov");
  const mdat = boxes.find((b) => b.type === "mdat");
  if (!moov) throw new Mp4Error("No `moov` index found: the file is incomplete or not a regular MP4");
  if (moov.size > MAX_MOOV_BYTES) throw new Mp4Error("The `moov` index is unexpectedly large");

  const moovBytes =
    moov.start + moov.size <= head.length
      ? head.subarray(moov.start, moov.start + moov.size)
      : await read(moov.start, moov.size);
  const body = moov.headerSize;
  const end = moovBytes.length;

  let durationSeconds: number | null = null;
  const mvhd = find(moovBytes, body, end, ["mvhd"]);
  if (mvhd) {
    const v = moovBytes[mvhd.body];
    const timescale = u32(moovBytes, mvhd.body + (v === 1 ? 20 : 12));
    const duration = v === 1 ? u64(moovBytes, mvhd.body + 24) : u32(moovBytes, mvhd.body + 16);
    if (timescale > 0) durationSeconds = Math.round((duration / timescale) * 100) / 100;
  }

  const tracks: Mp4Track[] = [];
  for (const c of children(moovBytes, body, end)) if (c.type === "trak") tracks.push(parseTrack(moovBytes, c.body, c.end));

  const video = tracks.find((t) => t.kind === "video");
  const audio = tracks.find((t) => t.kind === "audio");
  return {
    ftyp,
    faststart: !mdat || moov.start < mdat.start,
    durationSeconds,
    tracks,
    videoCodec: video ? videoCodecName(video.codec) : null,
    audioCodec: audio ? audioCodecName(audio) : null,
    width: video?.width ?? null,
    height: video?.height ?? null,
  };
}

/** Readers */
export function fileReader(file: Blob): ByteReader {
  return async (offset, length) => new Uint8Array(await file.slice(offset, offset + length).arrayBuffer());
}

export const FASTSTART_FIX =
  "ffmpeg -i input.mp4 -c copy -movflags +faststart output.mp4";

/** Shared rules: what we accept. Returns problems (fail) and warnings. */
export function judgeMp4(info: Mp4Info) {
  const problems: string[] = [];
  const warnings: string[] = [];
  if (info.videoCodec !== "h264") problems.push(`Video codec is ${info.videoCodec ?? "missing"}; it must be H.264.`);
  if (info.audioCodec === null) warnings.push("The file has no audio track.");
  else if (info.audioCodec !== "aac") problems.push(`Audio codec is ${info.audioCodec}; it must be AAC.`);
  if (!info.faststart) warnings.push(`The index (moov) is at the end, so playback will start slowly. Fix: ${FASTSTART_FIX}`);
  return { problems, warnings };
}
