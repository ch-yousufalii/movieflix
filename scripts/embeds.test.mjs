import { describe, expect, it } from "vitest";
import { parseEmbed } from "./embeds.mjs";

describe("MovieBoxHD watch links", () => {
  const page = "https://movieboxhd.net/play/ray-gunn-spanishlatam-YqEHVZhr1La";
  it("keeps the exact edition and removes referral parameters", () => {
    const source = parseEmbed(page + "?id=9029551172398504064&page_from=home&type=/movie/detail#top");
    expect(source).toEqual({provider:"MovieBoxHD", url:page+"?id=9029551172398504064"});
    expect(parseEmbed(source.url)).toEqual(source);
  });
  it("keeps numeric episode selections", () => {
    expect(parseEmbed(page + "?season=2&episode=3&ref=home").url).toBe(page + "?season=2&episode=3");
  });
  it.each([
    page.replace("https:", "http:"), page.replace(".net", ".net.example.org"),
    page.replace(".net", ".net:444"), page.replace("//", "//user@"),
    page.replace("/play/", "/admin/"), page + "/other", page + "?episode=x",
    "https://movieboxhd.net/play/",
  ])("rejects %s", (url) => expect(parseEmbed(url)).toBeNull());
});
