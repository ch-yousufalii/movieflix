import { createReadStream, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { S3Client, ListObjectsV2Command, GetObjectCommand, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { transferClient, uploadFailure } from "./r2-transfer.mjs";
import { Upload } from "@aws-sdk/lib-storage";
import { z } from "zod";

const allowance = 10_000_000_000;
const fail = (status,message) => {throw Object.assign(new Error(message),{status});};
const metadata = z.object({
  showTitle:z.string().optional(), title:z.string(), poster:z.string().regex(/^\/[\w.-]+$/).nullable(), year:z.string().optional(),
  id:z.number().int(), kind:z.enum(["movie","tv"]), codec:z.string(), duration:z.number().positive(),
  mime:z.enum(["video/mp4","video/webm","video/x-matroska","video/x-msvideo"]),
  episodeId:z.number().optional(), episodeNumber:z.number().optional(),
  seasonId:z.number().optional(), seasonNumber:z.number().optional()
});

let client, Bucket, cache;
const records = new Map();
function connect() {
  if (client) return;
  const env = parseEnv(readFileSync(".media-import/r2.env","utf8"));
  if (!/^[a-f0-9]{32}$/.test(env.R2_ACCOUNT_ID) || !/^[a-z0-9-]{3,63}$/.test(env.R2_BUCKET)
      || !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY) throw new Error("Missing R2 settings");
  Bucket = env.R2_BUCKET;
  client = new S3Client({
    region:"auto", endpoint:"https://"+env.R2_ACCOUNT_ID+".r2.cloudflarestorage.com",
    requestHandler:{connectionTimeout:20000,socketTimeout:180000}, maxAttempts:3,
    forcePathStyle:true, requestChecksumCalculation:"WHEN_REQUIRED", responseChecksumValidation:"WHEN_REQUIRED",
    credentials:{accessKeyId:env.R2_ACCESS_KEY_ID,secretAccessKey:env.R2_SECRET_ACCESS_KEY}
  });
}

async function inventory() {
  connect();
  let used = 0, token;
  const files = new Map(), tracks = new Map();
  do {
    const page = await client.send(new ListObjectsV2Command({Bucket,ContinuationToken:token}),{abortSignal:AbortSignal.timeout(15000)});
    for (const file of page.Contents ?? []) {
      used += file.Size;
      const match = file.Key.match(/^streams\/([a-f0-9-]{36})\/(video|([a-z]{2,3})\.vtt)$/);
      if (!match) continue;
      const [,key,,lang] = match;
      if (lang) tracks.set(key,[...(tracks.get(key) ?? []),lang]);
      else files.set(key,file);
    }
    token = page.NextContinuationToken;
    if (page.IsTruncated && !token) throw new Error("Incomplete list");
  } while (token);
  if (!Number.isSafeInteger(used) || used<0) throw new Error("Invalid size");
  for (const key of records.keys()) if (!files.has(key)) records.delete(key);
  return {used,files,tracks};
}

function list(fresh=false) {
  if (fresh || !cache || cache.expires<Date.now()) {
    cache = {expires:Date.now()+300000, response:inventory().catch(()=>{
      cache=undefined;
      fail(503,"Cannot access R2. Check the bucket settings and credentials.");
    })};
  }
  return cache.response;
}

export async function storage() {
  try {
    const {used} = await list();
    return {state:"ready",used,allowance,bucket:Bucket};
  } catch {return {state:"unavailable"};}
}

export async function checkSpace(bytes,replace,reserved=0) {
  const {used,files}=await list(true);
  const growth=bytes-(files.get(replace)?.Size ?? 0);
  if (bytes>allowance || used+reserved+growth>allowance)
    fail(507,"Upload exceeds the 10 GB bucket limit. Choose a smaller file or free up space.");
  return Math.max(0,growth);
}

export async function putVideo(file,record,signal,onProgress) {
  await checkSpace(record.bytes,record.key);
  const info = Buffer.from(JSON.stringify(metadata.parse(record))).toString("base64");
  if (info.length>1900) fail(422,"Video metadata is too long for R2.");
  const body = createReadStream(file);
  let loaded=0;
  const transfer=transferClient(client,signal,retry=>onProgress(loaded,retry));
  const upload = new Upload({client:transfer,queueSize:1,partSize:5*1024*1024,
    params:{Bucket,Key:"streams/"+record.key+"/video",Body:body,ContentLength:record.bytes,ContentType:record.mime,Metadata:{movieflix:info}}});
  const cancel = () => void upload.abort();
  signal.addEventListener("abort",cancel,{once:true});
  try {
    signal.throwIfAborted();
    upload.on("httpUploadProgress",e=>{loaded=e.loaded ?? 0;onProgress(loaded);});
    await upload.done();
  } catch (error) {
    console.warn("R2 upload",error.name,error.code,error.$metadata?.httpStatusCode,
      "after",loaded,"of",record.bytes,"bytes, SDK attempts",error.$metadata?.attempts);
    fail(...uploadFailure(error));
  } finally {
    body.destroy();
    signal.removeEventListener("abort",cancel);
    records.delete(record.key);
    cache=undefined;
  }
}

async function readInfo(key,file) {
  const saved = records.get(key);
  if (saved && saved.etag===file.ETag) return saved.item;
  const result = await client.send(new HeadObjectCommand({Bucket,Key:file.Key,IfMatch:file.ETag}));
  if (!result.Metadata?.movieflix) return;
  let info;
  try {info = metadata.parse(JSON.parse(Buffer.from(result.Metadata.movieflix,"base64").toString()));}
  catch {return;}
  const item = {...info,key,created:file.LastModified.getTime(),bytes:file.Size,cloud:true};
  records.set(key,{etag:file.ETag,item});
  return item;
}

export async function cloudVideos() {
  const {files,tracks} = await list();
  const entries = Array.from(files);
  const items = [];
  for (let i=0;i<entries.length;i+=6) {
    const batch = await Promise.all(entries.slice(i,i+6).map(([key,file])=>readInfo(key,file)));
    for (const item of batch) if (item) items.push({...item,tracks:tracks.get(item.key) ?? []});
  }
  return items;
}

export async function cloudVideo(key) {
  const file = (await list()).files.get(key);
  if (!file) return;
  const item = await readInfo(key,file);
  if (!item) return;
  return {
    item,
    open:async Range=>(await client.send(new GetObjectCommand({Bucket,Key:file.Key,IfMatch:file.ETag,Range}))).Body
  };
}

export async function subtitle(key,lang,body) {
  const Key = "streams/"+key+"/"+lang+".vtt";

  if (!await cloudVideo(key)) fail(404,"Video unavailable.");
  if (!body) return (await client.send(new GetObjectCommand({Bucket,Key}))).Body;
  try {
    await client.send(new PutObjectCommand({Bucket,Key,Body:body,ContentType:"text/vtt; charset=utf-8",IfNoneMatch:"*"}));
  } catch (error) {
    if (error.$metadata?.httpStatusCode===412) fail(409,"This language already has subtitles.");
    fail(502,"Could not save subtitles to R2.");
  } finally {cache=undefined;}
}
