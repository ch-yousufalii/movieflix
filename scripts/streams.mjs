import { quality } from "./quality.mjs";
import { parseEmbed, saveEmbed } from "./embeds.mjs";
import { uploadSlots } from "./upload-slots.mjs";
import { toVtt } from "./subtitles.mjs";
import { storage, checkSpace, putVideo, cloudVideos, cloudVideo, subtitle } from "./r2-storage.mjs";
import { createServer } from "node:http";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rm, statfs } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { randomUUID } from "node:crypto";

const run = promisify(execFile);
const root = ".media-import/streams";
const origins = new Set(["http://127.0.0.1:3000","http://localhost:3000"]);
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

async function tmdb(path, params) {
  const url = new URL("https://api.themoviedb.org/3/" + path);
  const headers = {};
  if (process.env.TMDB_READ_TOKEN) headers.Authorization = "Bearer " + process.env.TMDB_READ_TOKEN;
  else if (process.env.TMDB_API_KEY) url.searchParams.set("api_key", process.env.TMDB_API_KEY);
  else fail(503, "TMDB credentials are missing.");
  url.searchParams.set("language","en-US");
  for (const [key,value] of Object.entries(params ?? {})) url.searchParams.set(key, value);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {headers, signal: AbortSignal.timeout(10000)});
      if (response.ok) return await response.json();
      if (response.status < 500 && response.status !== 429) fail(502,"TMDB could not load this title.");
    } catch (error) {
      if (error.status) throw error;
      console.warn("TMDB connection failed",error.cause?.code ?? error.name);
    }
    if (attempt < 2) await sleep(400 * (attempt + 1));
  }
  fail(502, "Could not reach TMDB. Please try again.");
}
function titleInfo(m, kind) {
  const tv = kind === "tv";
  return {kind,id:m.id,title:tv ? m.name : m.title,year:(tv ? m.first_air_date : m.release_date)?.slice(0,4),poster:m.poster_path,overview:m.overview};
}

async function titleDetails(kind,id) {
  const info = await tmdb(kind + "/" + id);
  if (info.adult || String(info.id) !== id) fail(400, "Invalid title selection.");
  return info;
}

async function seasonDetails(id,number) {
  const season = await tmdb("tv/" + id + "/season/" + number);
  if (String(season.season_number) !== number) fail(400,"Invalid season.");
  return season;
}

async function episodeInfo(id,season,episodeId) {
  const [show,details] = await Promise.all([titleDetails("tv",id),seasonDetails(id,season)]);
  const episode = details.episodes.find(e => String(e.id) === episodeId && e.season_number === details.season_number);
  if (!episode) fail(400,"This episode is not part of the selected season.");
  const code = "S" + season.padStart(2,"0") + "E" + String(episode.episode_number).padStart(2,"0");
  return {...titleInfo(show,"tv"),showTitle:show.name,seasonId:details.id,seasonNumber:details.season_number,
    episodeId:episode.id,episodeNumber:episode.episode_number,episodeTitle:episode.name,
    title:show.name + " · " + code + " · " + episode.name,overview:episode.overview};
}

const progress = new Map();
const withSlot = uploadSlots(checkSpace);

async function upload(req,res,target,job) {
  const bytes = Number(req.headers["content-length"]);
  if (!Number.isSafeInteger(bytes) || bytes < 1) fail(400, "Choose a non-empty video file.");
  const {pathname,searchParams}=new URL(req.url,"http://127.0.0.1");
  const replace=searchParams.get("replace");
  const controller = new AbortController();
  res.once("close",()=>controller.abort());
  try {
    return await withSlot(pathname,bytes,replace,pendingBytes=>
      receive(req,target,controller.signal,job,bytes,replace,pendingBytes));
  } finally {progress.delete(job);}
}

