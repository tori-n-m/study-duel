import type { DatabaseSync } from "node:sqlite";
import { elo } from "./elo";

// Called inside the same settlement transaction as overall Elo. Snapshot the
// entire field first so the result never depends on player order.
export function updateSubject(
  db: DatabaseSync,
  deck: string,
  field: { name: string; score: number }[],
) {
  if (field.length < 2) return;
  const read = db.prepare(
    "SELECT rating,games FROM subject_ratings WHERE player=? AND deck=?",
  );
  const write =
    db.prepare(`INSERT INTO subject_ratings(player,deck,rating,games) VALUES(?,?,?,1)
 ON CONFLICT(player,deck) DO UPDATE SET rating=excluded.rating,games=subject_ratings.games+1`);
  const players = field.map((p) => {
    const row = read.get(p.name, deck);
    return {
      ...p,
      rating: Number(row?.rating ?? 1000),
      games: Number(row?.games ?? 0),
    };
  });
  for (const p of players) {
    let sum = 0;
    for (const q of players) {
      if (p === q) continue;
      sum += elo(
        p.rating,
        q.rating,
        p.games,
        (Math.sign(p.score - q.score) + 1) / 2,
      );
    }
    write.run(p.name, deck, p.rating + Math.round(sum / (players.length - 1)));
  }
}
