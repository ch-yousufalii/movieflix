import { it, expect } from "vitest";
import { toVtt } from "./subtitles.mjs";

it("converts numbered SRT cues and preserves Unicode",()=>{
  const srt="\uFEFF1\r\n00:00:01,100 --> 00:00:02,200\r\nسلام\r\n\r\n2\r\n00:00:02,300 --> 00:00:03,400\r\nHello";
  expect(toVtt(Buffer.from(srt)).toString()).toBe("WEBVTT\n\n00:00:01.100 --> 00:00:02.200\nسلام\n\n00:00:02.300 --> 00:00:03.400\nHello\n");
});

it("accepts WebVTT with short timestamps and cue IDs",()=>{
  expect(toVtt(Buffer.from("WEBVTT\n\ncue\n00:01.000 --> 00:02.000\nHello")).toString()).toContain("00:00:01.000 --> 00:00:02.000\nHello");
});

it.each(["WEBVTT","", "1\n00:00:02,000 --> 00:00:01,000\nTest","Bad data","00:00.000 --> 00:05.000"])("rejects invalid subtitles %s",value=>{
  expect(()=>toVtt(Buffer.from(value))).toThrow(/UTF-8/);
});
