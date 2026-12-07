import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { isBlockedAddress } from "./net-guard";

// Outbound HTTP for admin-supplied server URLs. Every resolved address is checked inside the socket's
// own DNS lookup, so the address we check is the address we connect to (no DNS-rebinding window).
// Redirects are never followed. Responses are size-capped and time-limited.

export type FetchPolicy = { allowPrivate: boolean; timeoutMs?: number; maxBytes?: number };
export type SafeRequest = { method?: string; headers?: Record<string, string>; body?: string };
export type SafeResponse = { status: number; headers: http.IncomingHttpHeaders; text: string };

export class SourceHttpError extends Error {
  constructor(
    message: string,
    public status?: number,
    public code?: "blocked" | "timeout" | "too_large" | "network" | "http" | "auth" | "redirect",
  ) {
    super(message);
  }
}

function guardedLookup(allowPrivate: boolean): LookupFunction {
  return (hostname, options, callback) => {
    dns.lookup(hostname, { all: true, family: options.family as number | undefined }, (err, addresses) => {
      if (err) return callback(err, "", 4);
      const list = addresses as dns.LookupAddress[];
      if (!list.length) return callback(new Error(`No address for ${hostname}`), "", 4);
      if (!allowPrivate && list.some((a) => isBlockedAddress(a.address))) {
        const e = Object.assign(new Error(`${hostname} resolves to a private or reserved address`), { code: "EBLOCKED" });
        return callback(e, "", 4);
      }
      if ((options as { all?: boolean }).all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
      callback(null, list[0].address, list[0].family);
    });
  };
}

export function safeFetch(url: string, req: SafeRequest, policy: FetchPolicy): Promise<SafeResponse> {
  const u = new URL(url);
  const timeoutMs = policy.timeoutMs ?? 15_000;
  const maxBytes = policy.maxBytes ?? 50 * 1024 * 1024;
  if (u.protocol !== "https:" && !(policy.allowPrivate && u.protocol === "http:")) {
    return Promise.reject(new SourceHttpError("Only https:// URLs are allowed", undefined, "blocked"));
  }
  const host = u.hostname.replace(/^\[|\]$/g, "");
  // Node skips the lookup hook for IP literals, so check those here.
  if (isIP(host) && !policy.allowPrivate && isBlockedAddress(host)) {
    return Promise.reject(new SourceHttpError("Private, local and reserved addresses aren't allowed", undefined, "blocked"));
  }
  const lib = u.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const r = lib.request(
      u,
      { method: req.method ?? "GET", headers: req.headers, lookup: guardedLookup(policy.allowPrivate), timeout: timeoutMs, agent: false },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          return reject(new SourceHttpError(`The server redirected (HTTP ${status}); use the final URL instead`, status, "redirect"));
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > maxBytes) {
            r.destroy();
            reject(new SourceHttpError("Response too large", status, "too_large"));
          } else chunks.push(c);
        });
        res.on("end", () => resolve({ status, headers: res.headers, text: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", (e) => reject(new SourceHttpError(e.message, status, "network")));
      },
    );
    const deadline = setTimeout(() => r.destroy(new SourceHttpError("The server took too long to answer", undefined, "timeout")), timeoutMs);
    r.on("close", () => clearTimeout(deadline));
    r.on("timeout", () => r.destroy(new SourceHttpError("The server took too long to answer", undefined, "timeout")));
    r.on("error", (e: Error & { code?: string }) => {
      if (e instanceof SourceHttpError) return reject(e);
      if (e.code === "EBLOCKED") return reject(new SourceHttpError(e.message, undefined, "blocked"));
      reject(new SourceHttpError(`Could not reach the server: ${e.code ?? e.message}`, undefined, "network"));
    });
    if (req.body) r.write(req.body);
    r.end();
  });
}
