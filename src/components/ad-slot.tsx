import { Leaderboard } from "@/components/ads";

/**
 * Horizontal ad position. Renders nothing unless NEXT_PUBLIC_ADS_ENABLED is "true". Running ads
 * also needs a TMDB commercial licence and a host that allows commercial use (see PRD).
 */
export function AdSlot({ id }: { id: string }) {
  return <div data-ad-slot={id}><Leaderboard className="my-6" /></div>;
}
