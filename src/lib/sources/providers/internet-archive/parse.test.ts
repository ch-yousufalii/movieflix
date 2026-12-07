// Parser tests on responses recorded from archive.org (trimmed). They check our mapping, not the live API.
import { describe, expect, it } from "vitest";
import { classifyLicence, cleanTitle, docToItem, downloadUrl, metadataToItem, releaseYear, usTermExpired, type IaMetadataResponse, type IaSearchDoc } from "./parse";
import recorded from "./recorded.json";

describe("Internet Archive parsing", () => {
  it("maps scrape results to movie items without trusting the licence", () => {
    const item = docToItem(recorded.scrape[0] as IaSearchDoc);
    expect(item.kind).toBe("movie");
    expect(item.externalId).toBe("0.-tiger-cage-1988-trailer-english");
    expect(item.title).toBe("Tiger Cage");
    expect(item.year).toBe(1988); // from the title, not the 2026 upload date
    expect(item.licence?.hint).toBe("cc_by");
    expect(item.licence?.note).toMatch(/does not verify/);
    expect(item.hasMedia).toBe(true); // MPEG4 present
  });

  it("reads files, licence and attribution from the metadata API", () => {
    const item = metadataToItem("01-l-ami-felon", recorded.metadata as IaMetadataResponse)!;
    expect(item.licence?.hint).toBe("public_domain");
    expect(item.licence?.attribution).toContain("archive.org/details/01-l-ami-felon");
    const files = item.metadata.files as { name: string }[];
    expect(files.length).toBeGreaterThan(0);
    expect(files.every((f) => f.name.endsWith(".mp4"))).toBe(true); // Matroska left out
  });

  it("accepts a single format string (metadata API) as well as a list", () => {
    expect(docToItem({ identifier: "x", title: "X", format: "h.264" }).hasMedia).toBe(true);
    expect(docToItem({ identifier: "x", title: "X", format: "Ogg Video" }).hasMedia).toBe(false);
  });

  it("treats taken-down and missing items as gone", () => {
    expect(metadataToItem("x", recorded.dark as IaMetadataResponse)).toBeNull();
    expect(metadataToItem("x", recorded.missing as IaMetadataResponse)).toBeNull();
  });

  it("classifies licence URLs", () => {
    expect(classifyLicence("http://creativecommons.org/publicdomain/mark/1.0/")).toBe("public_domain");
    expect(classifyLicence("https://creativecommons.org/publicdomain/zero/1.0/")).toBe("public_domain");
    expect(classifyLicence("http://creativecommons.org/licenses/publicdomain/")).toBe("public_domain");
    expect(classifyLicence("https://creativecommons.org/licenses/by-nc/4.0/")).toBe("cc_restricted");
    expect(classifyLicence("https://creativecommons.org/licenses/by-nd/4.0/")).toBe("cc_restricted");
    expect(classifyLicence("https://creativecommons.org/licenses/by-sa/4.0/")).toBe("cc_by");
    expect(classifyLicence(undefined)).toBe("none");
  });

  it("ignores upload dates as release years", () => {
    expect(releaseYear({ identifier: "a", title: "East Side Kids", date: "2015-02-18", addeddate: "2015-02-18" })).toBeNull();
    expect(releaseYear({ identifier: "a", title: "x", date: "1923-03-23", addeddate: "2019-01-01" })).toBe(1923);
    expect(releaseYear({ identifier: "a", title: "Alice in Wonderland", date: "1803-01-01", addeddate: "2019-01-01" })).toBeNull();
  });

  it("knows the US 95-year term", () => {
    expect(usTermExpired(1930, new Date("2026-06-01"))).toBe(true);
    expect(usTermExpired(1931, new Date("2026-06-01"))).toBe(false);
  });

  it("cleans titles and encodes download paths", () => {
    expect(cleanTitle("The House of Mystery (1923) [Restored]")).toBe("The House of Mystery");
    expect(downloadUrl("my item", "dir/L'Ami félon.mp4")).toBe("https://archive.org/download/my%20item/dir/L'Ami%20f%C3%A9lon.mp4");
  });
});
