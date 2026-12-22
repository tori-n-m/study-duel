import { it, expect } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { initializeAnalytics, report, recordVisit } from "./analytics";
function setup() {
  const db = new DatabaseSync(":memory:");
  db.exec(
    "CREATE TABLE users(name TEXT); CREATE TABLE decks(owner TEXT);CREATE TABLE matches(id TEXT,guest TEXT,state TEXT)",
  );
  initializeAnalytics(db);
  return db;
}
it("excludes immature cohorts and counts a returning account once", () => {
  const db = setup();
  expect(report(db)).toMatchObject({
    daySevenPercent: null,
    acceptancePercent: null,
  });
  db.exec(
    "INSERT INTO users VALUES('a'),('b'),('c');UPDATE registrations SET day=CASE WHEN player='c' THEN '2026-12-02' ELSE '2026-12-01' END; INSERT INTO activity VALUES('a','2026-12-08'),('b','2026-12-07')",
  );
  recordVisit(db, "c");
  recordVisit(db, "c");
  expect(
    db.prepare("SELECT count(*) AS n FROM activity WHERE player='c'").get()?.n,
  ).toBe(1);
  expect(report(db, "2026-12-09")).toMatchObject({
    accounts: 3,
    eligiblePlayers: 2,
    returnedDaySeven: 1,
    daySevenPercent: 50,
  });
  db.close();
});
it("counts challenges once and separates solo results", () => {
  const db = setup();
  for (const [id, ranked, other] of [
    ["solo", false, null],
    ["open", true, null],
    ["partial", true, 3],
    ["done", true, 7],
  ] as const) {
    db.prepare("INSERT INTO matches VALUES(?,?,?)").run(
      id,
      other ? "b" : null,
      JSON.stringify({
        ranked,
        rounds: { a: { index: 7 }, b: other ? { index: other } : undefined },
      }),
    );
  }
  expect(report(db)).toMatchObject({
    challenges: 3,
    accepted: 2,
    duelsCompleted: 1,
    soloCompleted: 1,
    acceptancePercent: 66.7,
  });
  db.close();
});
