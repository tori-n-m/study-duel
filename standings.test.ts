import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { deckStandings } from "./standings";

it("keeps ties across the cutoff and only returns the requesting player below it", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(
      "CREATE TABLE standings(deck, player, wins, draws, played, correct)",
    );
    const add = db.prepare("INSERT INTO standings VALUES('bio',?, ?,0,10,?)");
    for (let i = 0; i < 9; i++) add.run("leader" + i, 8, 49);
    add.run("a", 5, 42);
    add.run("b", 5, 42);
    add.run("c", 5, 41);
    add.run("d", 2, 60);
    const board = db.prepare(deckStandings());
    expect(board.all("bio", "a")).toHaveLength(10);
    const tied = board.all("bio", "b");
    expect(tied).toHaveLength(11);
    expect(tied.slice(9).map((row) => row.place)).toEqual([10, 10]);
    expect(board.all("bio", "d").at(-1)).toMatchObject({
      place: 13,
      player: "d",
    });
    expect(board.all("other", "d")).toHaveLength(0);
    db.exec(
      "CREATE TABLE friendships(sender, recipient, accepted); INSERT INTO friendships VALUES ('a','d',1),('d','b',1),('c','d',0),('d','leader0',0)",
    );
    const friends = db
      .prepare(deckStandings(true))
      .all("bio", "d", "d", "d", "d");
    expect(friends.map((r) => [r.player, r.place])).toEqual([
      ["a", 1],
      ["b", 1],
      ["d", 3],
    ]);
  } finally {
    db.close();
  }
});
