import { DatabaseSync } from "node:sqlite";
export function initializeAnalytics(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS registrations(player TEXT PRIMARY KEY,day TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS activity(player TEXT,day TEXT,PRIMARY KEY(player,day));
CREATE TRIGGER IF NOT EXISTS register_day AFTER INSERT ON users BEGIN
INSERT INTO registrations VALUES(NEW.name,date('now')); END;`);
}
export function recordVisit(db: DatabaseSync, player: string) {
  db.prepare("INSERT OR IGNORE INTO activity VALUES(?,date('now'))").run(
    player,
  );
}
export function report(
  db: DatabaseSync,
  asOf = new Date().toISOString().slice(0, 10),
) {
  return db
    .prepare(
      `WITH eligible AS (
 SELECT player,date(day,'+7 days') AS target FROM registrations WHERE date(day,'+7 days') < ?
), cohort AS (
 SELECT COUNT(*) AS eligiblePlayers, COUNT(a.day) AS returnedDaySeven FROM eligible e
 LEFT JOIN activity a ON e.player=a.player AND e.target=a.day
), rounds AS (
 SELECT m.id,json_extract(m.state,'$.ranked') AS ranked, m.guest IS NOT NULL AS joined,
 sum(json_extract(r.value,'$.index')=7) AS finished
 FROM matches m,json_each(m.state,'$.rounds') r GROUP BY m.id
)
SELECT (SELECT count(*) FROM users) AS accounts,
(SELECT count(*) FROM decks WHERE owner IS NOT NULL) AS customDecks,
(SELECT count(*) FROM rounds WHERE NOT ranked AND finished=1) AS soloCompleted,
(SELECT count(*) FROM rounds WHERE ranked) AS challenges,
(SELECT count(*) FROM rounds WHERE ranked AND joined) AS accepted,
(SELECT count(*) FROM rounds WHERE ranked AND finished=2) AS duelsCompleted,
(SELECT round(100.0*sum(joined)/count(*),1) FROM rounds WHERE ranked) AS acceptancePercent,
eligiblePlayers,returnedDaySeven,round(100.0*returnedDaySeven/eligiblePlayers,1) AS daySevenPercent
FROM cohort`,
    )
    .get(asOf);
}
