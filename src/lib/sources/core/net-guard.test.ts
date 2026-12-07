import { describe, expect, it } from "vitest";
import { isBlockedAddress, normaliseServerUrl } from "./net-guard";

describe("isBlockedAddress (SSRF)", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.10", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "198.18.0.5"])("blocks %s", (ip) => {
    expect(isBlockedAddress(ip)).toBe(true);
  });
  it.each(["::1", "::", "fe80::1", "fc00::1", "fd12:3456::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:169.254.169.254", "64:ff9b::a00:1", "ff02::1"])("blocks IPv6 %s", (ip) => {
    expect(isBlockedAddress(ip)).toBe(true);
  });
  it.each(["93.184.216.34", "1.1.1.1", "172.32.0.1", "2606:4700:4700::1111", "::ffff:1.1.1.1"])("allows public %s", (ip) => {
    expect(isBlockedAddress(ip)).toBe(false);
  });
  it("treats non-IPs as blocked", () => expect(isBlockedAddress("example.com")).toBe(true));
});

describe("normaliseServerUrl", () => {
  const strict = { allowPrivate: false };
  it("keeps origin and path, drops query, hash and trailing slash", () => {
    expect(normaliseServerUrl(" https://media.example.com/jellyfin/?x=1#y ", strict)).toBe("https://media.example.com/jellyfin");
  });
  it("requires https in production policy", () => expect(() => normaliseServerUrl("http://media.example.com", strict)).toThrow(/https/));
  it("refuses credentials in the URL", () => expect(() => normaliseServerUrl("https://u:p@media.example.com", strict)).toThrow(/username/));
  it.each(["https://127.0.0.1:8096", "https://[::1]", "https://169.254.169.254", "https://localhost:7878", "https://nas.local", "https://box.lan", "https://x.internal"])("refuses %s", (u) => {
    expect(() => normaliseServerUrl(u, strict)).toThrow();
  });
  it("allows http and localhost only with the dev policy", () => {
    expect(normaliseServerUrl("http://localhost:8096", { allowPrivate: true })).toBe("http://localhost:8096");
  });
  it("refuses other schemes even in dev", () => expect(() => normaliseServerUrl("file:///etc/passwd", { allowPrivate: true })).toThrow());
});
