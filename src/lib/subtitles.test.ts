import { describe, expect, it } from "vitest";
import { decodeSubtitle, guessLanguage, toWebVtt } from "./subtitles";

describe("toWebVtt", () => {
  it("converts SRT (CRLF, BOM, comma times, tags)", () => {
    const srt = "﻿1\r\n00:00:01,000 --> 00:00:02,500\r\n{\\an8}Hello\r\n<i>there</i>\r\n\r\n2\r\n0:00:03,2 --> 0:00:04,000\r\nBye\r\n";
    expect(toWebVtt(srt)).toBe("WEBVTT\n\n00:00:01.000 --> 00:00:02.500\nHello\n<i>there</i>\n\n00:00:03.200 --> 00:00:04.000\nBye\n");
  });
  it("keeps VTT as VTT, with cue settings and short times", () => {
    const vtt = "WEBVTT\n\nSTYLE\n::cue { color: yellow }\n\nintro\n00:01.000 --> 00:02.000 line:0\nHi";
    expect(toWebVtt(vtt)).toBe("WEBVTT\n\nSTYLE\n::cue { color: yellow }\n\n00:00:01.000 --> 00:00:02.000 line:0\nHi\n");
  });
  it("rejects files without cues", () => expect(() => toWebVtt("just some text")).toThrow(/No subtitle lines/));
});

describe("decodeSubtitle", () => {
  it("reads UTF-8 and falls back to Windows-1252", () => {
    expect(decodeSubtitle(new TextEncoder().encode("नमस्ते"))).toBe("नमस्ते");
    expect(decodeSubtitle(new Uint8Array([0x43, 0x61, 0x66, 0xe9]))).toBe("Café");
  });
});

describe("guessLanguage", () => {
  it.each([["F1_ The Movie.en.srt", "en"], ["Movie.2020.eng.srt", "en"], ["Movie_Hindi.srt", "hi"], ["movie.hin.vtt", "hi"], ["Film [ara].srt", "ar"], ["movie.srt", null]])("%s -> %s", (n, want) => expect(guessLanguage(n)).toBe(want));
});
