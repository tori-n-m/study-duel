import { expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { snapshot } from "./snapshot";
it("takes independent consistent snapshots of an open database without overwriting earlier copies", async () => {
  const dir = mkdtempSync(join(tmpdir(), "duel-test-"));
  const src = join(dir, "source.sqlite");
  const db = new DatabaseSync(src);
  try {
    await expect(snapshot(src, dir)).rejects.toThrow();
    db.exec(
      "PRAGMA journal_mode=WAL; CREATE TABLE users(name TEXT); CREATE TABLE decks(title TEXT); CREATE TABLE matches(id TEXT); INSERT INTO decks VALUES ('Synthetic glossary')",
    );
    const first = await snapshot(src, dir);
    db.exec("INSERT INTO decks VALUES ('Second glossary')");
    const second = await snapshot(src, dir);
    expect(first).not.toBe(second);
    for (const [i, path] of [first, second].entries()) {
      const copy = new DatabaseSync(path, { readOnly: true });
      try {
        expect(copy.prepare("SELECT count(*) AS n FROM decks").get()?.n).toBe(
          i + 1,
        );
      } finally {
        copy.close();
      }
    }
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
