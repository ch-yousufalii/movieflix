"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { parseYouTubeId, youtubeEmbedUrl, youtubeThumb } from "@/_lib/youtube";
import { useVideoQuality } from "./use-video-quality";
import { PlayerMenu } from "./player-menu";
import { AdFrame, type Format } from "./ad-frame";
import { ADS_ENABLED } from "@/_lib/site";
import styles from "./movie-player.module.css";

const icons = {
  play:"M6 4L20 12L6 20Z", pause:"M6 4h4v16H6zM14 4h4v16h-4z",
  sound:"M11 4 5 9H2v6h3l6 5zM15 9q3 3 0 6M18 5q7 7 0 14",
  mute:"M11 4 5 9H2v6h3l6 5zM16 9l6 6m0-6-6 6",
  full:"M3 9V4h6m6 0h6v5m0 6v5h-6m-6 0H3v-5",
  exit:"M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6",
  back:"M4 10a9 9 0 1 1 1 8M4 4v6h6",
  next:"M20 10a9 9 0 1 0-1 8m1-14v6h-6",
};
function Icon({name}:{name:keyof typeof icons}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill={name==="play"||name==="pause"?"currentColor":"none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[name]}/>
    {(name==="back"||name==="next") && <text x="12" y="16" textAnchor="middle" fontSize="9" fontWeight="700" stroke="none" fill="currentColor">10</text>}
  </svg>;
}
function clock(seconds:number) {
  const n=Math.floor(seconds);
  return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].slice(n>=3600?0:1).map((v,i)=>String(v).padStart(i?2:1,"0")).join(":");
}

type Props={title:string;src:string;poster?:string|null;tracks?:string[];trackUrls?:Record<string,string>;embedded?:boolean;adPreview?:boolean;watch?:boolean};
const language=new Intl.DisplayNames(["en"],{type:"language"});
const pauseLimit=5*60*1000;
const speeds=[0.5,0.75,1,1.25,1.5,1.75,2];

export function MoviePlayer(props:Props) {
  return <Player key={props.src} {...props}/>;
}