async function receive(req,target,signal,job,bytes,replace,pendingBytes) {
  signal.throwIfAborted();
  const previous = (await cloudVideos()).find(item=>String(item.id)===target.id &&
    (target.episodeId ? item.kind==="tv" && String(item.episodeId)===target.episodeId && String(item.seasonNumber)===target.season : item.kind==="movie"));
  if (previous && previous.key!==replace) fail(409,"Already uploaded. Reload and select Replace video.");
  if (replace && !previous) fail(409,"Could not match this replacement to the saved video. Reload and try again.");
  const info = target.season !== undefined
    ? await episodeInfo(target.id,target.season,target.episodeId)
    : titleInfo(await titleDetails("movie",target.id),"movie");
  const {bavail,bsize} = await statfs(root);
  if (pendingBytes() > (bavail * bsize) - 1024 ** 3) fail(507, "Insufficient local disk space.");
  const pending = await mkdtemp(join(root, ".pending-"));
  try {
    const file = join(pending, "video");
    await pipeline(req, createWriteStream(file, {flags:"wx",mode:0o600}));
    progress.set(job,{stage:"Checking video"});
    let probe;
    try {
      const {stdout} = await run("ffprobe",["-v","error","-protocol_whitelist","file","-format_whitelist","mov,matroska,webm,avi",
        "-show_entries","stream=codec_type,codec_name,width:stream_disposition=attached_pic:format=duration,format_name","-of","json",file], {timeout:30000});
      probe = JSON.parse(stdout);
    } catch (error) {
      if (error.code === "ENOENT") fail(503,"Install ffprobe to validate movie files.");
      fail(422, "Unable to read video. Choose an MP4, WebM, MKV or AVI movie.");
    }
    const video = probe.streams.find(s => s.codec_type === "video" && s.width && !s.disposition?.attached_pic);
    const duration = Number(probe.format.duration);
    if (!video || !Number.isFinite(duration) || duration <= 0) fail(422, "This file has no playable video track.");
    const mime = probe.format.format_name.includes("mp4") ? "video/mp4" :
      probe.format.format_name.includes("matroska") ? (req.headers["content-type"] === "video/webm" ? "video/webm" : "video/x-matroska") : "video/x-msvideo";
    const record = {...info,key:previous?.key ?? randomUUID(),bytes,duration,codec:video.codec_name,mime,created:Date.now()};
    progress.set(job,{stage:"Uploading to R2",loaded:0});
    await putVideo(file,record,signal,(loaded,retry)=>progress.set(job,{
      stage:retry ? "Retrying R2 transfer ("+retry+"/2)" : loaded>=bytes ? "Finalizing upload" : "Uploading to R2",loaded
    }));
    return {...record,cloud:true,tracks:previous?.tracks ?? []};
  } finally {
    await rm(pending,{recursive:true,force:true});
  }
}

async function readRecord(key) {
  return JSON.parse(await readFile(join(root,key,"info.json"),"utf8"));
}

async function preview(req,res,key,file,size) {
  const cloud = file ? null : await cloudVideo(key);
  const {bytes,mime} = file ? {bytes:size,mime:"video/mp4"} : cloud?.item ?? await readRecord(key);
  const range = req.headers.range;
  const match = range?.match(/^bytes=(\d+)-(\d*)$/);
  const start = Number(match?.[1] || 0);
  const end = Math.min(Number(match?.[2] || bytes-1), bytes-1);
  res.setHeader("Accept-Ranges","bytes");
  if ((range && !match) || start > end) {
    res.writeHead(416,{"Content-Range":"bytes */"+bytes}).end();
    return;
  }
  if (range) res.setHeader("Content-Range",`bytes ${start}-${end}/${bytes}`);
  const source = cloud ? await cloud.open(range ? "bytes="+start+"-"+end : undefined) : createReadStream(file ?? join(root,key,"video"),{start,end});
  res.writeHead(range ? 206 : 200,{"Content-Type":mime,"Content-Length":end-start+1});
  await pipeline(source,res);
}

