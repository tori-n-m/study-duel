import { dailyChallenge } from "./dailyChallenge";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
it("locks picks across tabs, keeps answers private and ranks completed friends only", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(
    "CREATE TABLE friendships(sender,recipient,accepted);INSERT INTO friendships VALUES('a','b',1),('a','c',0)",
  );
  const pools = Array.from({ length: 7 }, (_, i) => [
    {
      prompt: "Q" + i,
      answer: 0,
      choices: ["yes", "no", "x", "y"],
      why: "why",
    },
  ]);
  const game = dailyChallenge(db, pools);
  const view = { action: "view" };
  const first = game("a", view, 1);
  expect(first).toEqual(game("b", view, 1));
  const answer = { day: 0, action: "answer", index: 1, choice: 0 };
  expect(game("a", answer, 1)).toHaveProperty("error");
  for (const player of ["b", "c", "a"]) {
    for (let index = 0; index < 7; index++) {
      const q = game(player, view, 1);
      expect(q.index).toBe(index);
      expect(q).not.toHaveProperty("answer");
      expect(q).not.toHaveProperty("score");
      const choice = q.choices!.indexOf("yes");
      const next = game(player, { ...answer, index, choice }, 1);
      expect(
        game(player, { ...answer, index, choice: (choice + 1) % 4 }, 1),
      ).toEqual(next);
    }
  }
  expect(game("a", view, 1)).toMatchObject({
    score: 7,
    standings: [
      { name: "a", place: 1 },
      { name: "b", place: 1 },
    ],
  });
  expect(game("a", answer, 86400000)).toHaveProperty("error");
  expect(game("a", view, 86400000)).toMatchObject({ day: 1, index: 0 });
  db.close();
});
