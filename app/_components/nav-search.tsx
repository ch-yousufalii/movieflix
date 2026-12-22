"use client";

import { useRef, useState } from "react";

const ICON = <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>;

/** A round search button that stretches into the search box. A second press searches; Escape or leaving it empty folds it. */
export function NavSearch() {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <form action="/search" role="search"
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget) && !input.current?.value) setOpen(false); }}
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      className={`flex h-10 items-center rounded-full border transition-all duration-300 motion-reduce:transition-none ${open ? "border-brand bg-neutral-900" : "border-white/20 bg-white/10"}`}>
      <input ref={input} name="q" type="search" required aria-label="Search" placeholder="Search movies, shows, people" tabIndex={open ? 0 : -1}
        className={`h-full min-w-0 bg-transparent text-sm font-normal outline-none transition-all duration-300 placeholder:text-white/50 motion-reduce:transition-none ${open ? "w-40 pl-4 sm:w-64" : "w-0"}`} />
      <button type="submit" aria-label={open ? "Search now" : "Open search"} aria-expanded={open}
        onClick={(e) => {
          if (open && input.current?.value) return;
          e.preventDefault();
          setOpen(true);
          input.current?.focus();
        }}
        className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full ${open ? "bg-brand" : "hover:bg-white/20"}`}>{ICON}</button>
    </form>
  );
}
