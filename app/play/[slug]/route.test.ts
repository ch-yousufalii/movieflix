import { expect, it, vi } from "vitest";
import { GET } from "./route";
import { readListings } from "@/_lib/moviebox";
import { savedLinks } from "@/_lib/saved-links";

vi.mock("@/_lib/r2", () => ({ r2: () => ({}) }));
vi.mock("@/_lib/saved-links", () => ({ savedLinks: vi.fn() }));
vi.mock("../../../public/stream-links.json", () => ({ default: [] }));

const slug = "ray-gunn-spanishlatam-YqEHVZhr1La";
const query = "?id=9029551172398504064";
const page = "https://movieboxhd.net/play/" + slug;
const movie = {
  id: 940009, title: "Ray Gunn", kind: "movie", path: "/movies/940009",
  provider: "MovieBoxHD", url: page + query,
} as const;

function resolveLink(key = slug, search = query) {
  return GET(new Request("https://www.movieflix.xyz/play/" + key + search),
    { params: Promise.resolve({slug:key}) });
}

it("maps the exact screenshot URL to the approved TMDB movie", async () => {
  vi.mocked(savedLinks).mockResolvedValue([movie]);
  const response = await resolveLink();
  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toBe("/movie/940009?watch=1");
  expect((await resolveLink(slug, "?id=9029551172398504065")).status).toBe(404);
  expect((await resolveLink(slug.toLowerCase())).status).toBe(404);
});

it("accepts a canonical page without an ID, then stops serving the alias when removed", async () => {
  vi.mocked(savedLinks).mockResolvedValueOnce([{...movie, url:page}]).mockResolvedValueOnce([]);
  expect((await resolveLink()).status).toBe(307);
  expect((await resolveLink()).status).toBe(404);
});

it("does not guess between two different movie matches", async () => {
  vi.mocked(savedLinks).mockResolvedValue([movie, {...movie, id:42, path:"/movies/42"}]);
  expect((await resolveLink()).status).toBe(404);
});

it("deduplicates imported listings and skips invalid sources", () => {
  const row = {title:"Ray Gunn", url:page+query, meta:"2026"};
  expect(readListings([row, null, {...row, url:row.url+"&ref=home"},
    {...row, url:"https://movieboxhd.net.example/play/"+slug}, {...row, url:page+"?id=abc"}])).toEqual([row]);
});
