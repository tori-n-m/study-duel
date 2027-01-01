import type { DatabaseSync } from "node:sqlite";
export const qualifyingGames = 3;
export function nextSeason(start: number) {
  const date = new Date(start);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
}
export function seasonProgress(
  games: number,
  standings: { name: string; best: number }[] = [],
  player?: string,
) {
  const remaining = qualifyingGames - games;
  if (remaining <= 0) {
    const mine = standings.find((row) => row.name === player);
    if (!mine || standings.length < 2) return "You qualified this month.";
    const gap = standings[0].best - mine.best;
    if (gap > 0)
      return "Your best score is " + gap + " Elo behind first place.";
    return standings[1].best === mine.best
      ? "You’re tied for first this month."
      : "You’re in first place this month.";
  }
  return (
    "Play " +
    remaining +
    (games ? " more" : "") +
    " competitive " +
    (remaining === 1 ? "game" : "games") +
    " to qualify."
  );
}
export function seasons(db: DatabaseSync, player: string, now: number) {
  const date = new Date(now);
  const boundary = (offset: number) =>
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1);
  const report =
    db.prepare(`SELECT count(*) games,coalesce(sum(after-before),0) change,
 max(max(before,after)) peak FROM ratings WHERE player=? AND finished>=? AND finished<?`);
  return [0, -1].map((offset) => {
    const start = boundary(offset);
    const result = report.get(
      player,
      start,
      Math.min(now + 1, boundary(offset + 1)),
    )!;
    return {
      start,
      games: Number(result.games),
      change: Number(result.change),
      peak: result.peak === null ? null : Number(result.peak),
    };
  });
}

// Compare only accepted friends. Rank before truncating so ties and the
// viewer's place remain accurate outside the first five rows.
export function friendSeason(db: DatabaseSync, player: string, now: number) {
  const date = new Date(now);
  const start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
  return db
    .prepare(
      `WITH peers(name) AS (
 SELECT ? UNION SELECT sender FROM friendships WHERE recipient=? AND accepted=1
 UNION SELECT recipient FROM friendships WHERE sender=? AND accepted=1
 ), scores AS (
 SELECT name,max(r.after) best FROM peers JOIN ratings r ON r.player=peers.name
 WHERE r.finished>=? AND r.finished<=? GROUP BY name HAVING count(*)>=?
 ), standings AS (
 SELECT name,best,rank() OVER (ORDER BY best DESC) place,
 row_number() OVER (ORDER BY best DESC,name) position FROM scores
 ) SELECT name,best,place FROM standings WHERE position<=5 OR name=? ORDER BY position`,
    )
    .all(player, player, player, start, now, qualifyingGames, player);
}
