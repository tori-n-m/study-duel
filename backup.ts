import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { snapshot } from "./snapshot";
if (existsSync(".env")) process.loadEnvFile();
const root = join(homedir(), ".study-duel");
const file = await snapshot(
  process.env.DUEL_DB || join(root, "game.sqlite"),
  join(root, "backups"),
);
console.log("Verified local SQLite backup", file);
console.log(
  "Keep this private. It contains account data, sessions and study content.",
);
