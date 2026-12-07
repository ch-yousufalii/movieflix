// The five facts behind a Watch button (spec §9). Pure, unit tested. A metadata-only record can never
// come out playable: every condition below must hold, and it is re-checked on every play request.

export type ItemFacts = { hasMetadata: boolean; hasMedia: boolean; licenceStatus: string; playbackEnabled: boolean; removedAt: Date | string | null };
export type ConnFacts = { enabled: boolean; status: string };

export type PlaybackState = {
  metadataAvailable: boolean;
  mediaAvailable: boolean;
  licenceVerified: boolean;
  playbackAuthorized: boolean;
  /** Why it isn't playable, in plain words, for the admin. Empty when playable. */
  reasons: string[];
};

export const VERIFIED_LICENCES = ["verified_public_domain", "verified_licensed"];

export function playbackState(item: ItemFacts, conn: ConnFacts, providerCanPlay: boolean, opts: { ignoreToggle?: boolean } = {}): PlaybackState {
  const reasons: string[] = [];
  const licenceVerified = VERIFIED_LICENCES.includes(item.licenceStatus);
  if (!providerCanPlay) reasons.push("This source has no playback for visitors (metadata and inventory only).");
  if (item.removedAt) reasons.push("The item was removed from the source.");
  if (!item.hasMedia) reasons.push("The source reports no playable media file.");
  if (!licenceVerified) reasons.push(item.licenceStatus === "rejected" ? "The licence was rejected." : "The licence hasn't been verified.");
  if (!conn.enabled) reasons.push("The connection is disabled.");
  else if (conn.status === "auth_expired") reasons.push("The connection's credentials have expired.");
  else if (conn.status === "pending" || conn.status === "disabled") reasons.push("The connection isn't set up.");
  if (!opts.ignoreToggle && !item.playbackEnabled) reasons.push("Playback hasn't been switched on for this item.");
  return {
    metadataAvailable: item.hasMetadata,
    mediaAvailable: item.hasMedia && !item.removedAt,
    licenceVerified,
    playbackAuthorized: reasons.length === 0,
    reasons,
  };
}
