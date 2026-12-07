// Plex parser tests. NOT recorded from a real server (none was available): the shapes follow Plex's
// documented JSON responses. Replace with recorded responses once a server is connected.
import { describe, expect, it } from "vitest";
import { plexGuids, plexToItem, usableServers } from "./parse";

describe("Plex parsing (documented shapes)", () => {
  it("reads tmdb/imdb/tvdb guids", () => {
    expect(plexGuids([{ id: "imdb://tt0013442" }, { id: "tmdb://653" }, { id: "tvdb://1" }, { id: "plex://movie/abc" }])).toEqual({ imdb: "tt0013442", tmdb: 653, tvdb: 1 });
  });
  it("maps a movie with media and an episode under its season", () => {
    const m = plexToItem({ ratingKey: "10", type: "movie", title: "Nosferatu", year: 1922, Guid: [{ id: "tmdb://653" }], Media: [{ container: "mp4", videoCodec: "h264", width: 640, height: 360, duration: 20000, Part: [{ size: 300000 }] }] })!;
    expect(m).toMatchObject({ kind: "movie", externalIds: { tmdb: 653 }, hasMedia: true, mediaInfo: { durationSeconds: 20 } });
    const e = plexToItem({ ratingKey: "30", type: "episode", title: "Pilot", index: 1, parentIndex: 1, parentRatingKey: "20", grandparentRatingKey: "19", Guid: [{ id: "tvdb://9" }] })!;
    expect(e).toMatchObject({ kind: "episode", parentExternalId: "20", seasonNumber: 1, episodeNumber: 1, externalIds: {} });
  });
  it("keeps only servers and their remote https addresses", () => {
    const s = usableServers([
      { name: "Home", clientIdentifier: "abc", provides: "server", owned: true, connections: [
        { protocol: "https", address: "192.168.1.5", port: 32400, uri: "https://192-168-1-5.x.plex.direct:32400", local: true },
        { protocol: "https", address: "1.2.3.4", port: 32400, uri: "https://1-2-3-4.x.plex.direct:32400", local: false },
        { protocol: "http", address: "1.2.3.4", port: 32400, uri: "http://1.2.3.4:32400", local: false },
      ] },
      { name: "Phone", clientIdentifier: "p", provides: "player" },
    ]);
    expect(s).toHaveLength(1);
    expect(s[0].connections).toEqual([{ uri: "https://1-2-3-4.x.plex.direct:32400", relay: false }]);
  });
});
