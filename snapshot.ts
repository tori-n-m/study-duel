import { DatabaseSync, backup } from "node:sqlite";
import { createHash } from "node:crypto";
import {
  createReadStream,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
} from "node:fs";
import { join } from "node:path";

export async function snapshot(source: string, destination: string) {
  const db = new DatabaseSync(source, { readOnly: true });
  try {
    for (const table of ["users", "decks", "matches"])
      db.prepare("SELECT 1 FROM " + table + " LIMIT 1").get();
    mkdirSync(destination, { recursive: true, mode: 0o700 });
    const folder = mkdtempSync(
      join(destination, new Date().toISOString().replaceAll(":", "-") + "-"),
    );
    const output = join(folder, "game.sqlite");
    await backup(db, output);
    const copy = new DatabaseSync(output, { readOnly: true });
    try {
      if (
        copy.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok"
      )
        throw Error("Backup integrity check failed.");
    } finally {
      copy.close();
    }
    return output;
  } finally {
    db.close();
  }
}

// Check the restored file before startup can create tables or seed decks.
export function verifyRestore(path: string) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    if (db.prepare("PRAGMA quick_check").get()?.quick_check !== "ok")
      throw Error("SQLite quick check failed.");
    for (const query of [
      "SELECT name,rating,games FROM users LIMIT 0",
      "SELECT id,owner,cards FROM decks LIMIT 0",
      "SELECT id,state FROM matches LIMIT 0",
      "SELECT player,deck,question FROM exposure LIMIT 0",
    ])
      db.prepare(query).get();
    if (!db.prepare("SELECT 1 FROM decks WHERE owner IS NULL LIMIT 1").get())
      throw Error("No built-in decks found in the restored database.");
  } finally {
    db.close();
  }
}

export async function publicSnapshot(root: string) {
  // Never fall back to the desktop database, even when DUEL_DB is set.
  const file = await snapshot(
    join(root, "public", "game.sqlite"),
    join(root, "backups", "public"),
  );
  verifyRestore(file);
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  writeFileSync(file + ".sha256", hash.digest("hex") + "  game.sqlite\n", {
    flag: "wx",
    mode: 0o600,
  });
  return file;
}
