"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

type Signed = { url: string; expiresAt: number };
type Phase = "idle" | "loading" | "ready" | "error";

const REFRESH_MARGIN_MS = 60_000; // treat a URL as expired a minute early
const SAVE_EVERY_MS = 5_000;
const posKey = (api: string) => `mf:pos:${api.replace("/api/play/", "")}`; // unchanged key for titles
const noopSubscribe = () => () => {};
const SUB_KEY = "mf:subtitles"; // the viewer's last subtitle language, or "off"

export type PlayerSubtitle = { id: number; lang: string; label: string };

function fmt(t: number) {
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  return `${h ? `${h}:` : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(s).padStart(2, "0")}`;
}

async function requestUrl(api: string, reason: "start" | "refresh"): Promise<Signed> {
  const res = await fetch(api, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) {
    const msg = res.status === 429 ? "Too many requests. Wait a minute and try again." : res.status === 404 ? "This title is not available right now." : "Could not start playback.";
    throw new Error(msg);
  }
  return res.json();
}

function reportError(api: string, detail: { code?: number; message?: string; at?: number }) {
  void fetch(`${api}/event`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event: "play_error", detail }),
    keepalive: true,
  }).catch(() => {});
}

/**
 * Native <video> on one MP4. Asks for a signed URL only when the viewer presses play, refreshes it
 * transparently before it expires (a media element can't read the HTTP status of a failed range
 * request, so URL age is checked before seeks and after errors), and remembers the position.
 */
