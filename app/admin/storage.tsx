"use client";

import { useEffect, useState } from "react";
import styles from "./admin.module.css";

type Usage = {state:"ready"; bucket:string; used:number; allowance:number} | {state:"unavailable"|"account"|"disconnected"};
const gb = (bytes:number) => bytes>0 && bytes<1e6 ? Math.ceil(bytes/1000)+" KB" : bytes>0 && bytes<1e9 ? (bytes/1e6).toFixed(1)+" MB" : (bytes/1e9).toFixed(2) + " GB";

export function Storage({api}:{api:string}) {
  const [usage,setUsage] = useState<Usage>();
  useEffect(()=>{
    const controller = new AbortController();
    async function read() {
      try {
        const res = await fetch(api+"/storage",{signal:controller.signal,cache:"no-store"});
        if (!res.ok) throw new Error();
        setUsage(await res.json());
      } catch {
        if (!controller.signal.aborted) setUsage({state:"unavailable"});
      }
    }
    void read();
    const timer = setInterval(read, 5 * 60 * 1000);
    window.addEventListener("r2changed",read);
    return ()=>{window.removeEventListener("r2changed",read);controller.abort();clearInterval(timer);};
  },[api]);
  return <div className={styles.storage} title="Current bucket size. The app limits uploads to 10 GB. Other buckets, incomplete uploads and request costs are excluded.">
    <div>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M3 14 6 5h12l3 9M3 14h18v6H3zM6 17h2m2 0h2"/></svg>
      Cloudflare R2
    </div>
    {usage?.state==="ready" ? <>
      <progress aria-label="R2 Standard storage used" max={usage.allowance} value={Math.min(usage.used,usage.allowance)} />
      <b>{gb(Math.abs(usage.allowance-usage.used))} {usage.used>usage.allowance?"over":"left"}</b>
      <small>{gb(usage.used)} of {usage.allowance/1e9} GB used</small>
      <small>{usage.bucket} · app limit</small>
    </> : <small>{!usage ? "Checking storage…" : usage.state==="account" ? "Select an account" : "Usage unavailable"}</small>}
  </div>;
}
