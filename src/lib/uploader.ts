// Browser-side upload engine. Video bytes go straight to R2 with presigned part URLs;
// the Next.js server only signs and records progress.
import { createSHA256 } from "hash-wasm";
import { fileReader, inspectMp4, judgeMp4, Mp4Error } from "./mp4";
import { isZip, unzipVideo, ZipError } from "./unzip";
import type { VerifyReport } from "@/db/schema";

export type Progress = { phase: "checking" | "uploading" | "completing" | "verifying" | "done" | "paused" | "error"; sent: number; total: number; speed: number; etaSeconds: number | null; message?: string; resumed?: boolean };

type Part = { partNumber: number; etag: string };
type Init = { uploadId: string; assetId: string; partSize: number; totalParts: number; doneParts: Part[]; resumed: boolean };

const CONCURRENCY = 4;
const BATCH = 8;
const MAX_TRIES = 5;

async function api<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

/** The command that turns any video (HEVC, MKV, AC3/DTS audio, a .zip…) into an accepted MP4. */
export const convertHint = (name: string) => `Convert it on your computer, then upload the result: pnpm prepare-video "${name}"`;

/**
 * If the file is a .zip, returns the video inside it (see unzip.ts); otherwise the file itself.
 * `onUnpack` reports decompression progress for compressed zips.
 */
export async function unpackIfZip(file: File, onUnpack?: (done: number, total: number) => void): Promise<{ file: File; problems: string[] }> {
  if (!isZip(file)) return { file, problems: [] };
  try {
    return { file: await unzipVideo(file, onUnpack), problems: [] };
  } catch (err) {
    return { file, problems: [err instanceof ZipError ? err.message : "Could not open the zip file."] };
  }
}

/** Checks the local file before anything is sent. Returns problems that block the upload. */
export async function preflight(file: File) {
  if (!/\.mp4$/i.test(file.name)) return { problems: [`${file.name} is not an MP4.`, convertHint(file.name)], warnings: [] };
  if (file.type && file.type !== "video/mp4") return { problems: [`The browser reports this file as ${file.type}, not video/mp4.`], warnings: [] };
  try {
    const info = await inspectMp4(fileReader(file), file.size);
    const verdict = judgeMp4(info);
    if (verdict.problems.length) verdict.problems.push(convertHint(file.name));
    return { ...verdict, info };
  } catch (err) {
    return { problems: [err instanceof Mp4Error ? err.message : "Could not read the file.", convertHint(file.name)], warnings: [] };
  }
}

export async function sha256File(file: File, signal?: AbortSignal, onBytes?: (n: number) => void) {
  const h = await createSHA256();
  const reader = file.stream().getReader();
  for (;;) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const { value, done } = await reader.read();
    if (done) break;
    h.update(value);
    onBytes?.(value.length);
  }
  return h.digest("hex");
}

export class Upload {
  private ctrl = new AbortController();
  private init?: Init;
  private done = new Map<number, string>();
  private unreported: Part[] = [];
  private paused = false;
  private sentAtStart = 0;
  private startedAt = 0;
  private inflight = new Map<number, number>(); // partNumber -> bytes sent so far

  constructor(
    private file: File,
    private titleId: number,
    private onProgress: (p: Progress) => void,
  ) {}

  private sent() {
    if (!this.init) return 0;
    let n = 0;
    for (const p of this.done.keys()) n += this.partBytes(p);
    for (const b of this.inflight.values()) n += b;
    return n;
  }

  private partBytes(n: number) {
    const { partSize } = this.init!;
    return Math.min(partSize, this.file.size - (n - 1) * partSize);
  }

  private emit(phase: Progress["phase"], message?: string) {
    const sent = this.sent();
    const elapsed = (Date.now() - this.startedAt) / 1000;
    const speed = elapsed > 1 ? (sent - this.sentAtStart) / elapsed : 0;
    this.onProgress({ phase, sent, total: this.file.size, speed, etaSeconds: speed > 0 ? (this.file.size - sent) / speed : null, message, resumed: this.init?.resumed });
  }

  /** Runs the whole flow. Resolves with the verification report. */
  async start(): Promise<{ assetId: string; report: VerifyReport }> {
    this.emit("checking");
    if (isZip(this.file)) {
      const unpacked = await unpackIfZip(this.file, (done, total) => this.emit("checking", `Unpacking zip… ${Math.round((done / total) * 100)}%`));
      if (unpacked.problems.length) {
        this.emit("error", unpacked.problems.join(" "));
        throw new Error(unpacked.problems.join(" "));
      }
      this.file = unpacked.file;
    }
    const pre = await preflight(this.file);
    if (pre.problems.length) {
      this.emit("error", pre.problems.join(" "));
      throw new Error(pre.problems.join(" "));
    }
    this.init = await api<Init>(`/api/admin/titles/${this.titleId}/upload/init`, {
      fileName: this.file.name,
      size: this.file.size,
      contentType: "video/mp4",
      lastModified: this.file.lastModified,
    });
    for (const p of this.init.doneParts) this.done.set(p.partNumber, p.etag);
    return this.run();
  }

