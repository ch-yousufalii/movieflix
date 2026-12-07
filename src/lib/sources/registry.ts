import type { Provider, ProviderId } from "./core/types";
import { internetArchive } from "./providers/internet-archive";
import { jellyfin } from "./providers/jellyfin";
import { plex } from "./providers/plex";
import { radarr } from "./providers/radarr";
import { sonarr } from "./providers/sonarr";

// The only place that knows every provider. Sync, matching and playback go through here.
export const PROVIDERS = { internet_archive: internetArchive, jellyfin, plex, radarr, sonarr } as unknown as Record<ProviderId, Provider>;

export function provider(id: ProviderId): Provider {
  const p = PROVIDERS[id];
  if (!p) throw new Error(`Unknown provider ${id}`);
  return p;
}
