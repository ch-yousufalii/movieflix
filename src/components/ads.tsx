"use client";

import Script from "next/script";
import { useSyncExternalStore } from "react";
import { ADS_ENABLED } from "@/lib/site";

/** Adsterra banner units: key → size. Each renders in its own frame (they all share a global `atOptions`). */
const BANNERS = {
  "728x90": "b51326030935f3badee5ff4632dee688",
  "468x60": "bcbd6fcf2c7f237cf0f2ba6a84b21bbd",
  "320x50": "a74b2b94c42cfdd310a701a589c361ae",
  "300x250": "dfd904ee9175a230c2eef5c29fb5e268",
  "160x600": "20a98bae794885cfa7ddd2053917366e",
  "160x300": "48518715a1547fa099fd14928e32a1a1",
} as const;
export type BannerSize = keyof typeof BANNERS;

const AD_HOST = "https://bancadeltempoidea.org";
export const DIRECT_LINK = "https://directyp.org/4/b4eefb67616bec6bc9adcfe7b747c799";
const NATIVE_KEY = "f61865e67caf11f95efecdc6ffc74c6f";

function useViewportWidth() {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener("resize", onChange);
      return () => window.removeEventListener("resize", onChange);
    },
    () => window.innerWidth,
    () => null, // server: unknown, render nothing until the client knows the width
  );
}

function srcDoc(size: BannerSize) {
  const [w, h] = size.split("x").map(Number);
  const key = BANNERS[size];
  return `<!doctype html><html><head><style>html,body{margin:0;padding:0;overflow:hidden;background:transparent}</style></head><body>
<script>atOptions={key:'${key}',format:'iframe',height:${h},width:${w},params:{}};</script>
<script data-cfasync="false" src="${AD_HOST}/22/${key}"></script></body></html>`;
}

/** One fixed-size banner. `minWidth` hides it on screens narrower than that (no wasted impressions). */
export function Banner({ size, minWidth = 0, className = "" }: { size: BannerSize; minWidth?: number; className?: string }) {
  const vw = useViewportWidth();
  if (!ADS_ENABLED || vw === null || vw < minWidth) return null;
  const [w, h] = size.split("x").map(Number);
  return (
    <div className={`flex justify-center ${className}`}>
      <iframe title="Advertisement" srcDoc={srcDoc(size)} width={w} height={h} scrolling="no" className="block border-0" loading="lazy" />
    </div>
  );
}

/** Horizontal banner that picks the widest size that fits: 728×90, 468×60 or 320×50. */
export function Leaderboard({ className = "" }: { className?: string }) {
  const vw = useViewportWidth();
  if (!ADS_ENABLED || vw === null) return null;
  const size: BannerSize = vw >= 800 ? "728x90" : vw >= 520 ? "468x60" : "320x50";
  return <Banner key={size} size={size} className={className} />;
}

/** Adsterra native banner. Its container id is fixed, so use at most one per page. */
export function NativeBanner({ className = "" }: { className?: string }) {
  if (!ADS_ENABLED) return null;
  return (
    <div className={className}>
      <Script async data-cfasync="false" src={`${AD_HOST}/21/${NATIVE_KEY}`} strategy="afterInteractive" />
      <div id={`container-${NATIVE_KEY}`} />
    </div>
  );
}

/** Site-wide units: Monetag tag, Adsterra popunder and social bar. Rendered once in the site layout. */
export function GlobalAds() {
  if (!ADS_ENABLED) return null;
  return (
    <>
      <Script src="https://quge5.com/88/tag.min.js" data-zone="317839" data-cfasync="false" strategy="afterInteractive" />
      <Script src="https://aarems.org/1/88f4ba046f7872373de79b769d84871e" data-cfasync="false" strategy="afterInteractive" />
      <Script src={`${AD_HOST}/14/5d802a99dacca7d47c0847f56cc5379c`} data-cfasync="false" strategy="afterInteractive" />
    </>
  );
}

/**
 * A grid cell holding a 160×300 ad, the same footprint as a poster card in the 2-column sidebar.
 * Renders no <li> at all where it doesn't fit, so the grid never gets an empty cell.
 */
export function GridAd({ minWidth = 1024 }: { minWidth?: number }) {
  const vw = useViewportWidth();
  if (!ADS_ENABLED || vw === null || vw < minWidth) return null;
  return (
    <li aria-label="Advertisement" className="flex justify-center">
      <Banner size="160x300" />
    </li>
  );
}
