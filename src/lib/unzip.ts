// Pulls the movie out of a .zip in the browser, so the admin can upload a zip as-is.
// - Stored (uncompressed) entries are sliced straight out of the zip: instant, any size.
// - Deflated entries are streamed through DecompressionStream into the browser's private
//   file system (OPFS), so a multi-GB film never has to fit in memory.
// Supports ZIP64 (files over 4 GB). No dependencies.

const VIDEO_EXT = /\.(mp4|m4v|mkv|mov|avi|webm)$/i;

export class ZipError extends Error {}

type Entry = { name: string; method: number; flags: number; compSize: number; size: number; localOffset: number };

const u16 = (d: DataView, o: number) => d.getUint16(o, true);
const u32 = (d: DataView, o: number) => d.getUint32(o, true);
const u64 = (d: DataView, o: number) => Number(d.getBigUint64(o, true));

async function view(file: Blob, start: number, length: number) {
  return new DataView(await file.slice(start, start + length).arrayBuffer());
}

export function isZip(file: File) {
  return /\.zip$/i.test(file.name) || file.type === "application/zip" || file.type === "application/x-zip-compressed";
}

async function readEntries(file: Blob): Promise<Entry[]> {
  // End of central directory: last 22 bytes + up to 64 KB of comment.
  const tailLen = Math.min(file.size, 22 + 65_535);
  const tail = await view(file, file.size - tailLen, tailLen);
  let eocd = -1;
  for (let i = tailLen - 22; i >= 0; i--) if (u32(tail, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new ZipError("This doesn't look like a valid .zip file.");

  let count = u16(tail, eocd + 10);
  let cdSize = u32(tail, eocd + 12);
  let cdOffset = u32(tail, eocd + 16);
  if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    const locAt = file.size - tailLen + eocd - 20;
    const loc = await view(file, locAt, 20);
    if (u32(loc, 0) !== 0x07064b50) throw new ZipError("Broken ZIP64 header.");
    const z64 = await view(file, u64(loc, 8), 56);
    if (u32(z64, 0) !== 0x06064b50) throw new ZipError("Broken ZIP64 header.");
    count = u64(z64, 32);
    cdSize = u64(z64, 40);
    cdOffset = u64(z64, 48);
  }

  const cd = await view(file, cdOffset, cdSize);
  const names = new TextDecoder();
  const entries: Entry[] = [];
  for (let p = 0, n = 0; n < count && p + 46 <= cd.byteLength; n++) {
    if (u32(cd, p) !== 0x02014b50) throw new ZipError("Broken zip directory.");
    const flags = u16(cd, p + 8);
    const method = u16(cd, p + 10);
    let compSize = u32(cd, p + 20);
    let size = u32(cd, p + 24);
    const nameLen = u16(cd, p + 28);
    const extraLen = u16(cd, p + 30);
    const commentLen = u16(cd, p + 32);
    let localOffset = u32(cd, p + 42);
    const name = names.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen));
    // ZIP64 extra field holds the real values for any field that is 0xFFFFFFFF, in this order.
    for (let e = p + 46 + nameLen; e + 4 <= p + 46 + nameLen + extraLen; ) {
      const id = u16(cd, e);
      const len = u16(cd, e + 2);
      if (id === 0x0001) {
        let q = e + 4;
        if (size === 0xffffffff) { size = u64(cd, q); q += 8; }
        if (compSize === 0xffffffff) { compSize = u64(cd, q); q += 8; }
        if (localOffset === 0xffffffff) localOffset = u64(cd, q);
      }
      e += 4 + len;
    }
    entries.push({ name, method, flags, compSize, size, localOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/**
 * Returns the largest video inside the zip as a File named after it (e.g. "Movie.mp4").
 * `onProgress` reports bytes written while decompressing (not called for stored entries).
 */
export async function unzipVideo(zip: File, onProgress?: (done: number, total: number) => void): Promise<File> {
  const entries = (await readEntries(zip)).filter((e) => !e.name.endsWith("/") && !e.name.startsWith("__MACOSX/") && VIDEO_EXT.test(e.name));
  if (!entries.length) throw new ZipError("No video file (.mp4, .mkv, .mov…) was found inside the zip.");
  const entry = entries.sort((a, b) => b.size - a.size)[0];
  if (entry.flags & 1) throw new ZipError("The zip is password-protected. Unzip it on your computer and upload the video file.");

  const local = await view(zip, entry.localOffset, 30);
  if (u32(local, 0) !== 0x04034b50) throw new ZipError("Broken zip entry.");
  const dataStart = entry.localOffset + 30 + u16(local, 26) + u16(local, 28);
  const data = zip.slice(dataStart, dataStart + entry.compSize);
  const name = entry.name.split("/").pop()!;
  const type = /\.mp4$/i.test(name) ? "video/mp4" : "";

  if (entry.method === 0) return new File([data], name, { type, lastModified: zip.lastModified });
  if (entry.method !== 8) {
    throw new ZipError("This zip uses a compression method browsers can't open (e.g. 7-Zip's Deflate64/LZMA). Re-zip it as a normal zip, or upload the video file directly.");
  }

  let done = 0;
  const counted = data
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"))
    .pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, ctl) {
          done += chunk.byteLength;
          onProgress?.(done, entry.size);
          ctl.enqueue(chunk);
        },
      }),
    );

  // Prefer the private file system (disk-backed); fall back to an in-memory Blob.
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle("unzipped", { create: true });
    // Only the latest unpacked file is kept.
    for await (const key of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) await dir.removeEntry(key).catch(() => {});
    const handle = await dir.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    await counted.pipeTo(writable);
    const out = await handle.getFile();
    return new File([out], name, { type, lastModified: zip.lastModified });
  } catch (err) {
    if (err instanceof ZipError) throw err;
    if (done > 0) throw new ZipError("Unpacking failed part-way (the zip may be damaged).");
    const blob = await new Response(counted).blob();
    return new File([blob], name, { type, lastModified: zip.lastModified });
  }
}
