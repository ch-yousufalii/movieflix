import { safeFetch, SourceHttpError, type FetchPolicy } from "./safe-fetch";
import { SourceAuthError, type Http } from "./types";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * JSON client for providers. `beforeRequest` is the per-connection rate limiter. Never logs URLs or
 * headers (they can carry tokens).
 */
export function makeHttp(policy: FetchPolicy, beforeRequest?: () => Promise<void>): Http {
  return {
    async json<T>(url: string, init: { method?: string; headers?: Record<string, string>; body?: unknown } = {}) {
      const headers: Record<string, string> = { Accept: "application/json", "User-Agent": "MovieFlix-MediaSources/1.0", ...init.headers };
      const body = init.body === undefined ? undefined : typeof init.body === "string" ? init.body : JSON.stringify(init.body);
      if (body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
      for (let attempt = 0; ; attempt++) {
        await beforeRequest?.();
        let res;
        try {
          res = await safeFetch(url, { method: init.method, headers, body }, { timeoutMs: 30_000, ...policy });
        } catch (err) {
          // Timeouts and dropped connections are usually transient; blocked addresses and redirects are not.
          const code = (err as SourceHttpError).code;
          if ((code === "timeout" || code === "network") && attempt < 2 && (init.method ?? "GET") === "GET") {
            await sleep(1000 * 2 ** attempt);
            continue;
          }
          throw err;
        }
        if (res.status === 401 || res.status === 403) throw new SourceAuthError(`The server rejected the credentials (HTTP ${res.status})`);
        if ((res.status === 429 || res.status >= 500) && attempt < 3) {
          const retryAfter = Number(res.headers["retry-after"]);
          await sleep(retryAfter > 0 && retryAfter < 30 ? retryAfter * 1000 : 500 * 2 ** attempt);
          continue;
        }
        if (res.status < 200 || res.status >= 300) throw new SourceHttpError(`The server answered HTTP ${res.status}`, res.status, "http");
        if (!res.text) return undefined as T;
        try {
          return JSON.parse(res.text) as T;
        } catch {
          throw new SourceHttpError("The server didn't answer with JSON. Check the URL points at the right app.", res.status, "http");
        }
      }
    },
  };
}
