import { expect, test } from "vitest";
import { summarize, type Title } from "./stats";

const title: Title = {
  tmdbId: 1, title: "Example", year: "1999", kind: "movie",
  rating: 7, runtime: 91, genres: ["Drama", "Comedy"], posterPath: null,
};

test("counts each genre and excludes missing or zero values from averages", () => {
  expect(summarize([title, {...title, year:"2001", genres:["Comedy"], rating:0, runtime:0},
    {...title, year:null, genres:[], rating:null, runtime:null}])).toEqual({
      decades:[[1990,1],[2000,1]], genres:[["Comedy",2],["Drama",1]],
      minutes:91, timed:1, rated:1, average:"7.0",
    });
});

test("empty catalogue has no average", () => {
  expect(summarize([]).average).toBe("—");
});
