/** Same-origin JSON call to the admin API; throws the server's error message. */
export async function call<T = unknown>(url: string, method = "POST", body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (HTTP ${res.status})`);
  return data as T;
}

export const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

export const btn = "rounded-md border border-white/15 px-3 py-1.5 text-sm hover:bg-white/5 disabled:opacity-50";
export const btnPrimary = "rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium hover:bg-sky-500 disabled:opacity-50";
export const input = "w-full rounded-md border border-white/15 bg-black/30 px-3 py-1.5 text-sm";
