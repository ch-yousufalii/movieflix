// Parser tests on a response recorded from a real Radarr 7 server (trimmed).
import { describe, expect, it } from "vitest";
import { radarrToItem, type RadarrMovie } from "./parse";
import recorded from "./recorded.json";

describe("Radarr parsing", () => {
  it("maps ids, monitoring, file state and quality", () => {
    const m = radarrToItem((recorded as RadarrMovie[])[0]);
    expect(m).toMatchObject({ externalId: "1", kind: "movie", title: "Nosferatu", year: 1922, externalIds: { tmdb: 653, imdb: "tt0013442" }, hasMedia: true, monitored: true });
    expect(m.mediaInfo?.quality).toBe("SDTV");
  });
  it("a monitored movie without a file has metadata only", () => {
    expect(radarrToItem({ id: 9, title: "Metropolis", year: 1927, tmdbId: 19, monitored: true, hasFile: false }).hasMedia).toBe(false);
  });
});
