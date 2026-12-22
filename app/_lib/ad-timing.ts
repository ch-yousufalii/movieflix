export const adSeconds = 10;
export const skipAfter = 7;

export const startSeconds = 15;

export function countdown(elapsedMs: number, total = adSeconds) {
  const seconds = Math.floor(elapsedMs / 1000);
  return { remaining: Math.max(0, total - seconds), untilSkip: Math.max(0, skipAfter - seconds) };
}

// Evenly spaced breaks with jitter. Leave the opening and closing scenes clear.
export function adPoints(duration: number, random = Math.random) {
  if (!Number.isFinite(duration) || duration <= 120) return [];
  const count = Math.min(5, Math.floor(duration / (25 * 60)));
  return Array.from({length:count}, (_, i) => duration * (i + 0.85 + 0.3 * random()) / (count + 1));
}

export function playerEvent(message: unknown) {
  if (typeof message === "string") {
    try { message = JSON.parse(message); } catch { return null; }
  }
  if (!message || typeof message !== "object" || !("type" in message) ||
      message.type !== "PLAYER_EVENT" || !("data" in message)) return null;
  const data = message.data as Record<string,unknown> | null;
  const status = data?.player_status;
  if (status === "paused" || status === "completed") return {status} as const;
  if (status !== "playing") return null;
  const time = data?.player_progress, duration = data?.player_duration;
  if (typeof time !== "number" || typeof duration !== "number" ||
      !Number.isFinite(time) || !Number.isFinite(duration) || time < 0 || time > duration) return null;
  return {status, time, duration} as const;
}
