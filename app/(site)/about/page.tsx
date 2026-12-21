import type { Metadata } from "next";
import { CONTACT_EMAIL, SITE_NAME } from "@/_lib/site";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-10 px-6 py-16 leading-relaxed">
      <section>
        <h1 className="mf-heading text-2xl sm:text-3xl">About <b>{SITE_NAME}</b></h1>
        <p className="mt-3 text-white/70">
          MovieFlix streams a library of titles that the owner has licensed for distribution.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold">Credits</h2>
        <p className="mt-3 text-white/70">
          Film information and images come from TMDB (The Movie Database).
        </p>
        {/* TODO(before launch): add the approved TMDB logo here, less prominent than ours. */}
        <p className="mt-2 text-sm text-white/50">
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold">Rights and takedown requests</h2>
        <p className="mt-3 text-white/70">
          If you hold rights to a title on this site and believe it is here without permission,
          email <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> with
          the title, your proof of ownership and how to reach you.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold">Terms and privacy</h2>
        {/* TODO(before launch): replace with the owner's final terms and privacy policy. */}
        <p className="mt-3 text-white/70">
          MovieFlix uses Google Analytics and shows ads from third-party networks, which may collect data
          about your visit and set cookies. Trailers load from YouTube only after you click them.
        </p>
      </section>
    </main>
  );
}
