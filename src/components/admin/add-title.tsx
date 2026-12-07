"use client";

import { useRouter } from "next/navigation";
import { TmdbSearch } from "./tmdb-search";

export function AddTitle() {
  const router = useRouter();
  return (
    <TmdbSearch
      onPick={async (h) => {
        const res = await fetch("/api/admin/titles", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tmdbId: h.id }) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Could not add the title");
        router.push(`/b62125458/titles/${data.id}`);
      }}
    />
  );
}
