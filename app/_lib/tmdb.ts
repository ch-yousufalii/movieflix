import "server-only";
import { env } from "./env";
import { log } from "./log";

export class TmdbError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function tmdbFetch<T>(path: string, params: Record<string, string | undefined> = {}): Promise<T> {
  const { TMDB_READ_TOKEN, TMDB_API_KEY, TMDB_API_BASE } = env();
  if (!TMDB_READ_TOKEN && !TMDB_API_KEY) throw new Error("Missing environment variables: TMDB_API_KEY or TMDB_READ_TOKEN");
  const url = new URL(TMDB_API_BASE + path);
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
  const headers: Record<string, string> = { Accept: "application/json" };
  if (TMDB_READ_TOKEN) headers.Authorization = `Bearer ${TMDB_READ_TOKEN}`;
  else url.searchParams.set("api_key", TMDB_API_KEY!);

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return (await res.json()) as T;
    // Back off on rate limiting and transient errors.
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      const retryAfter = Number(res.headers.get("retry-after"));
      const wait = retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt;
      log.warn("tmdb_retry", { path, status: res.status, wait }); // never log the URL: it may hold the key
      await sleep(wait);
      continue;
    }
    throw new TmdbError(`TMDB ${path} failed with HTTP ${res.status}`, res.status);
  }
}
