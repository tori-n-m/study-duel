import { DatabaseSync } from "node:sqlite";
import { moderate } from "./community";
import { isAbsolute } from "node:path";
const [action, revision] = process.argv.slice(2);
const file = process.env.DUEL_DB;
if (
  !file ||
  !isAbsolute(file) ||
  !["list", "review", "approve", "decline"].includes(action)
)
  throw Error(
    "Set DUEL_DB to an absolute database path and use list, review, approve or decline.",
  );
const db = new DatabaseSync(file, { readOnly: true });
try {
  if (action === "list")
    console.log(
      JSON.stringify(
        db
          .prepare(
            "SELECT revision,title,status FROM publications JOIN decks ON decks.id=deck ORDER BY publications.rowid DESC",
          )
          .all(),
      ),
    );
  else if (action === "review") {
    const row = db
      .prepare(
        "SELECT title,cards FROM publications JOIN decks ON decks.id=deck WHERE revision=?",
      )
      .get(revision);
    if (!row) throw Error("Unknown revision");
    console.log(
      JSON.stringify(
        { title: row.title, cards: JSON.parse(String(row.cards)) },
        null,
        2,
      ),
    );
  } else {
    const writer = new DatabaseSync(file);
    try {
      if (
        !moderate(
          writer,
          revision,
          action === "approve" ? "approved" : "declined",
        )
      )
        throw Error("Revision unavailable or already reviewed.");
    } finally {
      writer.close();
    }
  }
} finally {
  db.close();
}
