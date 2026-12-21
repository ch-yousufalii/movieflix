import { useEffect, useRef, useState, type RefObject } from "react";

const heights=[1080,720,480,360,240,144];

export function useVideoQuality(video:RefObject<HTMLVideoElement|null>,src:string,urls?:Record<string,string>) {
  const [original,setOriginal]=useState(0);
  const [selected,setSelected]=useState(0);
  const [status,setStatus]=useState("");
  const [source,setSource]=useState(src);
  const pending=useRef<AbortController|null>(null);
  const resume=useRef<{time:number;play:boolean;speed:number}|null>(null);
  useEffect(()=>()=>pending.current?.abort(),[]);

  function switchTo(url:string) {
    const v=video.current;
    if (!v || url===source) return;
    resume.current ??= {time:v.currentTime,play:!v.paused,speed:v.playbackRate};
    setSource(url);
  }

  async function choose(height:number) {
    pending.current?.abort();
    setSelected(height);
    setStatus("");
    if (!height) return switchTo(src);
    // Uploaded videos already have their smaller copies; only the local admin prepares them on demand.
    if (urls) return switchTo(urls[height]);
    const controller=new AbortController();
    pending.current=controller;
    const url=src+"/quality/"+height;
    setStatus("Preparing "+height+"p…");
    try {
      const response=await fetch(url,{method:"PUT",signal:controller.signal});
      if (!response.ok || !response.body) throw new Error();
      const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer="";
      for (;;) {
        const {value,done}=await reader.read();
        if (controller.signal.aborted) return;
        if (done) throw new Error();
        const lines=(buffer+value).split("\n");
        buffer=lines.pop()!;
        for (const line of lines) {
          if (line==="100") {
            switchTo(url);
            setStatus("");
            return;
          }
          if (!/^\d+$/.test(line)) throw new Error();
          setStatus("Preparing "+height+"p · "+line+"%");
        }
      }
    } catch {
      if (controller.signal.aborted) return;
      setSelected(source===src?0:Number(source.split("/").pop()));
      setStatus("Quality unavailable. Try again shortly.");
    }
  }

  function loaded(v:HTMLVideoElement,caption:string) {
    if (source===src) setOriginal(v.videoHeight);
    const saved=resume.current;
    if (!saved) return;
    resume.current=null;
    v.currentTime=Math.min(saved.time,v.duration);
    v.playbackRate=saved.speed;
    for (const track of Array.from(v.textTracks)) track.mode=track.language===caption?"showing":"disabled";
    if (saved.play) void v.play().catch(()=>{});
  }

  function restore() {
    setSelected(0);
    switchTo(src);
    setStatus("Switched back to original quality.");
  }

  const options=heights.filter(h=>h<original && (urls ? urls[h] : src.startsWith("http://127.0.0.1:3011/streams/")));
  return {original,selected,source,status,options,choose,loaded,restore};
}
