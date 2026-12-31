import type { DatabaseSync } from "node:sqlite";
import { shuffle, shuffleChoices, type Card } from "./game";
import { z } from "zod";

const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("view") }),
  z.object({
    action: z.literal("answer"),
    day: z.number().int(),
    index: z.number().int().min(0).max(6),
    choice: z.number().int().min(0).max(3),
  }),
]);

// Separate from the answer-inclusive guest warm-up. Freeze one shared set per
// UTC day, even if the server restarts or the built-in banks are updated.
export function dailyChallenge(
  db: DatabaseSync,
  pools: { subject: string; cards: Card[] }[],
) {
  db.exec(`CREATE TABLE IF NOT EXISTS challenge_days(day INTEGER PRIMARY KEY, cards TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS challenge_entries(day INTEGER,player TEXT,picks TEXT NOT NULL,score INTEGER NOT NULL,PRIMARY KEY(day,player));`);
  return (name: string, body: unknown, now: number) => {
    const parsed = input.safeParse(body);
    if (!parsed.success)
      return { error: "Check your daily challenge request." };
    const b = parsed.data;
    const day = Math.floor(now / 86400000);
    if (b.action === "answer" && b.day !== day)
      return { error: "A new challenge has started. Reopen the challenge." };
    const read = db.prepare("SELECT cards FROM challenge_days WHERE day=?");
    let row = read.get(day);
    if (!row) {
      const selected = shuffle(pools.filter((p) => p.cards.length))
        .slice(0, 7)
        .map(({ subject, cards }) => ({
          ...shuffleChoices(shuffle(cards)[0]),
          subject,
        }));
      if (selected.length !== 7)
        return { error: "Daily challenge unavailable." };
      db.prepare("INSERT OR IGNORE INTO challenge_days VALUES(?,?)").run(
        day,
        JSON.stringify(selected),
      );
      row = read.get(day);
    }
    // Older frozen rounds remain playable without subject labels.
    const cards: (Card & { subject?: string })[] = JSON.parse(
      String(row!.cards),
    );
    const state = () =>
      db
        .prepare(
          "SELECT picks,score FROM challenge_entries WHERE day=? AND player=?",
        )
        .get(day, name);
    let entry = state();
    let picks: number[] = JSON.parse(String(entry?.picks ?? "[]"));
    if (b.action === "answer") {
      if (b.index > picks.length)
        return { error: "Reopen the challenge to sync your progress." };
      if (b.index === picks.length) {
        const score =
          Number(entry?.score ?? 0) +
          Number(cards[b.index].answer === b.choice);
        // Concurrent tabs may replay a stale pick. Only append at the stored index.
        db.prepare(
          `INSERT INTO challenge_entries VALUES(?,?,?,?)
 ON CONFLICT(day,player) DO UPDATE SET picks=excluded.picks,score=excluded.score
 WHERE json_array_length(challenge_entries.picks)=?`,
        ).run(day, name, JSON.stringify([...picks, b.choice]), score, b.index);
        entry = state();
        picks = JSON.parse(String(entry!.picks));
      }
    }
    const index = picks.length;
    if (index < 7) {
      const { prompt, choices, subject } = cards[index];
      return { day, index, prompt, choices, subject };
    }
    // Walk the existing (day, player) key only until the first incomplete day.
    const streak = db
      .prepare(
        `WITH RECURSIVE run(day) AS (
        SELECT ? UNION ALL
        SELECT e.day FROM run JOIN challenge_entries e ON e.day=run.day-1
        WHERE e.player=? AND json_array_length(e.picks)=7
      ) SELECT count(*) AS days FROM run`,
      )
      .get(day, name);
    const standings = db
      .prepare(
        `WITH peers(name) AS (
 SELECT ? UNION SELECT sender FROM friendships WHERE recipient=? AND accepted=1
 UNION SELECT recipient FROM friendships WHERE sender=? AND accepted=1
 ), ranked AS (SELECT name,score,rank() OVER (ORDER BY score DESC) place,
 row_number() OVER (ORDER BY score DESC,name) position FROM peers JOIN challenge_entries ON player=name
 WHERE day=? AND json_array_length(picks)=7)
 SELECT name,score,place FROM ranked WHERE position<=5 OR name=? ORDER BY position`,
      )
      .all(name, name, name, day, name);
    return {
      day,
      index,
      score: Number(entry!.score),
      standings,
      streak: Number(streak!.days),
      items: cards.map((c, i) => ({
        number: i + 1,
        subject: c.subject,
        prompt: c.prompt,
        choices: c.choices,
        answer: c.choices[c.answer],
        selected: c.choices[picks[i]],
        correct: c.answer === picks[i],
        why: c.why,
      })),
    };
  };
}
