// YouTube links for titles that play an embedded YouTube video instead of an uploaded file.
// Pure parsing is shared with the browser; the embeddability check runs on the server.

const ID = /^[A-Za-z0-9_-]{11}$/;

/** Video ID from any common YouTube link (watch, youtu.be, embed, shorts, live, mobile) or a bare ID. */
export function parseYouTubeId(input: string): string | null {
  const s = input.trim();
  if (ID.test(s)) return s;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const m = /^\/(embed|shorts|live|v|e)\/([^/?#]+)/.exec(url.pathname);
      id = m?.[2] ?? null;
    }
  }
  return id && ID.test(id) ? id : null;
}

export const youtubeWatchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
export const youtubeEmbedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`;
export const youtubeThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

export type YouTubeInfo = { videoId: string; title: string; channel: string; thumbnail: string };

export class YouTubeError extends Error {}

/**
 * Asks YouTube's oEmbed endpoint about the video (no API key needed). It answers only for public
 * or unlisted videos whose owner allows embedding, which is exactly what the site needs.
 */
export async function checkYouTube(input: string): Promise<YouTubeInfo> {
  const videoId = parseYouTubeId(input);
  if (!videoId) throw new YouTubeError("That doesn't look like a YouTube video link.");
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(youtubeWatchUrl(videoId))}`, {
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  }).catch(() => null);
  if (!res) throw new YouTubeError("Couldn't reach YouTube. Try again in a moment.");
  if (res.status === 401 || res.status === 403) throw new YouTubeError("The owner of this video has turned off embedding, so it can't play on the site.");
  if (res.status === 404 || res.status === 400) throw new YouTubeError("This video is private, deleted or doesn't exist.");
  if (!res.ok) throw new YouTubeError(`YouTube answered ${res.status}. Try again in a moment.`);
  const j = (await res.json()) as { title?: string; author_name?: string };
  return { videoId, title: j.title ?? "", channel: j.author_name ?? "", thumbnail: youtubeThumb(videoId) };
}
