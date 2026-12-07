// Turns any movie file into an MP4 the site accepts: H.264 video, AAC audio, fast start.
//
//   pnpm prepare-video <file|folder|zip> [...more] [--lang hin] [--out ready] [--cpu]
//
// - .zip files are unpacked first (the largest video inside is used).
// - Streams that are already right are copied (seconds); others are converted:
//   HEVC/10-bit/other video -> H.264 (NVIDIA GPU when available, else x264);
//   AC3/DTS/E-AC3/Opus/MP3 audio -> AAC stereo.
// - Browsers play one audio track, so dual-audio files keep one: --lang picks it
//   (e.g. hin, eng, jpn); otherwise the file's default track.
// - Output goes to ./ready/<name>.mp4 and is checked with the same rules as the upload page.
// Needs ffmpeg, ffprobe and unzip on the PATH.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { open } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { inspectMp4, judgeMp4 } from "../src/lib/mp4";

const VIDEO = /\.(mp4|m4v|mkv|mov|avi|webm|ts|m2ts|wmv|flv)$/i;

type Stream = { index: number; codec_type: string; codec_name: string; pix_fmt?: string; profile?: string; channels?: number; tags?: { language?: string; title?: string }; disposition?: { default?: number } };

function args() {
  const a = process.argv.slice(2);
  const opt = { lang: "", out: "ready", cpu: false, inputs: [] as string[] };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === "--lang") opt.lang = (a[++i] ?? "").toLowerCase();
    else if (a[i] === "--out") opt.out = a[++i] ?? "ready";
    else if (a[i] === "--cpu") opt.cpu = true;
    else if (a[i] === "-h" || a[i] === "--help") usage(0);
    else opt.inputs.push(a[i]);
  }
  if (!opt.inputs.length) usage(1);
  return opt;
}

function usage(code: number): never {
  console.log(`Usage: pnpm prepare-video <file|folder|zip> [...] [--lang hin] [--out ready] [--cpu]
  --lang  audio language to keep for dual-audio files (ISO code: hin, eng, jpn, tam, tel…)
  --out   output folder (default: ./ready)
  --cpu   don't use the GPU encoder`);
  process.exit(code);
}

function need(cmd: string) {
  try {
    execFileSync(cmd, ["-version"], { stdio: "ignore" });
  } catch {
    try {
      execFileSync(cmd, ["-v"], { stdio: "ignore" });
    } catch {
      console.error(`✗ ${cmd} is not installed. On Ubuntu: sudo apt install ffmpeg unzip`);
      process.exit(1);
    }
  }
}

function collect(inputs: string[]) {
  const files: string[] = [];
  for (const i of inputs) {
    const p = resolve(i);
    if (!existsSync(p)) console.error(`✗ Not found: ${i}`);
    else if (statSync(p).isDirectory()) for (const f of readdirSync(p).sort()) { if (VIDEO.test(f) || /\.zip$/i.test(f)) files.push(join(p, f)); }
    else files.push(p);
  }
  return files;
}

