import { movieBoxPage } from "../app/_lib/moviebox.ts";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { parseYouTubeId, youtubeEmbedUrl } from "../app/_lib/youtube.ts";

const file = "public/stream-links.json";

export function parseEmbed(input) {
  const youtube = parseYouTubeId(input);
  if (youtube) return { provider:"YouTube", url:youtubeEmbedUrl(youtube) };
  let url;
  try { url = new URL(input.trim()); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  if (url.hostname === "movieboxhd.net") {
    const page = movieBoxPage(input);
    return page ? {provider:"MovieBoxHD", url:page.url} : null;
  }
  if (url.hostname === "drive.google.com") {
    const id = url.pathname.match(/^\/file\/d\/([\w-]{10,150})(?:\/|$)/)?.[1] ??
      (url.pathname === "/open" ? url.searchParams.get("id") : null);
    if (!id || !/^[\w-]{10,150}$/.test(id)) return null;
    const key = url.searchParams.get("resourcekey");
    return {provider:"Google Drive",url:"https://drive.google.com/file/d/"+id+"/preview"+(key?"?resourcekey="+encodeURIComponent(key):"")};
  }
  if (["vimeo.com","www.vimeo.com","player.vimeo.com"].includes(url.hostname)) {
    const match = url.pathname.match(/^\/(?:video\/)?(\d{1,15})(?:\/([a-zA-Z0-9]+))?\/?$/);
    if (!match) return null;
    const hash = match[2] || url.searchParams.get("h");
    return {provider:"Vimeo",url:"https://player.vimeo.com/video/"+match[1]+(hash?"?h="+encodeURIComponent(hash):"")};
  }
  if (["archive.org","www.archive.org"].includes(url.hostname)) {
    const id = url.pathname.match(/^\/(?:details|embed)\/([A-Za-z0-9][\w.-]{0,149})(?:\/|$)/)?.[1];
    if (!id) return null;
    return {provider:"Internet Archive",url:"https://archive.org/embed/"+id};
  }
  return null;
}

// Serialize the short read/modify/rename section so independent saves never overwrite each other.
export function saveEmbed(path, info, source) {
  const entries = JSON.parse(readFileSync(file,"utf8")).filter(item=>item.path!==path);
  if (source) {
    const {id,kind,title,year,poster,episodeId,seasonNumber,episodeNumber} = info;
    entries.unshift({path,id,kind,title,year,poster,episodeId,seasonNumber,episodeNumber,...source});
  }
  writeFileSync(file+".tmp",JSON.stringify(entries,null,2)+"\n");
  renameSync(file+".tmp",file);
  return entries;
}
