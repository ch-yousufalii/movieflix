"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { tmdbImage } from "@/_lib/site";
import { summarize, type Title } from "./stats";
import { useTraffic, TrafficPanels } from "./traffic";
import { Streams } from "./streams";
import { Storage } from "./storage";
import styles from "./admin.module.css";

const paths = {
  Dashboard: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  Catalogue: "M3 4h18v16H3z M7 4v16 M17 4v16 M3 9h4m10 0h4M3 15h4m10 0h4M7 12h10",
  "Embed Links": "M10 13a5 5 0 0 0 7 0l3-3a5 5 0 1 0-7-7l-2 2 M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2",
  "Upload Streams": "M12 16V3M6 9l6-6 6 6M3 15v6h18v-6",
  Insights: "M4 20V9m8 11V3m8 17v-7",
  star: "m12 2 3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1z",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  external: "M5 19 19 5M6 5h13v13",
  search: "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 6 6",
  play: "M6 4v16l13-8z",
  download: "M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5",
};
function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

const tabs = ["Dashboard", "Catalogue", "Insights", "Upload Streams", "Embed Links"] as const;
type Tab = typeof tabs[number];
const pageSize = 10;

function subscribe(update: () => void) {
  window.addEventListener("popstate", update);
  window.addEventListener("adminview", update);
  return () => { window.removeEventListener("popstate", update); window.removeEventListener("adminview", update); };
}
function currentTab() {
  return tabs.find(t => t.toLowerCase().replace(" ", "-") === new URLSearchParams(location.search).get("view")) ?? "Dashboard";
}

type Props = { films: Title[]; api?: string; account?: string };

