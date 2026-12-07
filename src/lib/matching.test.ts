import { describe, expect, it } from "vitest";
import { cleanFileName, rankCandidates, similarity } from "./matching";

describe("cleanFileName", () => {
  it.each([
    ["Some.Movie.2019.1080p.BluRay.x264.mp4", "Some Movie", 2019],
    ["Spirited_Away_(2001)_[1080p]_[BD].mp4", "Spirited Away", 2001],
    ["[SubGroup] Your Name (2016) [BD 1080p HEVC FLAC].mkv", "Your Name", 2016],
    ["Blade Runner 2049 (2017) 2160p.mp4", "Blade Runner 2049", 2017],
    ["2001 A Space Odyssey 1968.mp4", "2001 A Space Odyssey", 1968],
    ["Akira.mp4", "Akira", null],
    ["Perfect.Blue.1997.REMASTERED.720p.WEB-DL.AAC.mp4", "Perfect Blue", 1997],
    ["/home/me/films/Paprika - 2006 - x265-GRP.mp4", "Paprika", 2006],
  ])("%s", (input, title, year) => {
    expect(cleanFileName(input)).toEqual({ title, year });
  });
});

describe("similarity", () => {
  it("ignores case, punctuation and leading articles", () => {
    expect(similarity("The Matrix", "matrix")).toBe(1);
    expect(similarity("Spider-Man: No Way Home", "spider man no way home")).toBe(1);
  });
  it("tolerates small typos", () => {
    expect(similarity("Spirted Away", "Spirited Away")).toBeGreaterThan(0.85);
  });
});

describe("rankCandidates", () => {
  const results = [
    { id: 129, title: "Spirited Away", original_title: "千と千尋の神隠し", release_date: "2001-07-20" },
    { id: 999, title: "Spirited Away: Live on Stage", original_title: "千と千尋の神隠し", release_date: "2022-03-01" },
  ];
  it("auto-matches a clear winner with the right year", () => {
    const r = rankCandidates({ title: "Spirited Away", year: 2001 }, results);
    expect(r.best?.id).toBe(129);
    expect(r.auto).toBe(true);
  });
  it("sends close calls to review", () => {
    const r = rankCandidates({ title: "Halloween", year: null }, [
      { id: 1, title: "Halloween", original_title: "Halloween", release_date: "1978-10-25" },
      { id: 2, title: "Halloween", original_title: "Halloween", release_date: "2018-10-18" },
    ]);
    expect(r.auto).toBe(false);
  });
  it("matches on the original title", () => {
    const r = rankCandidates({ title: "Sen to Chihiro no Kamikakushi", year: 2001 }, [
      { id: 129, title: "Spirited Away", original_title: "Sen to Chihiro no Kamikakushi", release_date: "2001-07-20" },
    ]);
    expect(r.auto).toBe(true);
  });
  it("does not auto-match a weak result", () => {
    expect(rankCandidates({ title: "Unknown Film", year: 2010 }, results).auto).toBe(false);
  });
});
