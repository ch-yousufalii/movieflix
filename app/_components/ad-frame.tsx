"use client";

import { useEffect, useRef, useState } from "react";

const SIZES = {
  banner: ["728x90", "468x60", "320x50"], native: ["728x90", "468x60", "320x50"],
  rectangle: ["300x250"], rail: ["160x300"], tall: ["160x600"],
} as const;

export type Format = keyof typeof SIZES;

export function AdFrame({ format }: { format: Format }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<string>();

  useEffect(() => {
    // A slot hidden by CSS has no width, so nothing is requested for it.
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      setSize(SIZES[format].find((s) => Number(s.split("x")[0]) <= width));
    });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, [format]);

  const [width, height] = size ? size.split("x").map(Number) : [0, 0];
  return (
    <div ref={box} style={{ width: "100%", display: "flex", justifyContent: "center" }}>
      {size && <iframe key={size} title="Advertisement" src={`/ad-frame.html?size=${size}`} width={width} height={height}
        loading="lazy" scrolling="no" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" style={{ border: 0, colorScheme: "light" }} />}
    </div>
  );
}
