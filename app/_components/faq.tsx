import { CONTACT_EMAIL } from "@/_lib/site";

const FAQ = [
  ["Is MovieFlix free?", "Yes. You can browse and watch on MovieFlix without paying and without creating an account. Ads keep it free."],
  ["What is the MovieFlix website address?", "MovieFlix is at www.movieflix.xyz. Other sites may use the MovieFlix name, so bookmark movieflix.xyz to always land here in one click."],
  ["Do I need to sign up?", "No. Open any title, press Watch free, wait for the short ad break and press Play now."],
  ["What can I find on MovieFlix?", "Movies, TV series and anime, with trailers, cast, ratings and reviews. You can also browse by streaming service."],
  ["Where do the videos come from?", "Videos play from third-party servers. MovieFlix does not host the video files. Catalogue details come from TMDB."],
  ["What should I do if a video does not play?", "Choose another server from “Try different servers” above the player, or press Retry player. Some networks block video servers, so another connection or browser can also help."],
  ["Why did a new tab or pop-up open?", "Sponsors and third-party players can open them. Close the tab and come back. Never download or install anything they ask for."],
  ["Can I watch on my phone, tablet or Chromebook?", "Yes. MovieFlix works in the browser on phones, tablets, laptops and Chromebooks."],
  ["How can I contact MovieFlix or request a takedown?", `Email ${CONTACT_EMAIL}.`],
] as const;

export function Faq() {
  return (
    <section aria-label="Frequently asked questions" className="space-y-3">
      <h2 className="mf-heading text-lg sm:text-xl">Frequently asked <b>questions</b></h2>
      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        {FAQ.map(([q, a]) => (
          <details key={q} className="mf-glass rounded-2xl p-4">
            <summary className="cursor-pointer font-bold">{q}</summary>
            <p className="pt-3 text-sm leading-relaxed text-white/70">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
