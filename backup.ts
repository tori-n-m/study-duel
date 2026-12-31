import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { snapshot, publicSnapshot } from "./snapshot";
const pc = process.argv.includes("--public-pc");
if (!pc && existsSync(".env")) process.loadEnvFile();
const root = join(homedir(), ".study-duel");
const file = pc
  ? await publicSnapshot(root)
  : await snapshot(
      process.env.DUEL_DB || join(root, "game.sqlite"),
      join(root, "backups"),
    );
console.log(
  pc
    ? "Verified public PC backup with SHA-256 manifest"
    : "Verified local SQLite backup",
  file,
);
console.log(
  "Keep this private. It contains account data, sessions and study content.",
);
