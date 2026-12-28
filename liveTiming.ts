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

// A long lobby backoff could cost half a live question on a flaky connection.
export function liveRetryDelay(phase: string | undefined, failures: number) {
  const cap = phase === "question" || phase === "review" ? 2000 : 8000;
  return Math.min(cap, 750 * 2 ** Math.min(4, failures - 1));
}

export function searchStatus(
  queueUntil: number | null | undefined,
  deadline: number,
  now: number,
) {
  return {
    random: queueUntil != null,
    searchClosed: queueUntil != null && deadline - now <= minimumLobbyTime,
    searchPaused: queueUntil === 0,
    searchIdle: !!queueUntil && queueUntil <= now,
  };
}

export function searchPreview(
  status: Partial<ReturnType<typeof searchStatus>>,
) {
  if (status.searchClosed)
    return "Random battle · matchmaking ended. Lobby closing soon.";
  if (status.searchPaused)
    return "Random battle · matchmaking paused. The host can resume it.";
  if (status.searchIdle)
    return "Random battle · matchmaking resumes when the host reconnects.";
  return "Random battle · Other players may join through matchmaking.";
}
