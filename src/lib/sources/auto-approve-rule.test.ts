import { describe, expect, it } from "vitest";
import { chooseAutoFile, usCutoffYear } from "./auto-approve-rule";

describe("auto-approval rule", () => {
  it("uses the US 95-year term", () => {
    expect(usCutoffYear(new Date("2026-11-30"))).toBe(1930);
    expect(usCutoffYear(new Date("2027-01-01"))).toBe(1931);
  });
  it("plays the only file", () => expect(chooseAutoFile([{ name: "a.mp4" }])).toBe("a.mp4"));
  it("picks the largest copy when files are the same film", () => {
    expect(chooseAutoFile([
      { name: "film_512kb.mp4", sizeBytes: 400, durationSeconds: 5922 },
      { name: "film.mp4", sizeBytes: 600, durationSeconds: 5922.3 },
    ])).toBe("film.mp4");
  });
  it("leaves serials (different-length parts) for the admin", () => {
    expect(chooseAutoFile([
      { name: "part1.mp4", sizeBytes: 300, durationSeconds: 3100 },
      { name: "part2.mp4", sizeBytes: 200, durationSeconds: 1900 },
    ])).toBeNull();
  });
  it("needs durations to compare copies", () => expect(chooseAutoFile([{ name: "a.mp4" }, { name: "b.mp4" }])).toBeNull());
  it("no files, nothing to play", () => expect(chooseAutoFile([])).toBeNull());
});
