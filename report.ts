import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { report } from "./analytics";
if (existsSync(".env")) process.loadEnvFile();
const path =
  process.env.DUEL_DB || join(homedir(), ".study-duel", "game.sqlite");
if (!existsSync(path))
  throw Error("Start Study Duel first to initialize its database.");
const db = new DatabaseSync(path, { readOnly: true });
try {
  console.log(JSON.stringify(report(db), null, 2));
} finally {
  db.close();
}
