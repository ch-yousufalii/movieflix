import { describe, expect, it } from "vitest";
import { parseYouTubeId } from "./youtube";

describe("parseYouTubeId", () => {
  const id = "dQw4w9WgXcQ";
  it.each([
    [`https://www.youtube.com/watch?v=${id}`],
    [`https://youtube.com/watch?v=${id}&t=42s&list=PL123`],
    [`https://m.youtube.com/watch?v=${id}`],
    [`https://youtu.be/${id}?si=abc`],
    [`https://www.youtube.com/embed/${id}`],
    [`https://www.youtube-nocookie.com/embed/${id}?rel=0`],
    [`https://youtube.com/shorts/${id}`],
    [`https://www.youtube.com/live/${id}?feature=share`],
    [`youtube.com/watch?v=${id}`],
    [id],
  ])("reads %s", (url) => expect(parseYouTubeId(url)).toBe(id));

  it.each([["https://vimeo.com/12345"], ["https://www.youtube.com/@channel"], ["https://www.youtube.com/watch?v=short"], ["not a link"], [""]])("rejects %s", (url) => expect(parseYouTubeId(url)).toBeNull());
});
