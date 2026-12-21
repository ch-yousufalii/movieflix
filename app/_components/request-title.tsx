"use client";

import { useState } from "react";
import type { Detail } from "@/_lib/catalogue";
import { SITE_URL } from "@/_lib/site";

export function RequestTitle({ id, kind, title, year }: Pick<Detail, "id" | "kind" | "title" | "year">) {
  const [status, setStatus] = useState<"ready" | "sending" | "sent" | "failed">("ready");
  const label = kind === "tv" ? "series" : "movie";

  async function sendRequest() {
    if (status === "sending" || status === "sent") return;
    setStatus("sending");
    const body = new FormData();
    body.set("subject", title.replace(/[\r\n]+/g, " ").trim());
    body.set("title", title);
    body.set("type", kind === "tv" ? "TV series" : "Movie");
    if (year) body.set("year", year);
    body.set("tmdb_id", String(id));
    body.set("link", `${SITE_URL}/${kind}/${id}`);
    try {
      const response = await fetch("https://formspree.io/f/xanawnwy", {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
        credentials: "omit",
        signal: AbortSignal.timeout(20000),
      });
      const result = await response.json();
      setStatus(response.ok && result.ok !== false && !result.errors?.length ? "sent" : "failed");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <div className="flex max-w-full flex-col gap-2 text-center">
      <span className="rounded-md border border-neutral-300 px-3 py-2.5 text-xs text-neutral-600" title="We only stream titles we are licensed to show">
        Not streaming on MovieFlix yet
      </span>
      <div role="status">
        {status === "sent" ? (
          <p className="rounded-md bg-white px-3 py-2.5 text-sm font-semibold text-green-800">Request has been sent.</p>
        ) : (
          <button type="button" onClick={sendRequest} disabled={status === "sending"}
            className="w-full cursor-pointer rounded-md bg-brand px-3 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70">
            {status === "sending" ? "Sending…" : `Request this ${label}`}
          </button>
        )}
      </div>
      {status === "failed" && <p role="alert" className="max-w-48 text-xs text-red-700">Couldn’t send your request. Please try again.</p>}
    </div>
  );
}
