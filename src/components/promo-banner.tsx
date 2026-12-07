/**
 * House ad for our own games site, Rendering Arcade. Not a third-party ad, so it shows whether or
 * not NEXT_PUBLIC_ADS_ENABLED is on. Links carry UTM tags so the arcade's analytics can see the traffic.
 */
const ARCADE_URL = "https://renderingarcade.games/";

const CREATIVES = {
  1: { alt: "Play browser games online for free at Rendering Arcade. Play anytime, anywhere." },
  2: { alt: "Rendering Arcade: free browser games. No downloads, no installation, just play." },
} as const;

export function PromoBanner({ variant, placement, sizes, className = "" }: { variant: 1 | 2; placement: string; sizes: string; className?: string }) {
  const href = `${ARCADE_URL}?utm_source=movieflix&utm_medium=banner&utm_campaign=crosspromo&utm_content=${encodeURIComponent(placement)}`;
  return (
    <a href={href} target="_blank" rel="noopener" className={`group block overflow-hidden rounded-lg outline-none ring-red-500 focus-visible:ring-2 ${className}`}>
      {/* Static files in /public, already sized and compressed; Next image optimisation is off site-wide. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/promo/arcade-${variant}-1200.webp`}
        srcSet={`/promo/arcade-${variant}-640.webp 640w, /promo/arcade-${variant}-1200.webp 1200w`}
        sizes={sizes}
        width={1200}
        height={675}
        alt={CREATIVES[variant].alt}
        loading="lazy"
        decoding="async"
        className="h-auto w-full transition duration-300 group-hover:scale-[1.02]"
      />
    </a>
  );
}
