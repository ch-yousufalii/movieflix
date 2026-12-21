import { spawn } from "node:child_process";
import { mkdir, readdir, rename, rm, stat, statfs } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { once } from "node:events";

const directory = ".media-import/qualities";
let busy = false;

// One local encoder at a time. Only completed files are visible to range requests.
export async function quality(req,res,item,height,preview) {
  const {key,created,duration,bytes} = item;
  const file = join(directory, [key,created,bytes,height].join("-")+".mp4");
  const cached = await stat(file).catch(()=>null);
  if (req.method==="GET") {
    if (!cached) return res.writeHead(404).end();
    return preview(req,res,key,file,cached.size);
  }
  if (cached) return res.writeHead(200).end("100\n");
  if (busy) return res.writeHead(409).end();
  busy = true;
  const temp = file+".part";
  try {
    await mkdir(directory,{recursive:true,mode:0o700});
    for (const name of await readdir(directory)) {
      const path=join(directory,name);
      if (/^[a-f0-9-]+\.mp4(\.part)?$/.test(name) && Date.now()-(await stat(path)).mtimeMs>86400000)
        await rm(path,{force:true});
    }
    const {bavail,bsize}=await statfs(directory);
    const budget=Math.min(4_000_000_000,bavail*bsize-1_000_000_000);
    if (budget<100_000_000) return res.writeHead(507).end();
    if (res.destroyed) return;
    const child=spawn("ffmpeg",[
      "-nostdin","-y","-v","error","-progress","pipe:1","-threads","2",
      "-protocol_whitelist","http,tcp","-format_whitelist","mov,matroska,webm,avi",
      "-headers","Origin: http://127.0.0.1:3000\r\n","-i","http://127.0.0.1:3011/streams/"+key,
      "-map","0:V:0","-map","0:a:0?","-vf","scale=-2:min(ih\\,"+height+")",
      "-c:v","libx264","-threads","2","-preset","veryfast","-crf","25","-pix_fmt","yuv420p",
      "-c:a","aac","-b:a","96k","-fs",String(budget),"-f","mp4",temp
    ],{stdio:["ignore","pipe","ignore"],timeout:7200000});
    res.writeHead(200,{"Content-Type":"text/plain"});
    res.write("0\n");
    res.once("close",()=>{if(child.exitCode===null) child.kill();});
    createInterface({input:child.stdout}).on("line",line=>{
      if (line.startsWith("out_time_us=")) {
        const seconds=Number(line.slice(12))/1e6;
        if (seconds>0) res.write(Math.min(99,Math.floor(seconds*100/duration))+"\n");
      }
    });
    const [code]=await once(child,"close");
    if (code!==0 || res.destroyed || (await stat(temp)).size>=budget) return res.end("error\n");
    await rename(temp,file);
    res.end("100\n");
  } catch {
    res.end("error\n");
  } finally {
    await rm(temp,{force:true}).catch(()=>{});
    busy=false;
  }
}
