import Link from "next/link";
import { SiteHeader } from "@/_components/site-header";
import { GoogleTags } from "@/_components/google-tags";
import { CONTACT_EMAIL, SITE_NAME } from "@/_lib/site";

const BROWSE = [
  ["/movies", "Movies"],
  ["/tv", "TV Shows"],
  ["/anime", "Anime"],
  ["/new", "New & Popular"],
  ["/search", "Search"],
] as const;

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <GoogleTags />
      <SiteHeader />
      <div id="main" className="flex-1">{children}</div>
      <footer className="bg-white text-neutral-700">
        <div className="mx-auto grid max-w-[1600px] gap-10 px-5 py-12 text-sm sm:grid-cols-2 sm:px-10 lg:grid-cols-4">
          <div className="space-y-3">
            <Link href="/" className="font-[family-name:var(--font-display)] text-2xl font-black tracking-[0.12em] text-brand uppercase">{SITE_NAME}</Link>
            <p>Watch and stream free movies online: public-domain classics, open movies and titles we&apos;re licensed to show, plus trailers, cast and reviews for everything else.</p>
            <a href={`mailto:${CONTACT_EMAIL}`} className="block font-semibold text-neutral-900 hover:text-brand">{CONTACT_EMAIL}</a>
          </div>
          <div>
            <h2 className="mb-3 font-[family-name:var(--font-display)] text-xs font-extrabold tracking-[0.2em] text-neutral-900 uppercase">Browse</h2>
            <ul className="grid grid-cols-2 gap-y-1.5">
              {BROWSE.map(([href, label]) => <li key={href}><Link href={href} className="hover:text-brand">{label}</Link></li>)}
            </ul>
          </div>
          <div>
            <h2 className="mb-3 font-[family-name:var(--font-display)] text-xs font-extrabold tracking-[0.2em] text-neutral-900 uppercase">Quote</h2>
            <blockquote className="font-serif text-lg leading-snug text-neutral-600 italic">“Movies touch our hearts, awaken our vision, and change the way we see things.”</blockquote>
            <p className="mt-2 text-xs font-bold tracking-wider text-neutral-900 uppercase">Martin Scorsese</p>
          </div>
          <div>
            <h2 className="mb-3 font-[family-name:var(--font-display)] text-xs font-extrabold tracking-[0.2em] text-neutral-900 uppercase">Info</h2>
            <ul className="space-y-1.5">
              <li><Link href="/about" className="hover:text-brand">About, terms &amp; takedown</Link></li>
              <li><a href={`mailto:${CONTACT_EMAIL}?subject=Takedown%20request`} className="hover:text-brand">Rights &amp; takedown requests</a></li>
            </ul>
            <p className="mt-4 text-xs text-neutral-500">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
          </div>
        </div>
        <div className="bg-brand text-white">
          <p className="mx-auto max-w-[1600px] px-5 py-3 text-xs sm:px-10">© {SITE_NAME} · Watch &amp; stream free movies online</p>
        </div>
      </footer>
    </>
  );
}
