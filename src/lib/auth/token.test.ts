import { describe, expect, it } from "vitest";
import { signSession, verifySession } from "./token";

const secret = "x".repeat(32);

describe("session token", () => {
  it("round-trips a valid token", async () => {
    const t = await signSession("owner", secret);
    expect(await verifySession(t, secret)).toBe("owner");
  });
  it("rejects a wrong secret, junk and missing tokens", async () => {
    const t = await signSession("owner", secret);
    expect(await verifySession(t, "y".repeat(32))).toBeNull();
    expect(await verifySession("junk", secret)).toBeNull();
    expect(await verifySession(undefined, secret)).toBeNull();
  });
});
