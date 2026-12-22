"use client";

import { movieBoxPage, readListings, type Listing } from "@/_lib/moviebox";
import { MoviePlayer } from "@/_components/movie-player";
import { useEffect, useRef, useState } from "react";
import { youtubeWatchUrl } from "@/_lib/youtube";
import type { Title as Film } from "./stats";
import { tmdbImage } from "@/_lib/site";
import type { Embed } from "@/_components/embedded-title";
import styles from "./admin.module.css";
import { uploadToR2 } from "../team/upload";

type Season = {id:number; number:number; name:string; count:number};
type Episode = {id:number; number:number; name:string; airDate:string|null; runtime:number|null; still:string|null; overview:string};
type Target = {title:string; path:string; replace?:Stream};
type Title = {kind:"movie"|"tv"; id:number; title:string; year?:string; overview:string; poster:string|null};
type Stream = Title & {cloud?:boolean; showTitle?:string; tracks?:string[]; episodeId?:number; seasonNumber?:number; key:string; bytes:number; codec:string; duration:number; created:number};
const offline = "Cannot reach the upload service. Start Movieflix with pnpm start:local.";

function Poster({movie}: {movie:Title}) {
  return <span className={styles.cover} style={{backgroundImage:movie.poster ? `url("${tmdbImage(movie.poster,"w185")}")` : undefined}} />;
}

const languages = new Intl.DisplayNames(["en"],{type:"language"});

type Transfer={path:string;title:string;stage:string;loaded:number;total:number};
type Selection={file?:File;subs?:File;lang:string};
type Result={error?:string;retry?:boolean;notice?:string};
function UploadMeter({upload,result,ready,cancel}:{
  upload?:Transfer;result:Result;ready:string;cancel:()=>void;
}) {
  const state=upload ? "active" : result.error ? "error" : result.notice ? "saved" : "ready";
  const waiting=upload && ["Queued","Checking video","Finalizing upload","Uploading subtitles"].includes(upload.stage);
  const percent=upload ? waiting ? undefined : Math.min(99,Math.floor(100*upload.loaded/upload.total))
    : state==="saved" ? 100 : state==="ready" ? 0 : undefined;
  const label=upload?.stage ?? (result.error ? result.error : result.notice ? "✓ Saved to R2" : ready);
  return <div className={styles.upload} data-state={state}>
    <div className={styles.track} role="progressbar" aria-label={label} aria-valuenow={percent}
      aria-valuetext={percent===undefined ? label : label+" · "+percent+"%"} data-wait={!!upload && upload.stage!=="Queued" && !percent}>
      <span style={{width:(percent ?? 0)+"%"}}/>
    </div>
    <div className={styles.transfer}>
      <span role={result.error ? "alert" : "status"}>{label}</span>
      {percent!==undefined && <b>{percent}%</b>}
      {upload && !waiting && <span>{(upload.loaded/1048576).toFixed(1)} / {(upload.total/1048576).toFixed(1)} MiB</span>}
      {upload && !["Finalizing upload","Uploading subtitles"].includes(upload.stage) &&
        <button onClick={cancel}>Cancel</button>}
    </div>
  </div>;
}

