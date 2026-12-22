import styles from "./watch-layout.module.css";
import ad from "./ad-slot.module.css";
import { ADS_ENABLED } from "@/_lib/site";
import { AdFrame } from "./ad-frame";

function SidePreview({side}: {side: "left" | "right"}) {
  if (ADS_ENABLED) return (
    <div className={`${ad.slot} ${ad.live} ${styles.side}`} data-ad-slot={`watch-${side}`}>
      <AdFrame format="rail" />
    </div>
  );
  return (
    <div className={`${ad.slot} ${styles.side}`} aria-hidden="true" data-ad-slot={`watch-${side}`}>
      <div className={ad.rail}><span>Ad preview</span></div>
    </div>
  );
}

export function WatchLayout({preview,player,aside,children}: {
  preview: boolean;
  player: React.ReactNode;
  aside?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const sides = preview || ADS_ENABLED;
  return (
    <div className={styles.layout} data-preview={sides} data-aside={!!aside}>
      {sides && <SidePreview side="left" />}
      <div className={styles.stage}><div className={styles.main}>{player}</div>{aside && <div className={styles.aside}>{aside}</div>}</div>
      {sides && <SidePreview side="right" />}
      {children && <div className={styles.below}>{children}</div>}
    </div>
  );
}
