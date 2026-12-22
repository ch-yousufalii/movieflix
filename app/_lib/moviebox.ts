export const movieBoxSlug = /^[\w-]{1,240}-[A-Za-z0-9]{6,24}$/;

export function movieBoxPage(input: string) {
  let url: URL;
  try { url = new URL(input); } catch { return null; }
  if (url.origin !== "https://movieboxhd.net" || url.username || url.password) return null;
  const slug = url.pathname.match(/^\/(?:[a-z]{2,3}\/)?play\/([^/]+)\/?$/)?.[1];
  if (!slug || !movieBoxSlug.test(slug)) return null;
  const clean = new URL(url.pathname, url.origin);
  // Provider IDs can exceed Number.MAX_SAFE_INTEGER. Keep them as strings.
  for (const key of ["id", "season", "episode"]) {
    const values = url.searchParams.getAll(key);
    if (!values.length) continue;
    const pattern = key === "id" ? /^\d{1,24}$/ : /^\d{1,6}$/;
    if (values.length !== 1 || !pattern.test(values[0])) return null;
    clean.searchParams.set(key, values[0]);
  }
  const id = clean.searchParams.get("id");
  return { url: clean.href, slug, id, alias: "/play/" + slug + (id ? "?id=" + id : "") };
}

export type Listing = { title: string; meta: string; url: string };

export function readListings(data: unknown) {
  if (!Array.isArray(data)) return [];
  const rows = new Map<string, Listing>();
  for (const item of data) {
    if (typeof item?.url !== "string" || typeof item.title !== "string" || !item.title.trim()) continue;
    const page = movieBoxPage(item.url);
    if (!page) continue;
    rows.set(page.alias, {
      title: item.title.trim().slice(0, 150),
      meta: typeof item.meta === "string" ? item.meta.slice(0, 100) : "",
      url: page.url,
    });
  }
  return [...rows.values()].sort((a,b) => a.title.localeCompare(b.title));
}