/** `api` overrides the play endpoint (media-source items use /api/sources/play/<item id>). */
export function Player({ titleId, api: apiOverride, title, poster, subtitles = [] }: { titleId: number; api?: string; title: string; poster?: string | null; subtitles?: PlayerSubtitle[] }) {
  const api = apiOverride ?? `/api/play/${titleId}`;
  const video = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const signed = useRef<Signed | null>(null);
  const refreshing = useRef<Promise<void> | null>(null);
  const retried = useRef(false);
  const lastSave = useRef(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);

  // Subtitles: remembered per browser; the native CC menu and our buttons stay in sync.
  const savedSub = useSyncExternalStore(noopSubscribe, () => localStorage.getItem(SUB_KEY) ?? "off", () => "off");
  const [pickedSub, setPickedSub] = useState<string | null>(null);
  const wanted = pickedSub ?? savedSub;
  const sub = subtitles.some((s) => s.lang === wanted) ? wanted : "off";
  const chooseSub = (lang: string) => {
    setPickedSub(lang);
    localStorage.setItem(SUB_KEY, lang);
  };
  useEffect(() => {
    const tracks = video.current?.textTracks;
    if (!tracks) return;
    for (const t of Array.from(tracks)) t.mode = t.language === sub ? "showing" : "disabled";
  }, [sub, phase, subtitles]);
  useEffect(() => {
    const tracks = video.current?.textTracks;
    if (!tracks) return;
    const onChange = () => {
      const showing = Array.from(tracks).find((t) => t.mode === "showing");
      setPickedSub(showing?.language ?? "off");
    };
    tracks.addEventListener("change", onChange);
    return () => tracks.removeEventListener("change", onChange);
  }, []);
  // Saved position from this browser; null on the server so hydration matches.
  const resumeAt = useSyncExternalStore(
    noopSubscribe,
    () => {
      const saved = Number(localStorage.getItem(posKey(api)));
      return saved > 30 ? saved : null;
    },
    () => null,
  );

  const expired = () => !signed.current || Date.now() > signed.current.expiresAt - REFRESH_MARGIN_MS;

  /** Swap in a fresh URL and continue from `at` without reloading the page. */
  const refresh = useCallback(
    (at: number, autoplay: boolean) => {
      refreshing.current ??= (async () => {
        const v = video.current!;
        const next = await requestUrl(api, "refresh");
        signed.current = next;
        v.src = next.url;
        await new Promise<void>((resolve, reject) => {
          const ok = () => {
            v.removeEventListener("error", bad);
            resolve();
          };
          const bad = () => {
            v.removeEventListener("loadedmetadata", ok);
            reject(new Error("load failed"));
          };
          v.addEventListener("loadedmetadata", ok, { once: true });
          v.addEventListener("error", bad, { once: true });
        });
        v.currentTime = at;
        if (autoplay) await v.play().catch(() => {});
      })().finally(() => {
        refreshing.current = null;
      });
      return refreshing.current;
    },
    [api],
  );

  const start = useCallback(
    async (from: number) => {
      setError(null);
      setPhase("loading");
      retried.current = false;
      try {
        const s = await requestUrl(api, "start");
        signed.current = s;
        const v = video.current!;
        v.src = s.url;
        v.addEventListener(
          "loadedmetadata",
          () => {
            if (from > 0 && from < v.duration - 10) v.currentTime = from;
          },
          { once: true },
        );
        setPhase("ready");
        await v.play().catch(() => {}); // autoplay may be blocked; controls stay available
        box.current?.focus();
      } catch (err) {
        setPhase("error");
        setError(err instanceof Error ? err.message : "Could not start playback.");
      }
    },
    [api],
  );

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const onSeeking = () => {
      if (phase === "ready" && expired() && !refreshing.current) {
        void refresh(v.currentTime, !v.paused).catch(() => setPhase("error"));
      }
    };
    const onError = () => {
      if (phase !== "ready" || refreshing.current) return;
      const at = v.currentTime;
      const code = v.error?.code;
      // Expired URL or flaky network: get a new URL once and carry on from the same time.
      if (!retried.current) {
        retried.current = true;
        void refresh(at, true)
          .then(() => {
            retried.current = false;
          })
          .catch(() => {
            setPhase("error");
            setError("Playback stopped. Check your connection and try again.");
            reportError(api, { code, message: "refresh_failed", at });
          });
        return;
      }
      setPhase("error");
      setError("Playback stopped. Check your connection and try again.");
      reportError(api, { code, message: v.error?.message, at });
    };
    const onStall = () => {
      if (phase === "ready" && expired() && !refreshing.current) void refresh(v.currentTime, true).catch(() => {});
    };
    const onTime = () => {
      const now = Date.now();
      if (now - lastSave.current < SAVE_EVERY_MS) return;
      lastSave.current = now;
      if (v.duration && v.currentTime > v.duration - 60) localStorage.removeItem(posKey(api));
      else if (v.currentTime > 5) localStorage.setItem(posKey(api), String(Math.floor(v.currentTime)));
    };
    const onEnded = () => localStorage.removeItem(posKey(api));
    v.addEventListener("seeking", onSeeking);
    v.addEventListener("error", onError);
    v.addEventListener("stalled", onStall);
    v.addEventListener("waiting", onStall);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("ended", onEnded);
    return () => {
      v.removeEventListener("seeking", onSeeking);
      v.removeEventListener("error", onError);
      v.removeEventListener("stalled", onStall);
      v.removeEventListener("waiting", onStall);
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("ended", onEnded);
    };
  }, [phase, refresh, api]);

  function onKey(e: React.KeyboardEvent) {
    const v = video.current;
    if (!v || phase !== "ready" || e.target instanceof HTMLButtonElement) return;
    const k = e.key.toLowerCase();
    if (k === " " || k === "k") {
      if (v.paused) void v.play();
      else v.pause();
    } else if (k === "f") {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void box.current?.requestFullscreen();
    } else if (k === "m") v.muted = !v.muted;
    else if (k === "arrowright" || k === "l") v.currentTime = Math.min(v.duration || Infinity, v.currentTime + 10);
    else if (k === "arrowleft" || k === "j") v.currentTime = Math.max(0, v.currentTime - 10);
    else return;
    e.preventDefault();
  }

  return (
    <div className="space-y-3">
      <div
        ref={box}
        tabIndex={-1}
        onKeyDown={onKey}
        className="relative aspect-video w-full overflow-hidden rounded-lg bg-black outline-none"
        aria-label={`${title} player`}
      >
        <video
          ref={video}
          controls={phase === "ready"}
          preload="metadata"
          playsInline
          poster={poster ?? undefined}
          className="h-full w-full"
          aria-label={title}
          data-testid="video"
        >
          {subtitles.map((s) => (
            <track key={s.id} kind="subtitles" src={`/api/subtitles/${s.id}`} srcLang={s.lang} label={s.label} />
          ))}
        </video>
        {phase !== "ready" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/60 p-6 text-center">
            {phase === "loading" && (
              <div role="status" className="flex items-center gap-3">
                <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden />
                Loading…
              </div>
            )}
            {phase === "error" && (
              <>
                <p role="alert">{error}</p>
                <button onClick={() => start(video.current?.currentTime || resumeAt || 0)} className="rounded-md bg-red-600 px-5 py-2.5 font-semibold hover:bg-red-500">
                  Retry
                </button>
              </>
            )}
            {phase === "idle" &&
              (resumeAt ? (
                <div className="flex flex-wrap justify-center gap-3">
                  <button onClick={() => start(resumeAt)} className="rounded-md bg-red-600 px-5 py-2.5 font-semibold hover:bg-red-500">
                    ▶ Resume from {fmt(resumeAt)}
                  </button>
                  <button
                    onClick={() => {
                      localStorage.removeItem(posKey(api));
                      void start(0);
                    }}
                    className="rounded-md border border-white/30 px-5 py-2.5 font-semibold hover:bg-white/10"
                  >
                    Start over
                  </button>
                </div>
              ) : (
                <button onClick={() => start(0)} className="rounded-md bg-red-600 px-6 py-3 text-lg font-semibold hover:bg-red-500">
                  ▶ Play
                </button>
              ))}
          </div>
        )}
      </div>
      {subtitles.length > 0 && (
        <div role="group" aria-label="Subtitles" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="mr-1 text-white/60">Subtitles</span>
          {[{ lang: "off", label: "Off" }, ...subtitles].map((s) => (
            <button
              key={s.lang}
              onClick={() => chooseSub(s.lang)}
              aria-pressed={sub === s.lang}
              className={`rounded-full px-3 py-1 transition ${sub === s.lang ? "bg-red-600 font-semibold text-white" : "bg-white/10 text-white/80 hover:bg-white/20"}`}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
