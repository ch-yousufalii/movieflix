import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { inspectMp4, fileReader } from "./mp4";
import { unzipVideo, ZipError } from "./unzip";

const good = readFileSync("e2e/fixtures/good.mp4");
const dir = mkdtempSync(join(tmpdir(), "unzip-test-"));

/** Builds a zip with Python's zipfile. `files` maps entry name -> fixture path or literal text. */
function makeZip(name: string, files: Record<string, string>, method: "stored" | "deflated", zip64 = false) {
  const out = join(dir, name);
  const script = `
import sys, json, zipfile
out, files, method, z64 = sys.argv[1], json.loads(sys.argv[2]), sys.argv[3], sys.argv[4] == "1"
comp = zipfile.ZIP_STORED if method == "stored" else zipfile.ZIP_DEFLATED
with zipfile.ZipFile(out, "w", comp) as z:
    for name, src in files.items():
        data = open(src, "rb").read() if src.startswith("e2e/") else src.encode()
        with z.open(name, "w", force_zip64=z64) as f:
            f.write(data)
`;
  execFileSync("python3", ["-I", "-c", script, out, JSON.stringify(files), method, zip64 ? "1" : "0"], { cwd: process.cwd() });
  return new File([readFileSync(out)], name, { type: "application/zip" });
}

describe("unzipVideo", () => {
  it("slices a stored video straight out of the zip", async () => {
    const zip = makeZip("stored.zip", { "readme.txt": "hi", "Movie (2020)/Movie.2020.1080p.mp4": "e2e/fixtures/good.mp4" }, "stored");
    const f = await unzipVideo(zip);
    expect(f.name).toBe("Movie.2020.1080p.mp4");
    expect(f.type).toBe("video/mp4");
    expect(new Uint8Array(await f.arrayBuffer())).toEqual(new Uint8Array(good));
  });

  it("decompresses a deflated video and the result is a readable MP4", async () => {
    const zip = makeZip("deflated.zip", { "Movie.mp4": "e2e/fixtures/good.mp4" }, "deflated");
    const seen: number[] = [];
    const f = await unzipVideo(zip, (done) => seen.push(done));
    expect(f.size).toBe(good.length);
    expect(seen.at(-1)).toBe(good.length);
    const info = await inspectMp4(fileReader(f), f.size);
    expect(info.videoCodec).toBe("h264");
  });

  it("reads ZIP64 entries", async () => {
    const zip = makeZip("z64.zip", { "Movie.mp4": "e2e/fixtures/good.mp4" }, "stored", true);
    expect((await unzipVideo(zip)).size).toBe(good.length);
  });

  it("picks the largest video and ignores macOS metadata", async () => {
    const zip = makeZip("pick.zip", { "__MACOSX/._Movie.mp4": "junk", "sample.mp4": "e2e/fixtures/hevc.mp4", "Movie.mp4": "e2e/fixtures/good.mp4" }, "stored");
    const f = await unzipVideo(zip);
    expect(f.name).toBe(readFileSync("e2e/fixtures/hevc.mp4").length > good.length ? "sample.mp4" : "Movie.mp4");
  });

  it("explains when there is no video inside", async () => {
    const zip = makeZip("none.zip", { "notes.txt": "nothing here" }, "deflated");
    await expect(unzipVideo(zip)).rejects.toThrow(ZipError);
    await expect(unzipVideo(zip)).rejects.toThrow(/No video file/);
  });

  it("rejects files that are not zips", async () => {
    await expect(unzipVideo(new File([good], "movie.zip"))).rejects.toThrow(/valid \.zip/);
  });
});
