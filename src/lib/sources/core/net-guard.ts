import { BlockList, isIP } from "node:net";

// Addresses a server-side request to an admin-supplied URL must never reach (SSRF). Pure, unit tested.
const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [
  ["::", 128], ["::1", 128], ["64:ff9b::", 96], ["64:ff9b:1::", 48], ["100::", 64], ["2001::", 23], ["2001:db8::", 32],
  ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8],
] as const) blocked.addSubnet(net, prefix, "ipv6");

/** True when the address is loopback, private, link-local, CGNAT, documentation, multicast or reserved. */
export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return blocked.check(address, "ipv4");
  if (family === 6) {
    const lower = address.toLowerCase();
    // IPv4-mapped (::ffff:a.b.c.d or ::ffff:7f00:1) and IPv4-compatible forms: judge the embedded IPv4.
    const mapped = /^(?:0*:)*:?ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower)?.[1];
    if (mapped) return isBlockedAddress(mapped);
    const hexMapped = /^(?:0*:)*:?ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(lower);
    if (hexMapped) {
      const n = (parseInt(hexMapped[1], 16) << 16) | parseInt(hexMapped[2], 16);
      return isBlockedAddress([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join("."));
    }
    if (lower.startsWith("::ffff:")) return true; // any other mapped spelling: refuse rather than guess
    return blocked.check(address, "ipv6");
  }
  return true; // not an IP at all
}

export type UrlPolicy = { allowPrivate: boolean };

/**
 * Validates an admin-supplied server URL and returns its normalised origin + path (no query, no hash,
 * no credentials). Throws a readable error. DNS is checked again at connect time by safeFetch.
 */
export function normaliseServerUrl(input: string, policy: UrlPolicy): string {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new Error("Enter a full URL, like https://media.example.com");
  }
  if (url.protocol !== "https:" && !(policy.allowPrivate && url.protocol === "http:")) throw new Error("The server URL must start with https://");
  if (url.username || url.password) throw new Error("Don't put a username or password in the URL");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!policy.allowPrivate) {
    if (isIP(host) && isBlockedAddress(host)) throw new Error("Private, local and reserved addresses aren't allowed");
    if (/^(localhost|.*\.localhost|.*\.local|.*\.internal|.*\.lan|.*\.home\.arpa)$/i.test(host)) throw new Error("Local host names aren't allowed");
  }
  return (url.origin + url.pathname).replace(/\/+$/, "");
}
