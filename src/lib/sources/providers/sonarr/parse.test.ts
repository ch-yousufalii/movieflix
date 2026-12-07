// Parser tests on responses recorded from a real Sonarr 4 server (trimmed).
import { describe, expect, it } from "vitest";
import { episodeToItem, seasonExt, seriesToItems, type SonarrEpisode, type SonarrSeries } from "./parse";
import recorded from "./recorded.json";

describe("Sonarr parsing", () => {
  const [series, ...seasons] = seriesToItems((recorded.series as SonarrSeries[])[0]);
  it("maps the series with all three ids", () => {
    expect(series).toMatchObject({ kind: "series", title: "The Twilight Zone", externalIds: { tmdb: 6357, tvdb: 73587, imdb: "tt0052520" }, hasMedia: false });
  });
  it("creates one item per season, specials included", () => {
    expect(seasons.map((s) => s.seasonNumber)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(seasons[0].title).toBe("Specials");
    expect(seasons.every((s) => s.parentExternalId === series.externalId)).toBe(true);
  });
  it("maps episodes with file availability under their season", () => {
    const eps = (recorded.episodes as SonarrEpisode[]).map(episodeToItem);
    const e11 = eps.find((e) => e.seasonNumber === 1 && e.episodeNumber === 1)!;
    const e12 = eps.find((e) => e.seasonNumber === 1 && e.episodeNumber === 2)!;
    expect(e11).toMatchObject({ title: "Where Is Everybody?", hasMedia: true, parentExternalId: seasonExt(1, 1) });
    expect(e12.hasMedia).toBe(false);
  });
});