  private async run() {
    this.paused = false;
    this.ctrl = new AbortController();
    this.startedAt = Date.now();
    this.sentAtStart = this.sent();
    const hashing = sha256File(this.file, this.ctrl.signal).catch(() => undefined);
    try {
      await this.sendParts();
    } catch (err) {
      if (this.paused) {
        this.emit("paused");
        throw new PausedError();
      }
      this.emit("error", err instanceof Error ? err.message : "Upload failed");
      throw err;
    }
    this.emit("completing");
    const parts = [...this.done].map(([partNumber, etag]) => ({ partNumber, etag }));
    await api(`/api/admin/uploads/${this.init!.uploadId}/complete`, { parts });
    this.emit("verifying", "Hashing the local file and checking the stored copy…");
    const sha256 = await hashing;
    const report = await api<VerifyReport>(`/api/admin/assets/${this.init!.assetId}/verify`, sha256 ? { sha256 } : {});
    this.emit("done");
    return { assetId: this.init!.assetId, report };
  }

  private async sendParts() {
    const { totalParts, uploadId } = this.init!;
    const queue: number[] = [];
    for (let n = 1; n <= totalParts; n++) if (!this.done.has(n)) queue.push(n);
    const urls = new Map<number, string>();

    const fetchUrls = async () => {
      const want = queue.filter((n) => !urls.has(n)).slice(0, BATCH);
      const completed = this.unreported.splice(0);
      const r = await api<{ urls: { partNumber: number; url: string }[] }>(`/api/admin/uploads/${uploadId}/parts`, { completed, want });
      for (const u of r.urls) urls.set(u.partNumber, u.url);
    };

    const worker = async () => {
      while (queue.length) {
        if (this.ctrl.signal.aborted) throw new DOMException("Aborted", "AbortError");
        const n = queue.shift()!;
        if (!urls.has(n)) {
          queue.unshift(n);
          await fetchUrls();
          continue;
        }
        const etag = await this.putPart(n, urls.get(n)!);
        urls.delete(n);
        this.done.set(n, etag);
        this.unreported.push({ partNumber: n, etag });
        // Record each finished part (one small request per 16 MiB) so a closed tab resumes from it.
        if (this.unreported.length) await api(`/api/admin/uploads/${uploadId}/parts`, { completed: this.unreported.splice(0), want: [] });
        this.emit("uploading");
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    if (this.unreported.length) await api(`/api/admin/uploads/${uploadId}/parts`, { completed: this.unreported.splice(0), want: [] });
  }

  private putPart(n: number, url: string): Promise<string> {
    const { partSize } = this.init!;
    const blob = this.file.slice((n - 1) * partSize, n * partSize);
    const attempt = (tries: number): Promise<string> =>
      new Promise<string>((resolve, reject) => {
        // XHR (not fetch) for upload progress events.
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", url);
        xhr.upload.onprogress = (e) => {
          this.inflight.set(n, e.loaded);
          this.emit("uploading");
        };
        xhr.onload = () => {
          this.inflight.delete(n);
          const etag = xhr.getResponseHeader("ETag");
          if (xhr.status >= 200 && xhr.status < 300 && etag) resolve(etag);
          else if (xhr.status >= 200 && xhr.status < 300) reject(new Error("Storage did not expose the ETag header; check the bucket CORS settings."));
          else reject(new RetryableError(`Part ${n} failed with HTTP ${xhr.status}`));
        };
        xhr.onerror = () => {
          this.inflight.delete(n);
          reject(new RetryableError(`Network error on part ${n}`));
        };
        xhr.onabort = () => {
          this.inflight.delete(n);
          reject(new DOMException("Aborted", "AbortError"));
        };
        this.ctrl.signal.addEventListener("abort", () => xhr.abort(), { once: true });
        xhr.send(blob);
      }).catch(async (err) => {
        if (err instanceof RetryableError && tries < MAX_TRIES && !this.ctrl.signal.aborted) {
          await new Promise((r) => setTimeout(r, 1000 * 2 ** tries));
          return attempt(tries + 1);
        }
        throw err;
      });
    return attempt(1);
  }

  pause() {
    this.paused = true;
    this.ctrl.abort();
  }

  resume() {
    return this.run();
  }

  async cancel() {
    this.paused = true;
    this.ctrl.abort();
    if (this.init) await api(`/api/admin/uploads/${this.init.uploadId}/abort`, {});
  }
}

class RetryableError extends Error {}
export class PausedError extends Error {}

export function fmtBytes(n: number) {
  if (n < 1e3) return `${n} B`;
  if (n < 1e6) return `${(n / 1e3).toFixed(0)} KB`;
  if (n < 1e9) return `${(n / 1e6).toFixed(1)} MB`;
  return `${(n / 1e9).toFixed(2)} GB`;
}

export function fmtEta(s: number | null) {
  if (s === null || !isFinite(s)) return "-";
  if (s < 60) return `${Math.ceil(s)} s`;
  if (s < 3600) return `${Math.ceil(s / 60)} min`;
  return `${Math.floor(s / 3600)} h ${Math.ceil((s % 3600) / 60)} min`;
}
