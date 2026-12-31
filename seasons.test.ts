import { DatabaseSync } from "node:sqlite";
import { it, expect } from "vitest";
import { seasons } from "./seasons";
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
