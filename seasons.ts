import type { DatabaseSync } from "node:sqlite";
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
