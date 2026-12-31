import type { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { z } from "zod";

const schema = z.object({
  action: z.enum(["browse", "status", "submit", "withdraw"]),
  deck: z.string().max(80).default(""),
  revision: z.string().max(80).default(""),
});
export function communityLibrary(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS publications(deck TEXT PRIMARY KEY,revision TEXT UNIQUE,status TEXT);
 CREATE INDEX IF NOT EXISTS publication_status ON publications(status);
 CREATE TRIGGER IF NOT EXISTS unpublish_on_edit AFTER UPDATE OF title,cards ON decks BEGIN DELETE FROM publications WHERE deck=OLD.id; END;`);
  const listing = db.prepare(
    "SELECT status,revision FROM publications WHERE deck=?",
  );
  return (player: string, body: unknown) => {
    const parsed = schema.safeParse(body);
    if (!parsed.success) return { error: "Choose a library action." };
    const { action, deck, revision } = parsed.data;
    if (action === "browse")
      return {
        decks: db
          .prepare(
            `SELECT d.title,json_array_length(d.cards) count,p.revision FROM publications p JOIN decks d ON d.id=p.deck WHERE p.status='approved' ORDER BY p.rowid DESC LIMIT 50`,
          )
          .all(),
      };
    if (
      !db
        .prepare("SELECT 1 FROM decks WHERE id=? AND owner=?")
        .get(deck, player)
    )
      return { error: "Choose one of your own decks." };
    if (action === "submit")
      db.prepare(
        "INSERT INTO publications VALUES(?,?,'pending') ON CONFLICT(deck) DO NOTHING",
      ).run(deck, randomUUID());
    if (action === "withdraw")
      db.prepare("DELETE FROM publications WHERE deck=? AND revision=?").run(
        deck,
        revision,
      );
    return { listing: listing.get(deck) ?? null };
  };
}
export function publishedDeck(db: DatabaseSync, revision: string) {
  return db
    .prepare(
      "SELECT title,cards FROM decks JOIN publications ON deck=decks.id WHERE revision=? AND status='approved'",
    )
    .get(revision) as { title: string; cards: string } | undefined;
}
// Only the local operator tool can call this. A new submission always gets a new revision.
export function moderate(
  db: DatabaseSync,
  revision: string,
  status: "approved" | "declined",
) {
  return db
    .prepare(
      "UPDATE publications SET status=? WHERE revision=? AND (status='pending' OR ?='declined')",
    )
    .run(status, revision, status).changes;
}
