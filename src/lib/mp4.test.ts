import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { inspectMp4, judgeMp4, Mp4Error, type ByteReader } from "./mp4";

function load(name: string) {
  const buf = new Uint8Array(readFileSync(`e2e/fixtures/${name}`));
  let reads = 0;
  const read: ByteReader = async (o, l) => {
    reads++;
    return buf.slice(o, o + l);
  };
  return { buf, read, reads: () => reads };
}

describe("inspectMp4", () => {
  it("reads a fast-start H.264/AAC file", async () => {
    const f = load("good.mp4");
    const info = await inspectMp4(f.read, f.buf.length);
    expect(info).toMatchObject({ faststart: true, videoCodec: "h264", audioCodec: "aac", width: 640, height: 360 });
    expect(info.durationSeconds).toBeCloseTo(12, 0);
    expect(judgeMp4(info)).toEqual({ problems: [], warnings: [] });
  });

  it("flags an index at the end with the ffmpeg fix", async () => {
    const f = load("slowstart.mp4");
    const info = await inspectMp4(f.read, f.buf.length);
    expect(info.faststart).toBe(false);
    const { problems, warnings } = judgeMp4(info);
    expect(problems).toEqual([]);
    expect(warnings[0]).toContain("-movflags +faststart");
  });

  it("rejects HEVC video and MP3 audio", async () => {
    for (const [name, msg] of [["hevc.mp4", "H.264"], ["mp3audio.mp4", "AAC"]]) {
      const f = load(name);
      const { problems } = judgeMp4(await inspectMp4(f.read, f.buf.length));
      expect(problems.join(" ")).toContain(msg);
    }
  });

  it("rejects a file that is not an MP4", async () => {
    const f = load("notvideo.mp4");
    await expect(inspectMp4(f.read, f.buf.length)).rejects.toBeInstanceOf(Mp4Error);
  });
});