/** Extracts the largest video from a zip into `work`, returns its path. */
function unzipLargest(zip: string, work: string) {
  const listing = execFileSync("unzip", ["-Z", "-l", zip], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  // Lines look like: -rw-r--r--  3.0 unx 123456 bx 120000 defN 24-Jan-01 12:00 path/to/file.mkv
  let best: { name: string; size: number } | null = null;
  for (const line of listing.split("\n")) {
    const m = /^\S+\s+\S+\s+\S+\s+(\d+)\s+\S+\s+\d+\s+\S+\s+\S+\s+\S+\s+(.+)$/.exec(line.trim());
    if (m && VIDEO.test(m[2]) && !m[2].startsWith("__MACOSX/") && (!best || Number(m[1]) > best.size)) best = { name: m[2], size: Number(m[1]) };
  }
  if (!best) throw new Error("no video file inside the zip");
  console.log(`  unzipping ${best.name} (${(best.size / 1e9).toFixed(2)} GB)…`);
  execFileSync("unzip", ["-o", "-j", "-q", zip, best.name, "-d", work], { stdio: "inherit" });
  return join(work, basename(best.name));
}

function probe(file: string): { streams: Stream[]; duration: number } {
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=index,codec_type,codec_name,pix_fmt,profile,channels:stream_tags=language,title:stream_disposition=default:format=duration", "-of", "json", file], { encoding: "utf8" });
  const j = JSON.parse(out);
  return { streams: j.streams ?? [], duration: Number(j.format?.duration) || 0 };
}

let gpuOk: boolean | undefined;
function gpuEncoderWorks() {
  if (gpuOk !== undefined) return gpuOk;
  try {
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=24", "-t", "0.5", "-c:v", "h264_nvenc", "-f", "null", "-"], { stdio: "ignore", timeout: 20_000 });
    gpuOk = true;
  } catch {
    gpuOk = false;
  }
  return gpuOk;
}

function pickAudio(streams: Stream[], lang: string) {
  const audio = streams.filter((s) => s.codec_type === "audio");
  if (!audio.length) return null;
  const byLang = lang ? audio.find((s) => (s.tags?.language ?? "").toLowerCase().startsWith(lang) || (s.tags?.title ?? "").toLowerCase().includes(lang === "hin" ? "hindi" : lang)) : undefined;
  if (lang && !byLang) console.log(`  ! no "${lang}" audio track; available: ${audio.map((s) => s.tags?.language ?? "und").join(", ")}. Using the default.`);
  return byLang ?? audio.find((s) => s.disposition?.default) ?? audio[0];
}

function run(cmd: string, argv: string[], duration: number) {
  return new Promise<void>((done, fail) => {
    const p = spawn(cmd, argv, { stdio: ["ignore", "pipe", "pipe"] });
    let err = "";
    let last = -1;
    p.stdout.on("data", (b: Buffer) => {
      const m = /out_time_us=(\d+)/.exec(b.toString());
      if (m && duration > 0) {
        const pct = Math.min(100, Math.floor(Number(m[1]) / 1e6 / duration * 100));
        if (pct !== last) { last = pct; process.stdout.write(`\r  converting… ${pct}%   `); }
      }
    });
    p.stderr.on("data", (b: Buffer) => { err = (err + b.toString()).slice(-4000); });
    p.on("close", (code) => { process.stdout.write("\r"); if (code === 0) done(); else fail(new Error(err.trim().split("\n").slice(-4).join("\n"))); });
  });
}

async function check(file: string) {
  const fh = await open(file, "r");
  try {
    const size = (await fh.stat()).size;
    const info = await inspectMp4(async (o, l) => { const b = Buffer.alloc(l); const { bytesRead } = await fh.read(b, 0, l, o); return new Uint8Array(b.buffer, b.byteOffset, bytesRead); }, size);
    return { info, ...judgeMp4(info) };
  } finally {
    await fh.close();
  }
}

async function prepare(input: string, opt: ReturnType<typeof args>) {
  console.log(`\n▶ ${basename(input)}`);
  let work: string | null = null;
  let src = input;
  try {
    if (/\.zip$/i.test(input)) {
      work = mkdtempSync(join(resolve(opt.out), ".unzip-"));
      src = unzipLargest(input, work);
    }
    const { streams, duration } = probe(src);
    const video = streams.find((s) => s.codec_type === "video" && s.codec_name !== "mjpeg" && s.codec_name !== "png");
    if (!video) throw new Error("no video stream found");
    const audio = pickAudio(streams, opt.lang);

    const copyVideo = video.codec_name === "h264" && (video.pix_fmt ?? "yuv420p") === "yuv420p";
    const copyAudio = !!audio && audio.codec_name === "aac";
    const gpu = !copyVideo && !opt.cpu && gpuEncoderWorks();

    const out = join(resolve(opt.out), basename(src).replace(/\.[^.]+$/, "") + ".mp4");
    const tmp = out + ".part.mp4";
    const vArgs = copyVideo
      ? ["-c:v", "copy"]
      : gpu
        ? ["-c:v", "h264_nvenc", "-preset", "p5", "-rc", "vbr", "-cq", "21", "-b:v", "0", "-profile:v", "high", "-pix_fmt", "yuv420p"]
        : ["-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-profile:v", "high", "-pix_fmt", "yuv420p"];
    const aArgs = !audio ? [] : copyAudio ? ["-c:a", "copy"] : ["-c:a", "aac", "-b:a", "192k", "-ac", "2"];

    console.log(`  video: ${video.codec_name}${video.pix_fmt ? ` (${video.pix_fmt})` : ""} → ${copyVideo ? "copy" : `H.264 (${gpu ? "GPU" : "CPU"})`}`);
    console.log(`  audio: ${audio ? `${audio.codec_name} ${audio.tags?.language ?? ""} ${audio.channels ?? ""}ch → ${copyAudio ? "copy" : "AAC stereo"}` : "none"}`);
    if (video.pix_fmt?.includes("10")) console.log("  ! 10-bit source: colours of HDR films may look flatter after conversion.");

    const started = Date.now();
    await run("ffmpeg", [
      "-hide_banner", "-y", "-nostats", "-progress", "pipe:1", "-i", src,
      "-map", `0:${video.index}`, ...(audio ? ["-map", `0:${audio.index}`] : []),
      ...vArgs, ...aArgs, "-sn", "-dn", "-map_chapters", "-1", "-movflags", "+faststart", "-f", "mp4", tmp,
    ], duration);
    rmSync(out, { force: true });
    execFileSync("mv", [tmp, out]);

    const verdict = await check(out);
    const mins = ((Date.now() - started) / 60000).toFixed(1);
    const size = (statSync(out).size / 1e9).toFixed(2);
    if (verdict.problems.length) {
      console.log(`  ✗ ${out} was written but still fails: ${verdict.problems.join(" ")}`);
      return false;
    }
    console.log(`  ✓ ready to upload: ${out} (${size} GB, ${verdict.info.width}×${verdict.info.height}, ${mins} min)`);
    return true;
  } catch (err) {
    console.log(`  ✗ ${err instanceof Error ? err.message : err}`);
    return false;
  } finally {
    if (work) rmSync(work, { recursive: true, force: true });
  }
}

async function main() {
  const opt = args();
  need("ffmpeg");
  need("ffprobe");
  const files = collect(opt.inputs);
  if (files.some((f) => /\.zip$/i.test(f))) need("unzip");
  if (!files.length) usage(1);
  mkdirSync(resolve(opt.out), { recursive: true });
  let ok = 0;
  for (const f of files) if (await prepare(f, opt)) ok++;
  console.log(`\n${ok} of ${files.length} ready in ${resolve(opt.out)}`);
  process.exit(ok === files.length ? 0 : 1);
}

void main();
