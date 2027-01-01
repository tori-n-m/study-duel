import { DatabaseSync } from "node:sqlite";
import { it, expect } from "vitest";
import { seasons, friendSeason, seasonProgress, nextSeason } from "./seasons";
it("uses the server season for local reminders across New Year and leap February", () => {
  expect(nextSeason(Date.UTC(2026, 11, 1)).getTime()).toBe(
    Date.UTC(2027, 0, 1),
  );
  expect(nextSeason(Date.UTC(2028, 1, 1)).getTime()).toBe(Date.UTC(2028, 2, 1));
});
it("compares monthly best scores only after qualification", () => {
  const rows = [
    { name: "a", best: 1200 },
    { name: "b", best: 1170 },
  ];
  expect(seasonProgress(2, rows, "b")).toContain("1 more competitive game");
  expect(seasonProgress(3, rows, "b")).toContain("30 Elo behind");
  expect(seasonProgress(3, rows, "a")).toContain("in first place");
  expect(seasonProgress(3, rows.slice(0, 1), "a")).toBe(
    "You qualified this month.",
  );
  rows[1].best = 1200;
  expect(seasonProgress(3, rows, "b")).toContain("tied for first");
});
it("counts the full season across New Year, isolating players and excluding future results", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE ratings(player,before,after,finished)");
  const add = db.prepare("INSERT INTO ratings VALUES(?,?,?,?)");
  const jan = Date.UTC(2027, 0, 1);
  add.run("a", 1120, 1100, jan - 1);
  add.run("b", 1800, 1810, jan);
  add.run("a", 900, 1100, Date.UTC(2026, 10, 30));
  for (let i = 0; i < 26; i++) add.run("a", 1100 + i, 1101 + i, jan + i);
  expect(seasons(db, "a", jan + 24)).toEqual([
    { start: jan, games: 25, change: 25, peak: 1125 },
    { start: Date.UTC(2026, 11, 1), games: 1, change: -20, peak: 1120 },
  ]);
  expect(seasons(db, "c", jan)[0]).toMatchObject({
    games: 0,
    change: 0,
    peak: null,
  });
  db.close();
});

it("ranks accepted friends only, preserving ties and a viewer below the top five", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(
    "CREATE TABLE ratings(player,after,finished);CREATE TABLE friendships(sender,recipient,accepted)",
  );
  const now = Date.UTC(2027, 0, 2);
  const add = db.prepare("INSERT INTO ratings VALUES(?,?,?)");
  for (const [i, name] of [
    "a",
    "b",
    "c",
    "d",
    "e",
    "f",
    "pending",
    "stranger",
    "new",
  ].entries()) {
    if (name !== "stranger")
      db.prepare("INSERT INTO friendships VALUES(?,?,?)").run(
        ...(i % 2 ? [name, "me"] : ["me", name]),
        Number(name !== "pending"),
      );
    for (let j = 0; j < 3; j++)
      add.run(
        name,
        1200 + Math.floor(i / 2),
        name === "new" && j === 0 ? now - 86400001 : now,
      );
  }
  for (let j = 0; j < 3; j++) add.run("me", 1100, now);
  add.run("me", 2000, now + 1);
  expect(friendSeason(db, "me", now).map((r) => [r.name, r.place])).toEqual([
    ["e", 1],
    ["f", 1],
    ["c", 3],
    ["d", 3],
    ["a", 5],
    ["me", 7],
  ]);
  db.exec("DELETE FROM friendships");
  expect(friendSeason(db, "me", now)).toEqual([
    { name: "me", best: 1100, place: 1 },
  ]);
  db.close();
});

it("counts down the games left until the player qualifies this month", () => {
  expect(seasonProgress(0)).toBe("Play 3 competitive games to qualify.");
  expect(seasonProgress(1)).toBe("Play 2 more competitive games to qualify.");
  expect(seasonProgress(2)).toBe("Play 1 more competitive game to qualify.");
  expect(seasonProgress(3)).toBe("You qualified this month.");
  expect(seasonProgress(10)).toBe(seasonProgress(3));
});
