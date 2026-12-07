import { describe, expect, it } from "vitest";
import { catalogKindOf, matchPlan, pickFound, rankCandidates, titleSimilarity } from "./match";

describe("matchPlan: identifiers only, strongest first", () => {
  it("prefers TMDB over IMDb and TVDB", () => expect(matchPlan({ tmdb: 603, imdb: "tt0133093", tvdb: 1 }, "movie")).toEqual({ by: "tmdb", tmdbId: 603 }));
  it("falls back to IMDb", () => expect(matchPlan({ imdb: "tt0133093" }, "movie")).toEqual({ by: "imdb", imdb: "tt0133093" }));
  it("uses TVDB only for TV", () => {
    expect(matchPlan({ tvdb: 81189 }, "tv")).toEqual({ by: "tvdb", tvdb: 81189 });
    expect(matchPlan({ tvdb: 81189 }, "movie")).toEqual({ by: "none" });
  });
  it("ignores malformed ids", () => expect(matchPlan({ imdb: "nm123", tmdb: 0 }, "movie")).toEqual({ by: "none" }));
});

describe("pickFound", () => {
  it("needs exactly one result of the right kind", () => {
    expect(pickFound({ movie_results: [{ id: 1 }], tv_results: [{ id: 2 }] }, "movie")).toBe(1);
    expect(pickFound({ movie_results: [{ id: 1 }], tv_results: [{ id: 2 }] }, "tv")).toBe(2);
    expect(pickFound({ movie_results: [{ id: 1 }, { id: 3 }] }, "movie")).toBeNull();
    expect(pickFound({ movie_results: [] }, "movie")).toBeNull();
  });
});

describe("title suggestions", () => {
  it("scores near-identical titles high and different ones low", () => {
    expect(titleSimilarity("The Night of the Living Dead", "Night of the Living Dead")).toBe(1);
    expect(titleSimilarity("Nosferatu", "Metropolis")).toBe(0);
  });
  it("ranks by title and year, and keeps every candidate a suggestion", () => {
    const r = rankCandidates(
      [
        { id: 1, title: "Nosferatu", year: 2024 },
        { id: 2, title: "Nosferatu", year: 1922 },
        { id: 3, title: "Nosferatu the Vampyre", year: 1979 },
      ],
      "Nosferatu",
      1922,
    );
    expect(r[0].tmdbId).toBe(2);
    expect(r).toHaveLength(3);
  });
  it("maps item kinds", () => {
    expect(catalogKindOf("movie")).toBe("movie");
    expect(catalogKindOf("series")).toBe("tv");
    expect(catalogKindOf("episode")).toBeNull();
  });
});