function Player({src,title,poster,tracks=[],trackUrls,embedded=false,adPreview=false,watch=false}:Props) {
  const movieBox=embedded && src.startsWith("https://movieboxhd.net/");
  const youtube=embedded ? parseYouTubeId(src) : null;
  const box=useRef<HTMLDivElement>(null);
  const video=useRef<HTMLVideoElement>(null);
  const frame=useRef<HTMLDivElement>(null);
  const yt=useRef<YT.Player|null>(null);
  const quality=useVideoQuality(video,src);
  const [started,start]=useState(!embedded);
  const [remaining,setRemaining]=useState(0);
  // Real ads run before our own videos only: YouTube's terms don't allow selling ads around its player.
  const liveAd=ADS_ENABLED && !embedded;
  const previewPending=useRef(adPreview || liveAd);
  const [adFormat,setAdFormat]=useState<Format>("banner");
  // Two breaks inside the video: at a random point near a third and near two thirds of the way.
  const breaks=useRef<number[]|null>(null);
  // A ref, not state: the video can report "playing" before React has drawn the end of the ad.
  const adRunning=useRef(false);
  const [pausedSince,setPausedSince]=useState<number|null>(null);
  const [pausePreview,setPausePreview]=useState(false);
  const previewing=remaining>0;
  const showingAd=previewing || pausePreview;
  const [fallback,setFallback]=useState(false);
  const [ready,setReady]=useState(false);
  const [playing,setPlaying]=useState(false);
  const [duration,setDuration]=useState(0);
  const [position,setPosition]=useState(0);
  const [volume,setVolume]=useState(1);
  const [rate,setRate]=useState(1);
  const [rates,setRates]=useState(speeds);
  const [full,setFull]=useState(false);
  const [error,setError]=useState(false);
  const [idle,setIdle]=useState(false);
  const [caption,setCaption]=useState("");
  const [waiting,setWaiting]=useState(false);
  const timeout=useRef<number>(0);
  const provider=embedded && (!youtube || fallback);

  useEffect(()=>{
    function update(){setFull(document.fullscreenElement===box.current);}
    document.addEventListener("fullscreenchange",update);
    const element=video.current;
    // Next.js keeps a page you navigate away from, hidden. Its video must not keep playing there.
    return ()=>{element?.pause();window.clearTimeout(timeout.current);document.removeEventListener("fullscreenchange",update);};
  },[]);

  // The pause deadline is local to this player. Never resume while the viewer is away.
  useEffect(()=>{
    if (!adPreview || pausedSince===null || error || provider) return;
    const timer=window.setTimeout(()=>setPausePreview(true),Math.max(0,pausedSince+pauseLimit-Date.now()));
    return ()=>clearTimeout(timer);
  },[adPreview,pausedSince,error,provider]);

  function play() {
    if (yt.current) yt.current.playVideo();
    else if (embedded) start(true);
    else void video.current?.play().catch(e=>{
      // Some browsers require a fresh gesture after the countdown.
      if(e.name!=="NotAllowedError" && e.name!=="AbortError") setError(true);
    });
  }
  function finishAd() {
    adRunning.current=false;
    setRemaining(0);
    play();
  }
  const adDone=useEffectEvent(finishAd);
  // The first countdown runs before the provider mounts. A later one resumes in place.
  useEffect(()=>{
    if (!previewing || error) return;
    const end=performance.now()+7000;
    const timer=window.setInterval(()=>{
      const seconds=Math.round((end-performance.now())/1000);
      if (seconds>0) {
        setRemaining(seconds);
        return;
      }
      clearInterval(timer);
      adDone();
    },1000);
    return ()=>clearInterval(timer);
  },[previewing,embedded,error]);

  // Keep the API iframe unobstructed. The MovieFlix controls sit below it.
  useEffect(()=>{
    if (!started || !youtube || fallback || !frame.current) return;
    const host=frame.current;
    let player:YT.Player|undefined;
    let active=true;
    let poll=0;
    const deadline=window.setTimeout(()=>setFallback(true),10000);
    if (!document.getElementById("mf-youtube-api") && typeof YT==="undefined") {
      const script=document.createElement("script");
      script.id="mf-youtube-api";
      script.src="https://www.youtube.com/iframe_api";
      document.head.appendChild(script);
    }
    const init=window.setInterval(()=>{
      if (typeof YT==="undefined" || !YT.Player) return;
      clearInterval(init);
      const el=document.createElement("iframe");
      el.title=title;
      el.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";
      el.allowFullscreen=true;
      el.referrerPolicy="strict-origin-when-cross-origin";
      el.src=youtubeEmbedUrl(youtube)+"&enablejsapi=1&controls=0&autoplay=1&origin="+encodeURIComponent(location.origin);
      host.replaceChildren(el);
      player=new YT.Player(el,{events:{
        onReady:({target})=>{
          if (!active) return;
          clearTimeout(deadline);
          yt.current=target;
          setReady(true);
          function sync(){
            if (!active) return;
            setDuration(target.getDuration()||0);
            setPosition(target.getCurrentTime()||0);
            setVolume(target.isMuted()?0:target.getVolume()/100);
            setRate(target.getPlaybackRate()||1);
          }
          sync();
          poll=window.setInterval(sync,350);
        },
        onStateChange:({data,target})=>{
          if (!active) return;
          setPlaying(data===1);
          setWaiting(data===3);
          if (data===2) setPausedSince(previous=>previous ?? Date.now());
          if (data===1 || data===0) {
            setPausedSince(null);
            setPausePreview(false);
          }
          if (data===1) setRates(target.getAvailablePlaybackRates());
        },
        onError:()=>{if (active) setFallback(true);}
      }});
    },100);
    return ()=>{
      active=false;
      clearInterval(init);clearTimeout(deadline);clearInterval(poll);
      yt.current=null;
      player?.destroy();
      host.replaceChildren();
    };
  },[started,youtube,title,fallback]);

  function wake() {
    setIdle(false);
    clearTimeout(timeout.current);
    timeout.current=window.setTimeout(()=>setIdle(true),2800);
  }
  function showAd() {
    box.current?.focus({preventScroll:true});
    // The 300x250 box only fits a player at least this wide.
    setAdFormat((box.current?.clientWidth ?? 0)>=640 ? "rectangle" : "banner");
    adRunning.current=true;
    setRemaining(7);
  }
  function midroll(v:HTMLVideoElement) {
    if (!liveAd || previewing || v.paused || v.seeking || !breaks.current?.length || v.currentTime<breaks.current[0]) return;
    // Skipping ahead past both breaks shows one ad, not two in a row.
    breaks.current=breaks.current.filter(at=>at>v.currentTime);
    v.pause();
    showAd();
  }
  function toggle(){
    if (previewing || error) return;
    wake();
    // Also check elapsed time here because background tabs can throttle timers.
    if (previewPending.current || pausePreview || (adPreview && pausedSince!==null && Date.now()-pausedSince>=pauseLimit)) {
      setPausePreview(false);
      setPausedSince(null);
      previewPending.current=false;
      showAd();
      return;
    }
    if (!started) {start(true);return;}
    if (yt.current) {if (playing) yt.current.pauseVideo(); else yt.current.playVideo();return;}
    const v=video.current;
    if (!v) return;
    if (v.paused) void v.play().catch(e=>{if(e.name!=="AbortError")setError(true);});
    else v.pause();
  }
  function seek(value:number) {
    if (!duration) return;
    const to=Math.max(0,Math.min(value,duration));
    if (video.current) video.current.currentTime=to;
    yt.current?.seekTo(to,true);
    setPosition(to);
    wake();
  }
  function changeVolume(value:number) {
    const level=Math.min(1,Math.max(0,Math.round(value*100)/100));
    const v=video.current;
    if(v){v.volume=level;v.muted=!level;}
    if(yt.current){yt.current.setVolume(level*100);if(level)yt.current.unMute();else yt.current.mute();}
    setVolume(level);
  }
  const previous=useRef(1);
  function mute(){
    if(volume)previous.current=volume;
    changeVolume(volume?0:previous.current);
  }
  async function fullscreen(){
    try {
      if(document.fullscreenElement) await document.exitFullscreen();
      else if(box.current?.requestFullscreen) await box.current.requestFullscreen();
      else (video.current as (HTMLVideoElement & {webkitEnterFullscreen?:()=>void})|null)?.webkitEnterFullscreen?.();
    } catch { /* Fullscreen can be disabled by the browser. */ }
  }
  const shortcut=useEffectEvent((e:KeyboardEvent)=>{
    const target=e.target;
    const player=box.current;
    if (!player || !player.getClientRects().length || !(target instanceof HTMLElement)) return;
    const inside=player.contains(target);
    const key=e.key.toLowerCase();
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    if (target.isContentEditable || target.closest("input,textarea,select,[role=textbox]")) return;
    if (!inside && (!watch || ![" ","f","m","arrowup","arrowdown"].includes(key))) return;
    if (key===" " && target.closest("button,a,[role=button]")) return;
    if (e.repeat && [" ","k","f","m"].includes(key)) {e.preventDefault();return;}
    if (showingAd && ["arrowleft","arrowright"].includes(key)) return;
    switch(key){
      case " ":case "k":toggle();break;
      case "arrowleft":seek(position-10);break;
      case "arrowright":seek(position+10);break;
      case "arrowup":changeVolume(volume+.1);break;
      case "arrowdown":changeVolume(volume-.1);break;
      case "m":mute();break;
      case "f":void fullscreen();break;
      default:return;
    }
    e.preventDefault();wake();
  });
  useEffect(()=>{
    const handle=(event:KeyboardEvent)=>shortcut(event);
    document.addEventListener("keydown",handle);
    return ()=>document.removeEventListener("keydown",handle);
  },[]);
  const hidden=idle && playing && !embedded && !caption;
  const art=poster || (youtube ? youtubeThumb(youtube) : null);
  const playLabel=playing?"Pause":"Play";
  return <div className={styles.player} ref={box} role="region" aria-label={title+" player"} tabIndex={0}
    onPointerMove={wake} onFocus={wake} data-idle={hidden} data-embed={embedded} data-captions={!!caption}>
    <div className={styles.screen}>
      {!embedded ? <video ref={video} playsInline preload="metadata" crossOrigin={src.startsWith("http://127.0.0.1:3011/") ? "anonymous" : undefined} src={quality.source} poster={poster??undefined}
        onClick={e=>{box.current?.focus({preventScroll:true});if((e.nativeEvent as PointerEvent).pointerType==="touch" && hidden)wake();else toggle();}}
        onLoadedMetadata={e=>{quality.loaded(e.currentTarget,caption);setReady(true);setDuration(e.currentTarget.duration);
          const length=e.currentTarget.duration;
          if (!breaks.current && length>120) breaks.current=[0.25,0.6].map(from=>length*(from+Math.random()*0.15));
        }}
        onTimeUpdate={e=>{setPosition(e.currentTarget.currentTime);midroll(e.currentTarget);}}
        onWaiting={()=>setWaiting(true)} onCanPlay={()=>setWaiting(false)}
        onPlaying={e=>{if(adRunning.current){e.currentTarget.pause();return;}setPausedSince(null);setPausePreview(false);setPlaying(true);setWaiting(false);wake();}}
        onPause={e=>{
          setPlaying(false);
          if (!e.currentTarget.ended && e.currentTarget.readyState>0) setPausedSince(previous=>previous ?? Date.now());
        }}
        onError={()=>quality.source===src?setError(true):quality.restore()}>
        {tracks.map(code=><track key={code} kind="subtitles" srcLang={code} label={language.of(code)} src={trackUrls?.[code] ?? src+"/"+code+".vtt"} />)}
      </video> : !started ? <div className={styles.art} style={art?{backgroundImage:'url("'+art+'")'}:undefined}/> :
        provider ? <iframe title={title}
          sandbox={movieBox ? "allow-scripts allow-same-origin" : undefined} src={youtube ? src+"&autoplay=1&start="+Math.floor(position) : src} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/> :
        <div ref={frame} className={styles.frame}/>}
      {pausePreview && !error && <div className={styles.preroll} data-ad-slot="watch-paused">
        <strong>Ad preview</strong>
        <p>Your video is paused.</p>
        <button className={styles.resume} onClick={toggle}>Resume after 7-second ad</button>
      </div>}
      {previewing && !error && <div className={styles.preroll} data-live={liveAd} data-ad-slot="watch-break">
        {liveAd ? <AdFrame format={adFormat}/> : <strong>Ad preview</strong>}
        <p role="status">Your video will play {liveAd?"":"after this ad "}in {remaining} {remaining===1?"second":"seconds"}.</p>
        {liveAd && remaining<=2 ? <button className={styles.resume} onClick={finishAd}>Skip ad</button>
          : <progress aria-hidden="true" max={7} value={7-remaining} />}
      </div>}
      {!showingAd && (!started || !embedded) && !error && <>
        <div className={styles.shade} data-paused={ready && !playing && !waiting}/>
        <div className={styles.identity}><strong>MOVIE<span>FLIX</span></strong><span>{title}</span></div>
        {!playing && !waiting && <button className={styles.center} aria-label={"Play "+title} onClick={()=>{box.current?.focus({preventScroll:true});toggle();}}><Icon name="play"/></button>}
      </>}
      {!showingAd && quality.status && <span className={styles.qualityStatus} role="status">{quality.status}</span>}
      {error && <div className={styles.failure}>Unable to play this video. Try an MP4 with H.264 video and AAC audio.</div>}
    </div>
    {started && !showingAd && !error && <div className={styles.controls}>
      {provider ? <div className={styles.buttons}><b>MovieFlix</b><span className={styles.name}>{title}</span>
        {movieBox && <a className={styles.external} href={src} target="_blank" rel="noopener noreferrer">Open MovieBoxHD ↗</a>}
      </div> :
      !ready ? <span role="status">Loading video…</span> : <>
        <input className={styles.timeline} type="range" aria-label="Seek" min={0} max={duration||1} step="0.1" value={position} disabled={!duration}
          aria-valuetext={clock(position)+" of "+clock(duration)} onChange={e=>seek(+e.target.value)}
          style={{backgroundSize:(duration?100*position/duration:0)+"% 4px, 100% 4px"}}/>
        <div className={styles.buttons}>
          <button aria-label={playLabel} title={playLabel+" (K)"} onClick={toggle}><Icon name={playing?"pause":"play"}/></button>
          <button aria-label="Back 10 seconds" onClick={()=>seek(position-10)}><Icon name="back"/></button>
          <button aria-label="Forward 10 seconds" onClick={()=>seek(position+10)}><Icon name="next"/></button>
          <button aria-label={volume?"Mute":"Unmute"} onClick={mute}><Icon name={volume?"sound":"mute"}/></button>
          <input type="range" className={styles.volume} aria-label="Volume" value={volume} min={0} max={1} step={0.01} onChange={e=>changeVolume(+e.target.value)}/>
          <span className={styles.time}>{clock(position)} <span>/ {clock(duration)}</span></span>
          <span className={styles.space}/>
          {waiting && <span className={styles.spinner} role="status" aria-label="Buffering"/>}
          {tracks.length>0 && <label className={styles.cc} title={caption ? language.of(caption) : "Subtitles"} data-on={!!caption}>CC
            <select aria-label="Subtitles" value={caption} onChange={e=>{
              setCaption(e.target.value);
              for (const track of Array.from(video.current!.textTracks)) track.mode=track.language===e.target.value?"showing":"disabled";
            }}>
              <option value="">Off</option>
              {tracks.map(code=><option value={code} key={code}>{language.of(code)}</option>)}
            </select>
          </label>}
          {quality.options.length>0 && <PlayerMenu label="Quality" value={quality.selected}
            text={(quality.selected || quality.original)+"p"} onChange={h=>void quality.choose(h)}
            options={[{value:0,label:"Original ("+quality.original+"p)"},...quality.options.map(h=>({value:h,label:h+"p"}))]}/>}
          {rates.length>1 && <PlayerMenu label="Speed" value={rate} text={rate+"×"}
            options={rates.map(speed=>({value:speed,label:speed===1?"Normal":speed+"×"}))}
            onChange={speed=>{
              if(video.current)video.current.playbackRate=speed;
              yt.current?.setPlaybackRate(speed);setRate(speed);
            }}/>}
          {youtube && <button title="Use YouTube quality and captions" aria-label="Use YouTube quality and captions" onClick={()=>setFallback(true)}>YT ⚙</button>}
          <button aria-label={full?"Exit fullscreen":"Fullscreen"} onClick={fullscreen}><Icon name={full?"exit":"full"}/></button>
        </div>
      </>}
    </div>}
  </div>;
}
