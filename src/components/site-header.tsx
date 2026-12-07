"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { SITE_NAME } from "@/lib/site";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/movies", label: "Movies" },
  { href: "/tv", label: "TV Shows" },
  { href: "/anime", label: "Anime" },
  { href: "/classics", label: "Free Classics" },
  { href: "/new", label: "New & Popular" },
];

/** Clean white top bar: red wordmark, dark links with the active one in red, and search. */
export function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 bg-white text-neutral-900 shadow-[0_1px_0_rgb(0_0_0/0.06),0_8px_24px_-12px_rgb(0_0_0/0.35)]">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-[1600px] items-center gap-6 px-5 sm:px-10">
        <Link href="/" className="shrink-0 font-[family-name:var(--font-display)] text-2xl font-black tracking-[0.12em] text-brand uppercase">{SITE_NAME}</Link>
        <ul className="[scrollbar-width:none] [&::-webkit-scrollbar]:hidden mx-auto hidden gap-7 overflow-x-auto text-sm font-semibold whitespace-nowrap lg:flex">
          {NAV.map((n) => {
            const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
            return (
              <li key={n.href}>
                <Link href={n.href} aria-current={active ? "page" : undefined} className={`border-b-2 py-5 transition-colors ${active ? "border-brand text-brand" : "border-transparent text-neutral-700 hover:text-brand"}`}>{n.label}</Link>
              </li>
            );
          })}
        </ul>
        <form action="/search" role="search" className="ml-auto hidden md:block lg:ml-0">
          <label className="flex items-center gap-2 rounded-full border border-neutral-200 bg-neutral-50 px-4 py-2 focus-within:border-brand">
            <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 text-neutral-500" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input name="q" type="search" placeholder="Search movies, shows, people" aria-label="Search" className="w-52 bg-transparent text-sm outline-none placeholder:text-neutral-400 xl:w-64" />
          </label>
        </form>
        <Link href="/search" aria-label="Search" className="ml-auto text-neutral-800 md:hidden">
          <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        </Link>
        <button aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="text-neutral-800 lg:hidden">
          <svg aria-hidden viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2"><path d={open ? "M6 6l12 12M18 6 6 18" : "M4 7h16M4 12h16M4 17h16"} /></svg>
        </button>
      </nav>
      {open && (
        <ul className="border-t border-neutral-100 px-5 py-2 text-sm font-semibold lg:hidden">
          {NAV.map((n) => (
            <li key={n.href}><Link href={n.href} onClick={() => setOpen(false)} className={`block py-2.5 ${(n.href === "/" ? path === "/" : path.startsWith(n.href)) ? "text-brand" : "text-neutral-700"}`}>{n.label}</Link></li>
          ))}
        </ul>
      )}
    </header>
  );
}
