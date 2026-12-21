import styles from "./ad-slot.module.css";

type Format = "banner" | "native" | "rectangle" | "rail" | "tall";

// Preview only. Never attach a script, link or click handler to this component.
export const previewAds = process.env.AD_PREVIEW !== "off" &&
  (process.env.NODE_ENV === "development" || process.env.VERCEL_ENV === "preview" || process.env.AD_PREVIEW === "on");

export function AdSlot({ id, format = "banner", className = "" }: {
  id: string;
  format?: Format;
  className?: string;
}) {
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