function UploadFields({target,busy,upload,send,cancel}:{
  target:Target;busy:boolean;upload?:Transfer;
  send:(target:Target,selection:Selection,report:(result:Result)=>void)=>void;
  cancel:()=>void;
}) {
  const [file,setFile]=useState<File>();
  const [subs,setSubs]=useState<File>();
  const [lang,setLang]=useState("en");
  const [result,report]=useState<Result>({});
  const [confirm,setConfirm]=useState(false);
  const [version,reset]=useState(0);
  const saved=target.replace;
  const subtitleOnly=!!saved && !file && !!subs;
  function clear() {
    setFile(undefined);setSubs(undefined);setConfirm(false);report({});reset(v=>v+1);
  }
  function submit(){
    if (saved && file && !confirm) {setConfirm(true);return;}
    report({});
    send(target,{file,subs,lang},result=>{
      if (result.notice) clear();
      report(result);
    });
  }
  function browse(type:"video"|"subtitles") {
    const video=type==="video";
    const selected=video ? file : subs;
    const label=video ? saved ? "Replace video" : "Browse video" : "Browse subtitles";
    return <label className={styles.browse} title={selected?.name ?? label}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
        <path d={video ? "M3 5h12v14H3z M15 10l6-4v12l-6-4z" : "M2 4h20v16H2z M5 11h3m2 0h9M5 15h9m2 0h3"}/>
      </svg>
      <span>{selected?.name ?? label}</span>
      <input type="file" aria-label={label+" for "+target.title} disabled={!!upload}
        accept={video ? ".mp4,.m4v,.mov,.webm,.mkv,.avi" : ".srt,.vtt"}
        onChange={e=>{
          const next=e.target.files?.[0];
          if (!next) return;
          if(video)setFile(next);else setSubs(next);
          setConfirm(false);report({});
        }}/>
    </label>;
  }
  return <div className={styles.uploadActions}>
    {saved && <span className={styles.done}>✓ Uploaded{saved.tracks?.length ? " · "+saved.tracks.map(t=>languages.of(t)).join(", ") : ""}</span>}
    <div className={styles.fileRow} key={version}>
      {browse("video")}{browse("subtitles")}
      <button className={styles.primary} disabled={busy || !!upload || (!file && !subtitleOnly)} onClick={submit}>
        {upload ? upload.stage==="Queued" ? "Queued" : "Uploading…" : result.retry ? "Retry" : subtitleOnly ? "Save subtitles" : saved ? confirm ? "Confirm replacement" : "Replace" : "Upload"}
      </button>
      {(file || subs || upload || result.error || result.notice) &&
        <UploadMeter upload={upload} result={result} cancel={cancel}
          ready={confirm ? "Confirm replacement to start" : !file && !saved ? "Choose a video" : "Ready to upload"}/>}
    </div>
    {(subs || file) && !upload && <div className={styles.fileOptions}>
      {subs && <label>Language<input type="text" aria-label="Subtitle language code" value={lang} maxLength={3} onChange={e=>setLang(e.target.value.trim().toLowerCase())}/>
        <span>{/^[a-z]{2,3}$/.test(lang) ? languages.of(lang) : "Use en, ur, hi…"}</span></label>}
      <button onClick={clear}>Clear</button>
    </div>}
    {saved && file && <small>Replacement keeps the current subtitles. Check their timing.</small>}
  </div>;
}

function uploadVideo(api:string,target:Target,file:File,signal:AbortSignal,update:(stage:string,loaded?:number)=>void) {
  return new Promise<Stream>((resolve,reject)=>{
    const xhr=new XMLHttpRequest();
    const job=crypto.randomUUID();
    let remote=false, polling=false, finished=false;
    const preparing=(loaded:number)=>{
      if (!remote && !finished) update(loaded>=file.size ? "Checking video" : "Preparing file",loaded);
    };
    preparing(0);
    xhr.upload.onprogress=e=>preparing(e.loaded);
    xhr.upload.onload=()=>preparing(file.size);
    xhr.open("PUT",api+target.path+"?job="+job+(target.replace ? "&replace="+target.replace.key : ""));
    xhr.responseType="json";
    const abort=()=>xhr.abort();
    signal.addEventListener("abort",abort,{once:true});
    const timer=window.setInterval(async()=>{
      if (polling) return;
      polling=true;
      try {
        const state=await (await fetch(api+"/progress?job="+job,{cache:"no-store",signal})).json();
        if (!finished && state.stage) {
          remote=true;
          update(state.stage,state.loaded ?? file.size);
        }
      } catch { /* The upload request reports any failure. */ }
      finally {polling=false;}
    },700);
    function cleanup(){
      finished=true;
      clearInterval(timer);
      signal.removeEventListener("abort",abort);
    }
    xhr.onload=()=>xhr.status===201 && xhr.response?.key ? resolve(xhr.response) : reject(new Error(xhr.response?.error ?? "Upload failed."));
    xhr.onerror=()=>reject(new Error(offline));
    xhr.onabort=()=>reject(signal.reason);
    xhr.onloadend=cleanup;
    try {xhr.send(file);} catch (error) {cleanup();reject(error);}
  });
}

