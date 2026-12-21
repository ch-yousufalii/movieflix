"use client";

import { useCallback, useEffect, useState } from "react";
import type { Title } from "./stats";
import styles from "./admin.module.css";

type Traffic = {
  updated: number;
  active?: number;
  cities?: [string, number][];
  pages?: [string, number][];
  movies?: [string, number][];
  totals: number[];
  countries: [string, number][];
  sources: [string, number][];
  devices: [string, number][];
  dates: [string, number][];
};

export function useTraffic() {
  const [data, setData] = useState<Traffic>();
  const [message, setMessage] = useState("Reading local report…");
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/local-traffic.json", {cache:"no-store"});
      if (!res.ok) throw new Error();
      const result = await res.json();
      if (result.updated) {
        setData(result);
        setMessage("Updated " + new Date(result.updated).toLocaleString("en-GB", {dateStyle:"medium",timeStyle:"short"}));
      } else {
        setData(undefined);
        setMessage(result.status === "unconfigured" ? "GA4 reporting is not connected" : "Report unavailable");
      }
    } catch {
      setMessage("Could not load the local report");
    }
  }, []);
  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const timer = setInterval(() => { if (location.search.includes("view=upload-streams")) void refresh(); else window.location.reload(); }, 18 * 60 * 60 * 1000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [refresh]);
  return {data, message};
}

export function TrafficPanels({ data, message, overview, films, onDetails }: {
  data?: Traffic;
  message: string;
  overview: boolean;
  films: Title[];
  onDetails: () => void;
}) {
  const groups: [string, [string, number][] | undefined, string][] = [
    ["Countries", data?.countries, "Sessions"],
    ["Traffic sources", data?.sources, "Sessions"],
    ["Devices", data?.devices, "Sessions"],
  ];
  if (!overview) groups.push(["Cities", data?.cities, "Sessions"], ["Popular pages", data?.pages, "Views"], ["Movie detail pages", data?.movies, "Views"]);

  function displayName(key: string) {
    const path = key.match(/^\/(movie|watch|tv)\/(\d+)\/?$/);
    if (!path) return key;
    const film = films.find(f => f.tmdbId === Number(path[2]) && (path[1] === "watch" || f.kind === path[1]));
    return film ? (path[1] === "watch" ? "Watch · " : "") + film.title : key;
  }

  return <>
    <div className={styles.row}>
      <h2>Visitor insights</h2>
      {overview ? <button onClick={onDetails}>All insights →</button> : <small>GA4 · Last 14 complete days</small>}
    </div>
    {!data ? <section className={styles.notice}>
      <h2>{message}</h2>
      <p>Visitor counts, countries and traffic sources will appear here when Movieflix has read access.</p>
      <details>
        <summary>Connect Google Analytics</summary>
        <ol>
          <li>Open <a href="https://analytics.google.com/" target="_blank" rel="noopener">Google Analytics</a> and copy the numeric property ID from Admin → Property details.</li>
          <li>Enable the <a href="https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com" target="_blank" rel="noopener">Analytics Data API</a> and grant the service account Viewer access to this property.</li>
          <li>Set <code>GA4_PROPERTY_ID</code> and <code>GOOGLE_APPLICATION_CREDENTIALS</code> in <code>.env.local</code>. Use a file path outside the project for the private key.</li>
          <li>Run <code>pnpm admin:reports</code> and click Refresh.</li>
        </ol>
      </details>
    </section> : <>
      <div className={styles.period}>
        <span>Last 14 complete days · GA4</span>
        {data.active !== undefined && <span>{data.active.toLocaleString()} active users in the 30 minutes before the snapshot</span>}
      </div>
      <div className={styles.metrics}>
        {["Sessions","Visitors","Page views","New visitors"].map((label, i) =>
          <section key={label}><div><h2>{label}</h2><strong>{data.totals[i].toLocaleString()}</strong></div></section>)}
      </div>
      <div className={styles.traffic}>
        {groups.map(([label,rows,unit]) => <section key={label}>
          <div className={styles.row}><h2>{label}</h2><small>{unit}</small></div>
          {!rows?.length && <p>{rows ? "No activity reported" : "Report unavailable"}</p>}
          {rows?.slice(0, overview ? 5 : rows.length).map(([key,count]) => <div key={key} className={styles.breakdown}>
            <div className={styles.line}><span title={key}>{unit === "Views" ? displayName(key) : key}</span><b>{count.toLocaleString()}</b></div>
            <progress max={Math.max(1,rows[0][1])} value={count} aria-label={key} />
          </div>)}
        </section>)}
      </div>
      {data.dates.length > 0 && <section className={styles.notice}>
        <h2>Daily sessions</h2>
        <div className={styles.bars}>
          {data.dates.map(([date,count]) => <div key={date}>
            <b style={{height:count / Math.max(1,...data.dates.map(d => d[1])) * 100 + "%"}}><span>{count}</span></b>
            <small>{date.slice(6)}/{date.slice(4,6)}</small>
          </div>)}
        </div>
      </section>}
    </>}
    <div className={styles.row}><h2>Catalogue statistics</h2></div>
  </>;
}