export function Catalogue({ films, api = "http://127.0.0.1:3011", account }: Props) {
  // `account` is set only by the online admin at team.movieflix.xyz.
  const home = account ? "/" : "/admin", site = account ? "https://www.movieflix.xyz" : "";
  const {data, message} = useTraffic(account ? api + "/traffic" : "/local-traffic.json");
  const dark = useSyncExternalStore(subscribe, () => localStorage.getItem("mf-admin-dark") === "true", () => false);
  const tab = useSyncExternalStore(subscribe, currentTab, () => "Dashboard");
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("");
  const [order, setOrder] = useState("Default order");
  const [page, setPage] = useState(0);
  const stats = useMemo(() => summarize(films), [films]);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = films.filter(f => (!genre || f.genres.includes(genre)) && (f.title.toLowerCase().includes(q) || String(f.tmdbId) === q));
    if (order === "Highest rated") list.sort((a,b) => Number(b.rating) - Number(a.rating));
    if (order === "Newest first") list.sort((a,b) => Number(b.year) - Number(a.year));
    if (order === "Title A–Z") list.sort((a,b) => a.title.localeCompare(b.title));
    return list;
  }, [films, genre, query, order]);

  function navigate(next: Tab, filter = "") {
    window.history.pushState(null, "", next === "Dashboard" ? home : home + "?view=" + next.toLowerCase().replace(" ", "-"));
    window.dispatchEvent(new Event("adminview"));
    setPage(0);
    setQuery("");
    setGenre(filter);
    setOrder("Default order");
    window.scrollTo(0, 0);
  }

  const descriptions = [films.filter(f => f.year).length + " with release dates", "Across the catalogue", stats.rated + " rated titles", stats.timed + " known runtimes"];
  const metrics = [
    ["Playable titles", films.length],
    ["Genres", stats.genres.length],
    ["Average rating", stats.average, "/ 10"],
    ["Total runtime", Math.floor(stats.minutes / 60).toLocaleString("en-US"), "hrs"],
  ] as const;
  const coverage = [
    ["Release year", films.filter(f => f.year).length],
    ["Poster", films.filter(f => f.posterPath).length],
    ["Rating", stats.rated], ["Runtime", stats.timed],
    ["Genre", films.filter(f => f.genres.length).length],
  ] as const;
  const max = Math.max(1, ...stats.decades.map(([, count]) => count));
  const start = page * pageSize;
  const overview = tab === "Dashboard";
  const visible = overview ? matches.slice(0, 5) : matches.slice(start, start + pageSize);

  function exportStats() {
    const rows = [["Metric", "Value"], ...metrics.map(([label, value]) => [label, String(value).replaceAll(",", "")]),
      ...stats.decades.map(([year, count]) => [year + "s", count]), ...stats.genres, ...coverage.map(([label,count]) => ["Titles with " + label, count])];
    const url = URL.createObjectURL(new Blob([rows.map(row => row.join(",")).join("\r\n")], {type:"text/csv"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = "movieflix-statistics.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className={styles.admin} data-dark={dark}>
      <header>
        <div className={styles.bar}>
          <button className={styles.logo} onClick={() => navigate("Dashboard")} aria-label="MovieFlix admin home">
            <span><Icon name="play" /></span>MovieFlix <small>Admin</small>
          </button>
          <nav aria-label="Admin">
            {tabs.map(t => <button key={t} aria-current={tab === t ? "page" : undefined} onClick={() => navigate(t)}><Icon name={t} />{t}</button>)}
          </nav>
          <Storage api={api} />
          <div className={styles.bottom}>
            <button className={styles.outline} onClick={() => {localStorage.setItem("mf-admin-dark", String(!dark)); window.dispatchEvent(new Event("adminview"));}}>{dark ? "Light" : "Dark"} mode</button>
          </div>
          <a className={styles.outline} href={site || "/"} target="_blank" rel="noopener">View site <Icon name="external" /></a>
          {account && <form action="/team/session" method="post"><button className={styles.outline} name="signout" title={account}>Sign out</button></form>}
        </div>
      </header>
      <main id="main">
        <div className={styles.heading}>
          <div>
            <h1>{tab}</h1>
          </div>
          {tab !== "Upload Streams" && tab !== "Embed Links" && <div className={styles.actions}>
            <small role="status">{data ? message : "Auto-refresh every 18 hours"}</small>
            <button className={styles.outline} onClick={() => window.location.reload()}>Refresh</button>
            {tab === "Insights" && <button className={styles.primary} onClick={exportStats}><Icon name="download" />Catalogue CSV</button>}
          </div>}
        </div>
        {(tab === "Embed Links" || tab === "Upload Streams") && <p>Uploads and saved links are archived. Public movie playback uses VidSrc and VidRock only.</p>}
        {tab === "Embed Links" && <Streams api={api} site={site} active embed films={films} />}
        <div hidden={tab !== "Upload Streams"}><Streams api={api} site={site} active={tab === "Upload Streams"} /></div>
        {tab !== "Upload Streams" && tab !== "Embed Links" && <>
        {tab !== "Catalogue" && <TrafficPanels data={data} message={message} overview={overview} films={films} onDetails={() => navigate("Insights")} />}
        {tab !== "Catalogue" && <>
          <div className={styles.metrics}>
            {metrics.map(([label, value, unit], index) => <section key={label}>
              <div><h2>{label}</h2><strong>{value}</strong> <small>{unit}</small><p>{descriptions[index]}</p></div>
            </section>)}
          </div>
          <div className={styles.charts}>
            <section>
              <div className={styles.row}><h2>Titles by release decade</h2><small>{coverage[0][1]} dated titles</small></div>
              <div className={styles.bars}>
                {stats.decades.map(([year, count]) => <div key={year}>
                  <b style={{ height: count / max * 100 + "%" }}><span>{count}</span></b>
                  <small>{year}s</small>
                </div>)}
              </div>
            </section>
            <section>
              <div className={styles.row}><h2>Top genres</h2>{overview && <button onClick={() => navigate("Insights")}>Insights <Icon name="arrow" /></button>}</div>
              {stats.genres.slice(0,5).map(([name,count]) => <button className={styles.genre} key={name} onClick={() => navigate("Catalogue",name)}>
                {name}<span><i style={{width: count / stats.genres[0][1] * 100 + "%"}} /></span><b>{count}</b>
              </button>)}
            </section>
          </div>
        </>}
        {tab === "Insights" ? <div className={styles.charts}>
          <section>
            <h2>Metadata coverage</h2>
            <p>Missing values and zero ratings or runtimes are excluded from totals and averages.</p>
            {coverage.map(([label,count]) => <div className={styles.line} key={label}>{label}<b>{count} / {films.length}</b></div>)}
          </section>
          <section><h2>All genres</h2><p>Each title can appear in multiple genres.</p>
            {stats.genres.map(([name,count]) => <button className={styles.line} key={name} onClick={() => navigate("Catalogue",name)}>{name}<b>{count}</b></button>)}
          </section>
        </div> : <section className={styles.library}>
          {overview ? <div className={styles.row}><h2>Catalogue preview</h2><button onClick={() => navigate("Catalogue")}>View catalogue <Icon name="arrow" /></button></div>
            : <div className={styles.filters}>
              <label><Icon name="search" /><input type="search" aria-label="Search catalogue" placeholder="Search titles or TMDB ID" value={query} onChange={e => {setQuery(e.target.value);setPage(0);}} /></label>
              <select aria-label="Genre" value={genre} onChange={e => {setGenre(e.target.value);setPage(0);}}>
                <option value="">All genres</option>{stats.genres.map(([name]) => <option key={name}>{name}</option>)}
              </select>
              <select aria-label="Sort titles" value={order} onChange={e => {setOrder(e.target.value);setPage(0);}}>
                {["Default order","Newest first","Highest rated","Title A–Z"].map(o => <option key={o}>{o}</option>)}
              </select>
            </div>}
          <table>
            <thead><tr>{["Title","Year","Genre","Runtime","Rating","Playback"].map(col => <th key={col}>{col}</th>)}</tr></thead>
            <tbody>{visible.map(f => <tr key={f.tmdbId}>
              <td><a href={`${site}/${f.kind}/${f.tmdbId}`}>
                <span className={styles.poster} style={{backgroundImage:f.posterPath ? `url("${tmdbImage(f.posterPath,"w92")}")` : undefined}} />
                {f.title}</a></td>
              <td>{f.year || "—"}</td><td>{f.genres[0] || "—"}</td><td>{f.runtime ? f.runtime + " min" : "—"}</td>
              <td>{f.rating ? <span className={styles.rating}><Icon name="star" />{f.rating.toFixed(1)}</span> : "—"}</td>
              <td><a href={`${site}/watch/${f.tmdbId}`} aria-label={`Watch ${f.title}`}><Icon name="play" />Watch</a></td>
            </tr>)}</tbody>
          </table>
          {!matches.length && <div className={styles.row}>No titles found.<button onClick={() => navigate("Catalogue")}>Clear filters</button></div>}
          {!overview && matches.length > 0 && <div className={styles.pager}>
            <span aria-live="polite">{start + 1}–{start + visible.length} of {matches.length}</span>
            <button className={styles.outline} disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
            <button className={styles.outline} disabled={start + pageSize >= matches.length} onClick={() => setPage(page + 1)}>Next</button>
          </div>}
        </section>}
        </>}
      </main>
    </div>
  );
}
