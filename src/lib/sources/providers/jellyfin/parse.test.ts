// Parser tests on responses recorded from a real Jellyfin server (trimmed).
import { describe, expect, it } from "vitest";
import { externalIdsOf, jfToItem, type JfItem } from "./parse";
import recorded from "./recorded.json";

const items = (recorded.Items as JfItem[]).map(jfToItem);
const byKind = (k: string) => items.find((i) => i?.kind === k)!;

describe("Jellyfin parsing", () => {
  it("maps a movie with provider ids and media info", () => {
    const m = byKind("movie");
    expect(m.title).toBe("Nosferatu");
    expect(m.externalIds).toMatchObject({ tmdb: 653, imdb: "tt0013442" });
    expect(m.hasMedia).toBe(true);
    expect(m.mediaInfo?.videoCodec).toBe("h264");
  });
  it("links seasons to series and episodes to seasons", () => {
    const series = byKind("series");
    const season = byKind("season");
    const ep = byKind("episode");
    expect(season.parentExternalId).toBe(series.externalId);
    expect(ep.parentExternalId).toBe(season.externalId);
    expect(ep).toMatchObject({ seasonNumber: 1, episodeNumber: 1, hasMedia: true, externalIds: {} });
  });
  it("reads provider ids regardless of key case and drops junk", () => {
    expect(externalIdsOf({ tmdb: "12", IMDB: "tt0000001", Tvdb: "0" })).toEqual({ tmdb: 12, imdb: "tt0000001" });
    expect(externalIdsOf({ Imdb: "not-an-id" })).toEqual({});
  });
});
