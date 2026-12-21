import { ADS_ENABLED } from "@/_lib/site";
import { AdFrame, type Format } from "./ad-frame";
import styles from "./ad-slot.module.css";

// Placeholder boxes, shown only while real ads are off.
export const previewAds = !ADS_ENABLED && process.env.AD_PREVIEW !== "off" &&
  (process.env.NODE_ENV === "development" || process.env.VERCEL_ENV === "preview" || process.env.AD_PREVIEW === "on");

export function AdSlot({ id, format = "banner", className = "" }: {
  id: string;
  format?: Format;
  className?: string;
}) {
  if (ADS_ENABLED) return (
    <div data-ad-slot={id} className={`${styles.slot} ${styles.live} ${className}`}>
      <AdFrame format={format} />
    </div>
  );
  if (!previewAds) return null;
  return (
    <div data-ad-slot={id} className={`${styles.slot} ${className}`} aria-hidden="true">
      <div className={styles[format]}>
        <span>Ad preview</span>
        {format === "native" && <span>Native</span>}
      </div>
    </div>
  );
}
