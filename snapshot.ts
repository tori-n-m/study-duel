import { DatabaseSync, backup } from "node:sqlite";
import { mkdirSync, mkdtempSync } from "node:fs";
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
