import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptJson, encryptJson } from "./secrets";

const key = randomBytes(32).toString("hex");

describe("credential encryption", () => {
  it("round-trips and never contains the plaintext", () => {
    const enc = encryptJson({ apiKey: "supersecretvalue123" }, key);
    expect(enc).not.toContain("supersecret");
    expect(decryptJson(enc, key)).toEqual({ apiKey: "supersecretvalue123" });
  });
  it("uses a fresh IV each time", () => {
    expect(encryptJson({ a: 1 }, key)).not.toBe(encryptJson({ a: 1 }, key));
  });
  it("fails with the wrong key", () => {
    expect(() => decryptJson(encryptJson({ a: 1 }, key), randomBytes(32).toString("hex"))).toThrow();
  });
  it("detects tampering", () => {
    const parts = encryptJson({ a: 1 }, key).split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => decryptJson(parts.join("."), key)).toThrow();
  });
});
