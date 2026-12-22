"use client";

import { useEffect, useRef, useState } from "react";
import { AD_ORIGIN } from "@/_lib/site";

const SIZES = {
  banner: ["728x90", "468x60", "320x50"], native: ["728x90", "468x60", "320x50"],
  rectangle: ["300x250"], rail: ["160x300"], tall: ["160x600"],
} as const;

export type Format = keyof typeof SIZES;

export function AdFrame({ format }: { format: Format }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<string>();
  const [origin, setOrigin] = useState("");
  // The side columns take turns at random between a network ad and our own games.
  const [house, setHouse] = useState(false);

  useEffect(() => {
    const ours = format === "rail" && Math.random() < 0.5;
    // A slot hidden by CSS has no width, so nothing is requested for it.
    const observer = new ResizeObserver(([entry]) => {
      // Only the live domain uses the ad address. Anywhere else the frame stays fully sandboxed.
      if (/(^|\.)movieflix\.xyz$/.test(location.hostname)) setOrigin(AD_ORIGIN);
      const width = entry.contentRect.width;
      setHouse(ours);
      setSize(SIZES[format].find((s) => Number(s.split("x")[0]) <= width));
    });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, [format]);

  const [width, height] = size ? size.split("x").map(Number) : [0, 0];
  return (
    <div ref={box} style={{ width: "100%", display: "flex", justifyContent: "center" }}>
      {size && <iframe key={size} title="Advertisement" src={`${origin}/ad-frame.html?size=${size}${house ? "&house=1" : ""}`} width={width} height={height}
        loading="lazy" scrolling="no" sandbox={`allow-scripts allow-popups allow-popups-to-escape-sandbox${origin ? " allow-same-origin" : ""}`} style={{ border: 0, colorScheme: "light" }} />}
    </div>
  );
}
