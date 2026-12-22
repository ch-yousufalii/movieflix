// Our own games site. Plain links (no nofollow) so it gets the backlinks.
const SITE = "https://renderingarcade.games";
const MEDIA = "https://pub-d61b25fecbf14204ab5585517b48e41d.r2.dev/games";
const GAMES = [
  ["low-sun", "Low Sun", "thumb-9e7d791a-320"],
  ["drift-drops", "Drift Drops", "thumb-320"],
  ["blob-merge", "Blob Merge", "thumb-320"],
  ["noodle", "Noodle", "thumb-320"],
  ["memory-munch", "Memory Munch", "thumb-320"],
  ["sudoku-sprout", "Sudoku Sprout", "thumb-320"],
  ["pipe-pop", "Pipe Pop", "thumb-320"],
] as const;

export function Games({ className = "" }: { className?: string }) {
  return (
    <section aria-label="Play free games online" className={`space-y-3 ${className}`}>
      <div className="flex items-baseline gap-4">
        <h2 className="mf-heading text-lg sm:text-xl">Play free games <b>online</b></h2>
        <a href={SITE} target="_blank" rel="noopener" className="text-xs font-bold tracking-wider text-brand uppercase hover:text-white">All games ›</a>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {GAMES.map(([slug, name, image]) => (
          <li key={slug}>
            <a href={`${SITE}/games/${slug}`} target="_blank" rel="noopener" className="block text-center text-sm font-semibold hover:text-brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`${MEDIA}/${slug}/media/${image}.webp`} alt={`Play ${name} online`} width={320} height={180} loading="lazy" decoding="async" className="mb-1 h-auto w-full rounded-lg bg-white/5" />
              {name}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
