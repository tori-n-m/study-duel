// Use the server's remaining time, independent of the phone's wall clock.
export function livePollDelay(phase: string, remaining: number) {
  if (!Number.isFinite(remaining)) return 900;
  // Allow a small margin for the transition and bound early retries.
  const boundary = Math.max(100, remaining + 25);
  if (phase === "review") return Math.min(4525, boundary);
  return Math.min(900, boundary);
}

// Leave time for a newly matched guest to connect and confirm readiness.
export const minimumLobbyTime = 30_000;
