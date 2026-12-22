import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ExternalMovie } from "@/_components/external-movie";
import films from "@/_data/films.json";
import { episodeHref, playbackSources } from "./movie-sources";
import { adPoints, countdown, playerEvent } from "./ad-timing";
import { GET } from "@/api/videos/[kind]/[id]/route";

it("generates movie URLs for the old catalogue, new releases and IDs outside the trial", () => {
  for (const id of [...films.map(f=>f.tmdbId), 42, 940009, 10000001]) {
    expect(playbackSources(id).map(source=>source.url)).toEqual([
      "https://vidrock.to/movie/"+id, "https://primesrc.me/embed/movie?tmdb="+id,
      "https://111movies.net/movie/"+id, "https://vidsrc.sh/embed/movie/"+id,
      "https://vidnest.fun/movie/"+id,
    ]);
  }
  for (const id of [0,-10,1.5,NaN,Infinity]) expect(playbackSources(id)).toEqual([]);
});

it("uses the show ID and same episode on every provider, including specials", () => {
  for (const season of [0,1,5]) {
    const entries=playbackSources(1396,{season,episode:3});
    expect(entries.map(entry=>entry.url)).toEqual([
      `https://vidrock.to/tv/1396/${season}/3`,
      `https://primesrc.me/embed/tv?tmdb=1396&season=${season}&episode=3`,
      `https://111movies.net/tv/1396/${season}/3`,
      `https://vidsrc.sh/embed/tv/1396/${season}/3`,
      `https://vidnest.fun/tv/1396/${season}/3`,
    ]);
    expect(episodeHref(1396,season,3)).toBe(`/tv/1396?watch=1&season=${season}&episode=3`);
  }
  expect(playbackSources(1396,{season:-1,episode:1})).toEqual([]);
  expect(playbackSources(1396,{season:1,episode:0})).toEqual([]);
});

it("waits for a viewer action before loading any movie, TV or anime server", () => {
  for (const sources of [playbackSources(1170608), playbackSources(129),
    playbackSources(1396,{season:1,episode:1}), playbackSources(72517,{season:1,episode:1})]) {
    for (const source of sources) {
      const html=renderToStaticMarkup(createElement(ExternalMovie, {
        source:{...source,title:"Test"}, runtime:90, ads:true,
      }));
      expect(html).not.toContain("<iframe");
      expect(html).toContain("Play now");
      expect(html).toContain("pop-ups");
      expect(html.includes("Try with sandbox on")).toBe(source.provider==="PrimeSrc");
    }
  }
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

it("holds the opening popup for fifteen seconds", () => {
  expect(countdown(14999,15).remaining).toBe(1);
  expect(countdown(15000,15).remaining).toBe(0);
});

it("places two random breaks in any video, leaving the beginning and end clear", () => {
  expect(adPoints(0)).toEqual([]);
  for (const duration of [120,1440,3600,10800]) for (const random of [() => 0, () => 0.999]) {
    const [first,second]=adPoints(duration,random);
    expect(adPoints(duration,random)).toHaveLength(2);
    expect(first).toBeGreaterThan(duration*0.1);
    expect(second).toBeGreaterThan(first);
    expect(second).toBeLessThan(duration*0.9);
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
