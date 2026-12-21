import styles from "./watch-layout.module.css";
import ad from "./ad-slot.module.css";

function SidePreview({side}: {side: "left" | "right"}) {
  return (
    <div className={`${ad.slot} ${styles.side}`} aria-hidden="true" data-ad-slot={`watch-${side}`}>
      <div className={ad.rail}><span>Ad preview</span></div>
    </div>
  );
}

export function WatchLayout({preview,player,children}: {
  preview: boolean;
  player: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className={styles.layout} data-preview={preview}>
      {preview && <SidePreview side="left" />}
      <div className={styles.stage}>{player}</div>
      {preview && <SidePreview side="right" />}
      {children && <div className={styles.below}>{children}</div>}
    </div>
  );
}