export function Streams({api,site,active,embed=false,films=[]}: {api:string;site:string;active:boolean;embed?:boolean;films?:Film[]}) {
  // A relative address is the online admin; the local one talks to the upload server on this computer.
  const online=api.startsWith("/");
  const [links,setLinks] = useState<Embed[]>([]);
  function existing(path:string) {
    const entry=links.find(link=>link.path===path);
    if (entry) return entry.url;
    const film=films.find(f=>f.kind==="movie" && path==="/movies/"+f.tmdbId);
    return film?.youtubeId ? youtubeWatchUrl(film.youtubeId) : "";
  }
  const [target,setTarget] = useState<Target>();
  const [listings,setListings] = useState<Listing[]>([]);
  const [candidate,setCandidate] = useState<Listing>();
  async function importListings(file:File) {
    setError("");
    setListings([]);
    setCandidate(undefined);
    try {
      if (file.size > 5 * 1024 * 1024) return setError("Choose a JSON file under 5 MB.");
      const rows = readListings(JSON.parse(await file.text()));
      if (!rows.length) return setError("No named MovieBoxHD watch pages found in this file.");
      setListings(rows);
    } catch { setError("Choose a valid JSON file from moviebox-links.py."); }
  }
  const [url,setUrl] = useState("");
  const [removing,setRemoving] = useState("");
  const [query,setQuery] = useState("");
  const [results,setResults] = useState<Title[]>([]);
  const [filter,setFilter] = useState("multi");
  const [show,setShow] = useState<Title>();
  const [seasons,setSeasons] = useState<Season[]>([]);
  const [season,setSeason] = useState<Season>();
  const [episodes,setEpisodes] = useState<Episode[]>([]);
  const [page,setPage] = useState(1);
  const [pages,setPages] = useState(0);
  const [searched,setSearched] = useState("");
  const [loading,setLoading] = useState("");
  const [items,setItems] = useState<Stream[]>([]);
  const [preview,setPreview] = useState("");
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [transfers,setTransfers]=useState<Record<string,Transfer>>({});
  const jobs=useRef(new Map<string,{controller:AbortController;start?:()=>void}>());
  const activeTransfers=Object.values(transfers);
  const uploading=activeTransfers.length>0;

  useEffect(() => {
    if (!active || jobs.current.size) return;
    const abort = new AbortController();
    if (embed) {
      fetch(online ? api+"/embeds" : "/stream-links.json",{signal:abort.signal,cache:"no-store"}).then(async r=>{
        if (!r.ok) throw new Error();
        setLinks(await r.json());
      }).catch(()=>{if (!abort.signal.aborted) setError("Could not load saved links.");});
      return ()=>abort.abort();
    }
    fetch(api + "/streams",{signal:abort.signal}).then(async r => {
      if (!r.ok) return setError((await r.json()).error);
      const records: Stream[] = await r.json();
      if (!jobs.current.size) setItems(records);
    }).catch(() => {if (!abort.signal.aborted) setError(offline);});
    return () => abort.abort();
  }, [active,embed,api,online]);

  useEffect(() => {
    if (!uploading) return;
    const warn = (event: BeforeUnloadEvent) => {event.preventDefault();event.returnValue=true;};
    window.addEventListener("beforeunload",warn);
    return () => window.removeEventListener("beforeunload",warn);
  },[uploading]);

  async function browse(path:string, apply:(data:{seasons:Season[];episodes:Episode[]})=>void|Promise<void>) {
    if (loading) return;
    setLoading(path.includes("/seasons/") ? "Loading episodes…" : "Loading seasons…");
    setError("");
    setNotice("");
    try {
      const res = await fetch(api + path);
      const data = await res.json();
      if (!res.ok) return setError(data.error);
      await apply(data);
    } catch {setError(offline);}
    finally {setLoading("");}
  }

  async function changeLink(selection:Target,remove=false) {
    if (loading) return;
    setLoading(remove ? "Removing link…" : "Saving link…");
    setError("");
    setNotice("");
    try {
      const response = await fetch(api+"/embeds"+selection.path,{
        method:remove ? "DELETE" : "PUT",body:remove ? undefined : url.trim()
      });
      const data = await response.json();
      if (!response.ok) return setError(data.error);
      setLinks(data);
      setCandidate(undefined);
      setPreview(remove ? "" : selection.path);
      setNotice(selection.title + (online ? (remove ? " · Link removed." : " · Saved. Live on the site within 5 minutes.") : remove ? " · Link removed locally." : " · Saved locally. Deploy the catalogue to publish."));
      setTarget(undefined);
      setRemoving("");
      window.scrollTo(0,0);
    } catch {setError(offline);}
    finally {setLoading("");}
  }

  function pick(target:Target) {
    setTarget(target);
    setUrl(existing(target.path));
    setNotice("");
    setError("");
    setRemoving("");
    window.scrollTo(0,0);
  }

  async function search(title:string, next=1, type=filter) {
    if (!title.trim() || loading) return;
    setLoading("Searching…");
    setError("");
    setNotice("");
    try {
      const res = await fetch(api + "/search?" + new URLSearchParams({type,q:title.trim(),page:String(next)}));
      const data = await res.json();
      if (!res.ok) return setError(data.error);
      setTarget(undefined);
      setShow(undefined);
      setSeason(undefined);
      setResults(data.titles);
      setPage(next);
      setPages(data.pages);
      setSearched(title.trim());
    } catch {setError(offline);}
    finally {setLoading("");}
  }

  function cancel(path:string) {
    jobs.current.get(path)?.controller.abort();
  }

  function send(target:Target,{file,subs,lang}:Selection,report:(result:Result)=>void) {
    const {path,title}=target;
    if (jobs.current.has(path)) return;
    if (subs && (!/^[a-z]{2,3}$/.test(lang) || !/\.(srt|vtt)$/i.test(subs.name) || !subs.size || subs.size>2097152))
      return report({error:"Choose an SRT or VTT up to 2 MB and enter a language code."});
    if (subs && target.replace?.tracks?.includes(lang)) return report({error:"This subtitle language is already attached."});
    if (file && (!file.size || !/\.(mp4|m4v|mov|webm|mkv|avi)$/i.test(file.name))) return report({error:"Choose a non-empty MP4, MOV, WebM, MKV or AVI file."});
    if (!file && !(target.replace && subs)) return;
    setNotice("");setError("");
    const controller=new AbortController();
    const {signal}=controller;
    function update(stage:string,loaded=0,total=file?.size ?? subs?.size ?? 0) {
      setTransfers(old=>({...old,[path]:{path,title,stage,loaded,total}}));
    }
    const queue=jobs.current;
    function pump(){
      let running=Array.from(queue.values()).filter(job=>!job.start).length;
      for (const job of queue.values()) {
        if (running>=3) break;
        if (job.start && !job.controller.signal.aborted) {
          const start=job.start;
          job.start=undefined;
          running++;
          start();
        }
      }
    }
    async function run(){
      let videoSaved=false;
      try {
        update("Queued");
        await new Promise<void>((resolve,reject)=>{
          const abort=()=>reject(signal.reason);
          signal.addEventListener("abort",abort,{once:true});
          queue.set(path,{controller,start:()=>{signal.removeEventListener("abort",abort);resolve();}});
          pump();
        });
        signal.throwIfAborted();
        const saved=!file ? target.replace! : online ? await uploadToR2<Stream>(api,target.path,target.replace?.key,file,signal,update) : await uploadVideo(api,target,file,signal,update);
        if (file) {
          videoSaved=true;
          setItems(old=>[saved,...old.filter(x=>x.key!==saved.key)]);
          window.dispatchEvent(new Event("r2changed"));
        }
        if (subs) {
          update("Uploading subtitles",0,subs.size);
          const response=await fetch(api+"/streams/"+saved.key+"/"+lang+".vtt",{method:"PUT",body:subs,signal});
          if (!response.ok) throw new Error((await response.json()).error);
          setItems(old=>old.map(i=>i.key===saved.key ? {...i,tracks:[...(i.tracks ?? []),lang]} : i));
          window.dispatchEvent(new Event("r2changed"));
        }
        report({notice:"Saved"});
        setNotice(title+" · Saved to R2.");
      } catch (err) {
        const message=signal.aborted ? "Upload cancelled." : err instanceof Error ? err.message : "Upload failed.";
        const error=videoSaved ? "Video saved. "+message : message;
        report({error,notice:videoSaved ? "Video saved" : undefined,retry:!videoSaved});
        if (!signal.aborted) setError(title+" · "+error);
      } finally {
        queue.delete(path);
        setTransfers(old=>{const next={...old};delete next[path];return next;});
        pump();
      }
    }
    void run();
  }

  const uploadedTitles = new Map<string,string>();
  for (const item of items) {
    const name = item.kind === "tv" ? item.showTitle || item.title.split(" · ")[0] : item.title;
    uploadedTitles.set(`/${item.kind}/${item.id}`, name);
  }

  return <div className={styles.streams}>
    <section>
      <div className={styles.row}><h2>Find a movie or show</h2><small>TMDB</small></div>
      <form onSubmit={e=>{e.preventDefault();void search(query);}}>
        <input type="search" value={query} onChange={e=>setQuery(e.target.value)} maxLength={150}
          aria-label="Search TMDB movies and TV shows" placeholder="Search movies and TV shows…" />
        <select aria-label="Media type" value={filter} disabled={!!loading} onChange={e=>{
          setFilter(e.target.value);
          if (query.trim()) void search(query,1,e.target.value);
          else {setSearched("");setShow(undefined);}
        }}>
          <option value="multi">All titles</option>
          <option value="movie">Movies</option>
          <option value="tv">TV shows</option>
        </select>
        <button className={styles.primary} disabled={!!loading || !query.trim()}>{loading === "Searching…" ? loading : "Search"}</button>
      </form>
      <p>{embed ? "Select a movie or episode, then paste a YouTube, Google Drive, Vimeo, Internet Archive or MovieBoxHD /play/ link." : "Upload up to 3 videos at once. Extra uploads start automatically as slots open. Keep this tab open until all transfers finish."}</p>
      {embed && <details className={styles.queue}>
        <summary>Import MovieBoxHD listings{listings.length ? " ("+listings.length+")" : ""}</summary>
        <p>Choose the JSON file from moviebox-links.py. Listings stay in this tab until you save a link.</p>
        <div>
          <input type="file" aria-label="MovieBoxHD listings" accept=".json,application/json" onChange={event=>{
            const file=event.target.files?.[0];
            if (file) void importListings(file);
            event.target.value="";
          }}/>
          {!!listings.length && <form onSubmit={event=>{
            event.preventDefault();
            if (!candidate) return;
            const title=candidate.title.replace(/\s*\[[^\]]+\]$/, "").trim();
            setQuery(title);
            setFilter("movie");
            void search(title,1,"movie");
          }}>
            <select aria-label="Imported movie" className={styles.listing} value={candidate?.url ?? ""} disabled={!!loading}
              onChange={event=>setCandidate(listings.find(row=>row.url===event.target.value))}>
              <option value="">Choose a movie…</option>
              {listings.map(row=><option key={row.url} value={row.url}>{row.title} {row.meta}</option>)}
            </select>
            <button disabled={!candidate || !!loading} className={styles.outline}>Find TMDB match</button>
          </form>}
        </div>
      </details>}
      {!embed && uploadedTitles.size > 0 && <div className={styles.uploadedTitles}>
        <span>Uploaded</span>
        <ul aria-label="Uploaded titles">
          {Array.from(uploadedTitles, ([href,name]) =>
            <li key={href}><a href={site+href} target="_blank" rel="noopener">{name}</a></li>
          )}
        </ul>
      </div>}
      {uploading && <details className={styles.queue}>
        <summary>{activeTransfers.filter(t=>t.stage!=="Queued").length} uploading · {activeTransfers.filter(t=>t.stage==="Queued").length} queued</summary>
        {activeTransfers.map(t=><div key={t.path}>
          <b>{t.title}</b>
          <UploadMeter upload={t} result={{}} ready="" cancel={()=>cancel(t.path)}/>
        </div>)}
      </details>}
      {embed && target && <div className={styles.linkEditor}>
        <h3>{target.title}</h3>
        {candidate && target.path.startsWith("/movies/") && <div className={styles.savedLink}>
          <a href={candidate.url} target="_blank" rel="noopener noreferrer">{candidate.title} {candidate.meta} ↗</a>
          <button className={styles.outline} disabled={!!loading || url===candidate.url} onClick={()=>setUrl(candidate.url)}>
            {url===candidate.url ? "Listing selected" : "Use this listing"}
          </button>
        </div>}
        <form onSubmit={e=>{e.preventDefault();void changeLink(target);}}>
          <input aria-label="Video link" type="text" placeholder="Paste a video link" maxLength={2048} value={url} onChange={e=>setUrl(e.target.value)} required />
          <button className={styles.primary} disabled={!!loading || !url.trim()}>Save link</button>
          <button type="button" className={styles.outline} disabled={!!loading} onClick={()=>{setTarget(undefined);setError("");}}>Cancel</button>
        </form>
        <p>Links are public once published. Use videos you can share and allow embedding on Movieflix.</p>
      </div>}
      {loading && <p role="status">{loading}</p>}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </section>
    {show && <section>
      <div className={styles.row}>
        <h2>{show.title} {show.year && "("+show.year+")"}</h2>
        <button disabled={!!loading} onClick={()=>{setShow(undefined);setError("");}}>← Results</button>
      </div>
      <div className={styles.seasons} aria-label="Seasons" role="group">
        {seasons.map(s=><button key={s.id} className={season?.id===s.id ? styles.primary : styles.outline}
          disabled={!!loading} aria-pressed={season?.id===s.id}
          onClick={()=>browse("/tv/"+show.id+"/seasons/"+s.number,data=>{
            setSeason(s);
            setEpisodes(data.episodes);
          })}>
          {s.number===0 ? "Specials" : "Season "+s.number} <span>{s.count}</span>
        </button>)}
      </div>
      {!seasons.length && <p>No seasons listed on TMDB yet.</p>}
      {seasons.length>0 && !season && <p>Select a season to see its episodes.</p>}
      {season && <>
        <div className={styles.episodeHeading}>
          <h3>{season.name}</h3>
          <small>{episodes.filter(e=>(embed ? links : items).some(i=>i.kind==="tv" && i.id===show.id && i.episodeId===e.id)).length} of {episodes.length} {embed ? "linked" : "uploaded"}</small>
        </div>
        {!episodes.length && <p>No episodes listed for this season yet.</p>}
        {episodes.map(e=>{
          const code = "S"+String(season.number).padStart(2,"0")+"E"+String(e.number).padStart(2,"0");
          const saved = (embed ? links : items).find(i=>i.kind==="tv" && i.id===show.id && i.episodeId===e.id);
          const previous=items.find(i=>i.cloud && i.kind==="tv" && i.id===show.id && i.episodeId===e.id);
          const selection={replace:previous,title:show.title+" · "+code+" · "+e.name,path:"/tv/"+show.id+"/seasons/"+season.number+"/episodes/"+e.id};
          return <article className={styles.episode} key={e.id}>
            <div className={styles.still} style={{backgroundImage:e.still ? `url("${tmdbImage(e.still,"w300")}")` : undefined}}>
              <b>{code}</b>
            </div>
            <div>
              <h3>{e.name || "Episode "+e.number}</h3>
              <small>{[e.airDate,e.runtime ? e.runtime+" min" : null,saved ? (embed ? "Linked" : previous ? null : "Local only") : null].filter(Boolean).join(" · ")}</small>
              <p>{e.overview}</p>
            </div>
            {embed ? <button className={saved ? styles.primary+" "+styles.linked : styles.primary} disabled={!!loading}
              aria-label={"Embed link for "+code+" "+e.name} onClick={()=>pick(selection)}>
              {saved ? "✓ Edit link" : "Add link"}
            </button> : <UploadFields target={selection} busy={!!loading}
              upload={transfers[selection.path]} send={send} cancel={()=>cancel(selection.path)}/>}
          </article>;
        })}
      </>}
    </section>}
    {searched && !show && <section>
      <div className={styles.row}><h2>Results for “{searched}”</h2>{pages>1 && <small>{page} / {pages}</small>}</div>
      {!results.length && <p>No matches. Try a shorter title or another spelling.</p>}
      <div className={embed ? styles.movies : styles.movieRows}>
        {results.map(m=>{
          const movie=items.find(i=>i.cloud && i.kind==="movie" && i.id===m.id);
          const selection={replace:movie,title:m.title,path:"/movies/"+m.id};
          const linked=embed && !!existing(selection.path);
          return <article key={m.kind+m.id}>
          <Poster movie={m} />
          <div>
            <h3>{m.title}</h3>
            <small>{m.kind==="tv" ? "TV show" : "Movie"} · {m.year || "Year unknown"} · TMDB {m.id}</small>
            <p>{m.overview}</p>
          </div>
            {m.kind==="tv" ?
              <button className={styles.primary} disabled={!!loading} aria-label={"View seasons for "+m.title}
                onClick={()=>browse("/tv/"+m.id,data=>{
                  setTarget(undefined);
                  setShow(m);
                  setSeason(undefined);
                  setSeasons(data.seasons);
                  window.scrollTo(0,0);
                })}>View seasons →</button> :
              embed ? <button className={linked ? styles.primary+" "+styles.linked : styles.primary} disabled={!!loading}
                onClick={()=>pick(selection)} aria-label={"Embed link for "+m.title}>
                {linked ? "✓ Edit link" : "Add link"}
              </button> : <UploadFields target={selection} busy={!!loading}
                upload={transfers[selection.path]} send={send} cancel={()=>cancel(selection.path)}/>}
        </article>;})}
      </div>
      {pages>1 && <div className={styles.pager}>
        <button className={styles.outline} disabled={page<=1 || !!loading} onClick={()=>search(searched,page-1)}>Previous</button>
        <button className={styles.outline} disabled={page>=pages || !!loading} onClick={()=>search(searched,page+1)}>Next</button>
      </div>}
    </section>}
    {embed && <section>
      <div className={styles.row}><h2>Saved links</h2><small>{links.length} videos</small></div>
      {!links.length && <p>New links will appear here. Existing YouTube catalogue entries stay available separately.</p>}
      {links.map(link=>{
        const page = link.kind==="movie" && link.provider==="MovieBoxHD" && movieBoxPage(link.url);
        return <div key={link.path}>
        <div className={styles.savedLink}>
          <div><h3>{link.title}</h3><small>{link.provider} · TMDB {link.id}</small></div>
          {page && <a className={styles.outline} href={site+page.alias} target="_blank" rel="noopener">Play link ↗</a>}
          <a className={styles.outline} href={`${site}/${link.kind}/${link.id}`} target="_blank" rel="noopener">View title ↗</a>
          <button className={styles.outline} onClick={()=>setPreview(preview===link.path ? "" : link.path)}>{preview===link.path?"Close":"Preview"}</button>
          <button disabled={!!loading} className={styles.outline} onClick={()=>pick(link)}>Edit</button>
          {removing===link.path ? <>
            <button disabled={!!loading} className={styles.primary} onClick={()=>changeLink(link,true)}>Confirm removal</button>
            <button className={styles.outline} onClick={()=>setRemoving("")}>Cancel</button>
          </> : <button disabled={!!loading} className={styles.outline} onClick={()=>setRemoving(link.path)}>Remove</button>}
        </div>
        {preview===link.path && <MoviePlayer embedded src={link.url} title={link.title} />}
      </div>;})}
    </section>}
  </div>;
}
