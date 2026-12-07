import { describe, expect, it } from "vitest";
import { formatBytes } from "./format";

describe("formatBytes", () => {
  it("formats decimal units", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(7_000_000)).toBe("7.00 MB");
    expect(formatBytes(10e9)).toBe("10.0 GB");
  });
});