export async function startStreams() {
  if (process.env.VERCEL || process.env.LOCAL_ADMIN_ENABLED !== "true") return;
  await mkdir(root,{recursive:true,mode:0o700});
  const server = createServer(async (req,res) => {
    const origin = req.headers.origin;
    if (req.headers.host !== "127.0.0.1:3011" || !origins.has(origin)) return res.writeHead(403).end();
    res.setHeader("Access-Control-Allow-Origin",origin);
    res.setHeader("Access-Control-Allow-Methods","GET, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers","Content-Type, Range");
    res.setHeader("Cache-Control","no-store");
    res.setHeader("X-Content-Type-Options","nosniff");
    if (req.method === "OPTIONS") return res.writeHead(204).end();
    const send = (status,body) => res.writeHead(status,{"Content-Type":"application/json"}).end(JSON.stringify(body));
    try {
      const {pathname,searchParams} = new URL(req.url,"http://127.0.0.1:3011");
      if (req.method === "GET" && pathname === "/storage") return send(200,await storage());
      if (req.method === "GET" && (pathname === "/movies" || pathname === "/search")) {
        const query = searchParams.get("q")?.trim().slice(0,150);
        if (!query) fail(400,"Enter a movie or series title.");
        const page = Math.min(500,Math.max(1,parseInt(searchParams.get("page")) || 1));
        const type = pathname === "/movies" ? "movie" : searchParams.get("type") || "multi";
        if (!["movie","tv","multi"].includes(type)) fail(400,"Invalid media type.");
        const data = await tmdb("search/"+type,{query,include_adult:"false",page:String(page)});
        const titles = data.results.filter(m=>!m.adult && (type !== "multi" || ["movie","tv"].includes(m.media_type)))
          .map(m=>titleInfo(m,type === "multi" ? m.media_type : type));
        return send(200,{titles,pages:Math.min(500,data.total_pages)});
      }
      const show = pathname.match(/^\/tv\/(\d{1,10})$/);
      if (req.method === "GET" && show) {
        const data = await titleDetails("tv",show[1]);
        const seasons = data.seasons.map(s=>({id:s.id,number:s.season_number,name:s.name,count:s.episode_count}))
          .sort((a,b)=>(a.number===0)-(b.number===0) || a.number-b.number);
        return send(200,{seasons});
      }
      const season = pathname.match(/^\/tv\/(\d{1,10})\/seasons\/(\d{1,6})$/);
      if (req.method === "GET" && season) {
        const data = await seasonDetails(season[1],season[2]);
        const episodes = data.episodes.map(e=>({id:e.id,number:e.episode_number,name:e.name,airDate:e.air_date,
          runtime:e.runtime,still:e.still_path,overview:e.overview})).sort((a,b)=>a.number-b.number);
        return send(200,{episodes});
      }
      if (pathname.startsWith("/embeds/") && ["PUT","DELETE"].includes(req.method)) {
        const path = pathname.slice("/embeds".length);
        const movie = path.match(/^\/movies\/(\d{1,10})$/);
        const tv = path.match(/^\/tv\/(\d{1,10})\/seasons\/(\d{1,6})\/episodes\/(\d{1,12})$/);
        if (!movie && !tv) fail(400,"Choose a movie or episode.");
        if (req.method === "DELETE") return send(200,saveEmbed(path,null,null));
        let input = "";
        for await (const chunk of req) {
          input += chunk;
          if (input.length>2048) fail(400,"Link is too long.");
        }
        const source = parseEmbed(input);
        if (!source) fail(400,"Enter a YouTube, Google Drive, Vimeo, Internet Archive or movieboxhd.net/play/ link.");
        const info = movie ? titleInfo(await titleDetails("movie",movie[1]),"movie") : await episodeInfo(tv[1],tv[2],tv[3]);
        return send(200,saveEmbed(path,info,source));
      }
      const job = searchParams.get("job");
      if (req.method==="GET" && pathname==="/progress") return send(200,progress.get(job) ?? {});
      const sub = pathname.match(/^\/streams\/([a-f0-9-]{36})\/([a-z]{2,3})\.vtt$/);
      if (sub && req.method==="PUT") {
        const parts=[];
        let size=0;
        for await (const chunk of req) {
          size+=chunk.length;
          if (size>2*1024*1024) fail(413,"Subtitle files must be 2 MB or smaller.");
          parts.push(chunk);
        }
        const body=toVtt(Buffer.concat(parts));
        await withSlot(pathname,body.length,null,()=>subtitle(sub[1],sub[2],body));
        return send(201,{lang:sub[2]});
      }
      if (sub && req.method==="GET") {
        const track = await subtitle(sub[1],sub[2]);
        res.writeHead(200,{"Content-Type":"text/vtt; charset=utf-8"});
        return await pipeline(track,res);
      }
      const episode = pathname.match(/^\/tv\/(\d{1,10})\/seasons\/(\d{1,6})\/episodes\/(\d{1,12})$/);
      if (req.method === "PUT" && episode) {
        return send(201,await upload(req,res,{id:episode[1],season:episode[2],episodeId:episode[3]},job));
      }
      const available=pathname.match(/^\/available\/(movie|tv)\/(\d{1,10})$/);
      if (req.method==="GET" && available) {
        const items=(await cloudVideos()).filter(v=>v.kind===available[1] && String(v.id)===available[2]);
        return send(200,items.map(({kind,id,key,title,tracks,episodeId,seasonNumber,episodeNumber})=>({
          kind,id,title,tracks,episodeId,seasonNumber,episodeNumber,provider:"R2",
          path:kind==="movie" ? "/movies/"+id : "/tv/"+id+"/seasons/"+seasonNumber+"/episodes/"+episodeId,
          url:"http://127.0.0.1:3011/streams/"+key
        })));
      }
      if (req.method === "GET" && pathname === "/streams") {
        const keys = (await readdir(root)).filter(k=>/^[a-f0-9-]{36}$/.test(k));
        const entries = await Promise.all(keys.map(readRecord));
        entries.push(...await cloudVideos());
        return send(200,entries.sort((a,b)=>b.created-a.created));
      }
      const id = pathname.match(/^\/movies\/(\d{1,10})$/)?.[1];
      if (req.method === "PUT" && id) return send(201,await upload(req,res,{id},job));
      const variant = pathname.match(/^\/streams\/([a-f0-9-]{36})\/quality\/(1080|720|480|360|240|144)$/);
      if (variant && (req.method==="GET" || req.method==="PUT")) {
        const item=(await cloudVideo(variant[1]))?.item ?? await readRecord(variant[1]);
        return await quality(req,res,item,Number(variant[2]),preview);
      }
      const key = pathname.match(/^\/streams\/([a-f0-9-]{36})$/)?.[1];
      if (req.method === "GET" && key) return await preview(req,res,key);
      send(404,{error:"Not found"});
    } catch (error) {
      if (!res.headersSent && !res.destroyed) send(error.status ?? 500,{error:error.status ? error.message : "Could not complete the request. Check your connection and local storage."});
    }
  });
  server.requestTimeout = 0;
  server.listen(3011,"127.0.0.1");
  return server;
}
