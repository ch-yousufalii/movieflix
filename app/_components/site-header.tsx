"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { SITE_NAME } from "@/_lib/site";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/movies", label: "Movies" },
  { href: "/tv", label: "TV Shows" },
  { href: "/anime", label: "Anime" },
  { href: "/new", label: "New & Popular" },
];

/** Floating frosted-glass bar: red wordmark, the active link in a white pill, and search. */
export function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const current = NAV.find((n) => isActive(n.href))?.href ?? null;
  // The white pill slides to whatever is hovered or focused, then back to the current page.
  const [over, setOver] = useState<string | null>(null);
  const target = over ?? current;
  const list = useRef<HTMLUListElement>(null);
  const [pill, setPill] = useState<{ x: number; width: number } | null>(null);
  const place = useCallback(() => {
    const link = target ? list.current?.querySelector<HTMLAnchorElement>(`a[href="${target}"]`) : null;
    setPill(link?.offsetWidth ? { x: link.offsetLeft, width: link.offsetWidth } : null);
  }, [target]);
  useEffect(() => {
    place();
    window.addEventListener("resize", place);
    void document.fonts?.ready.then(place);
    return () => window.removeEventListener("resize", place);
  }, [place]);
  return (
    <header className="sticky top-2 z-40 mx-2 mt-2 rounded-2xl border border-white/15 bg-neutral-900/70 text-white shadow-2xl backdrop-blur-xl sm:mx-6">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-[1600px] items-center gap-6 px-5 sm:px-10">
        <Link href="/" className="shrink-0 font-[family-name:var(--font-display)] text-2xl font-black tracking-[0.12em] text-brand uppercase">{SITE_NAME}</Link>
        <ul ref={list} onMouseLeave={() => setOver(null)} className="relative mx-auto hidden rounded-xl bg-white/5 p-1 text-sm font-semibold whitespace-nowrap lg:flex lg:gap-1">
          {pill && <li aria-hidden className="absolute top-1 bottom-1 left-0 rounded-lg bg-white transition-all duration-300 ease-out motion-reduce:transition-none" style={{ width: pill.width, transform: `translateX(${pill.x}px)` }} />}
          {NAV.map((n) => (
            <li key={n.href}>
              <Link href={n.href} aria-current={isActive(n.href) ? "page" : undefined}
                onMouseEnter={() => setOver(n.href)} onFocus={() => setOver(n.href)} onBlur={() => setOver(null)}
                className={`relative block rounded-lg px-4 py-2 transition-colors duration-300 ${target === n.href ? "text-neutral-900" : "text-white/75"}`}>{n.label}</Link>
            </li>
          ))}
        </ul>
        <form action="/search" role="search" className="ml-auto hidden md:block lg:ml-0">
          <label className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 focus-within:border-brand">
            <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 text-white/70" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input name="q" type="search" placeholder="Search movies, shows, people" aria-label="Search" className="w-52 bg-transparent text-sm outline-none placeholder:text-white/50 xl:w-64" />
          </label>
        </form>
        <Link href="/search" aria-label="Search" className="ml-auto text-white md:hidden">
          <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        </Link>
        <button aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="text-white lg:hidden">
          <svg aria-hidden viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2"><path d={open ? "M6 6l12 12M18 6 6 18" : "M4 7h16M4 12h16M4 17h16"} /></svg>
        </button>
      </nav>
      {open && (
        <ul className="border-t border-white/10 px-5 py-2 text-sm font-semibold lg:hidden">
          {NAV.map((n) => (
            <li key={n.href}><Link href={n.href} onClick={() => setOpen(false)} className={`block py-2.5 ${(n.href === "/" ? path === "/" : path.startsWith(n.href)) ? "text-brand" : "text-white/80"}`}>{n.label}</Link></li>
          ))}
        </ul>
      )}
    </header>
  );
}
