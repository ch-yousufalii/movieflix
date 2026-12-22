import { expect, it } from "vitest";
import films from "@/_data/films.json";
import { movieSources } from "./movie-sources";
import { adPoints, countdown, playerEvent } from "./ad-timing";
import { GET } from "@/api/videos/[kind]/[id]/route";

it("resolves both servers for the old catalogue, new releases and IDs outside the trial", () => {
  for (const id of [...films.map(f=>f.tmdbId), 42, 940009, 10000001]) {
    expect(movieSources("movie",id,"Example").map(source=>source.url)).toEqual([
      "https://vidsrc.sh/embed/movie/"+id, "https://vidrock.to/movie/"+id,
    ]);
  }
  expect(movieSources("tv",42,"Series")).toEqual([]);
  for (const id of [0,-10,1.5,NaN,Infinity]) expect(movieSources("movie",id,"Bad")).toEqual([]);
});

it("stops returning saved sources and signed playback links", async () => {
  const response = GET();
  expect(response.status).toBe(410);
  expect(await response.json()).toEqual([]);
});

it("offers skip at seven seconds and starts playback at ten", () => {
  expect(countdown(0)).toEqual({remaining:10,untilSkip:7});
  expect(countdown(6999).untilSkip).toBe(1);
  expect(countdown(7000)).toEqual({remaining:3,untilSkip:0});
  expect(countdown(9999).remaining).toBe(1);
  expect(countdown(10000).remaining).toBe(0);
});

it("spreads random breaks across the feature, leaving the beginning and end clear", () => {
  expect(adPoints(100)).toEqual([]);
  for (const duration of [1800,5400,7200,10800]) {
    const points=adPoints(duration);
    expect(points.length).toBe(Math.min(5, Math.floor(duration/1500)));
    expect(points[0]).toBeGreaterThan(duration*0.1);
    expect(points.at(-1)).toBeLessThan(duration*0.9);
    expect(points).toEqual([...points].sort((a,b)=>a-b));
  }
});

it("parses progress and pause acknowledgements and ignores malformed events", () => {
  const data={player_status:"playing",player_progress:125.4,player_duration:7200};
  expect(playerEvent(JSON.stringify({type:"PLAYER_EVENT",data}))).toEqual({status:"playing",time:125.4,duration:7200});
  expect(playerEvent({type:"PLAYER_EVENT",data:{player_status:"paused"}})).toEqual({status:"paused"});
  expect(playerEvent({type:"PLAYER_EVENT",data:{...data,player_progress:8000}})).toBeNull();
  expect(playerEvent({type:"other",data})).toBeNull();
  expect(playerEvent("invalid")).toBeNull();
});
