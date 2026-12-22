import { expect, it } from "vitest";
import movies from "@/_data/player-trial.json";
import { trialSources } from "./player-trial";

it("limits server choices to the 20 selected movies", () => {
  expect(movies).toHaveLength(20);
  expect(new Set(movies.map(m => m.id)).size).toBe(20);
  for (const {id,title} of movies) {
    const sources = trialSources("movie",id,title);
    expect(sources.map(s => s.url).sort()).toEqual([
      "https://vidrock.to/movie/"+id, "https://vidsrc.sh/embed/movie/"+id,
    ]);
    expect(new Set(sources.map(s => s.path)).size).toBe(2);
    expect(trialSources("tv",id,title)).toEqual([]);
  }
  expect(trialSources("movie",42,"Other")).toEqual([]);
  expect(trialSources("movie",940009,"Ray Gunn")[0].provider).toBe("VidSrc");
});
