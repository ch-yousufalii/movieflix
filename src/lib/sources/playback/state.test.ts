import { describe, expect, it } from "vitest";
import { playbackState } from "./state";

const good = { hasMetadata: true, hasMedia: true, licenceStatus: "verified_public_domain", playbackEnabled: true, removedAt: null };
const conn = { enabled: true, status: "ok" };

describe("playbackState", () => {
  it("is playable only when every condition holds", () => {
    expect(playbackState(good, conn, true).playbackAuthorized).toBe(true);
  });
  it.each([
    ["metadata-only provider", good, conn, false],
    ["no media file", { ...good, hasMedia: false }, conn, true],
    ["unverified licence", { ...good, licenceStatus: "unverified" }, conn, true],
    ["rejected licence", { ...good, licenceStatus: "rejected" }, conn, true],
    ["playback not switched on", { ...good, playbackEnabled: false }, conn, true],
    ["removed from source", { ...good, removedAt: new Date() }, conn, true],
    ["connection disabled", good, { enabled: false, status: "ok" }, true],
    ["credentials expired", good, { enabled: true, status: "auth_expired" }, true],
  ] as const)("not playable: %s", (_label, item, c, canPlay) => {
    const s = playbackState(item, c, canPlay);
    expect(s.playbackAuthorized).toBe(false);
    expect(s.reasons.length).toBeGreaterThan(0);
  });
  it("keeps the facts separate", () => {
    const s = playbackState({ ...good, licenceStatus: "unknown", playbackEnabled: false }, conn, true);
    expect(s).toMatchObject({ metadataAvailable: true, mediaAvailable: true, licenceVerified: false, playbackAuthorized: false });
  });
  it("can ignore the toggle when deciding whether it may be switched on", () => {
    expect(playbackState({ ...good, playbackEnabled: false }, conn, true, { ignoreToggle: true }).playbackAuthorized).toBe(true);
  });
});
