import { randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
const input = z.object({
  action: z.enum([
    "list",
    "create",
    "preview",
    "join",
    "leave",
    "rotate",
    "remove",
    "close",
    "pin",
    "unpin",
  ]),
  subject: z.string().max(80).default(""),
  code: z.string().max(40).default(""),
  id: z.string().max(32).default(""),
  target: z.string().max(40).default(""),
});
const token = () => randomBytes(6).toString("hex").toUpperCase();
export function classGroups(db: DatabaseSync, subjects: Set<string>) {
  db.exec(`CREATE TABLE IF NOT EXISTS study_groups(id TEXT PRIMARY KEY,owner TEXT,subject TEXT,code TEXT UNIQUE, UNIQUE(owner,subject));
 CREATE TABLE IF NOT EXISTS group_members(group_id TEXT,player TEXT,PRIMARY KEY(group_id,player));
 CREATE TABLE IF NOT EXISTS class_decks(group_id TEXT PRIMARY KEY,deck TEXT,access TEXT UNIQUE);
 CREATE TRIGGER IF NOT EXISTS unpin_edited AFTER UPDATE OF title,cards ON decks BEGIN DELETE FROM class_decks WHERE deck=OLD.id; END;
 CREATE TRIGGER IF NOT EXISTS unpin_closed AFTER DELETE ON study_groups BEGIN DELETE FROM class_decks WHERE group_id=OLD.id; END;
 CREATE INDEX IF NOT EXISTS groups_by_player ON group_members(player);`);
  const pinned = db.prepare(
    "SELECT d.title,c.access FROM class_decks c JOIN decks d ON d.id=c.deck WHERE c.group_id=?",
  );
  const mine = db.prepare(
    "SELECT g.* FROM study_groups g JOIN group_members m ON m.group_id=g.id WHERE m.player=? ORDER BY g.subject,g.owner",
  );
  const roster = db.prepare(
    "SELECT player FROM group_members WHERE group_id=? ORDER BY player",
  );
  const add = db.prepare("INSERT OR IGNORE INTO group_members VALUES(?,?)");
  const remove = db.prepare(
    "DELETE FROM group_members WHERE group_id=? AND player=?",
  );
  return (name: string, body: unknown) => {
    const parsed = input.safeParse(body);
    if (!parsed.success) return { error: "Check the class details." };
    const { action, id, subject, code, target } = parsed.data;
    const normalized = code.replace(/[\s-]/g, "").toUpperCase();
    if (action === "preview") {
      const group = db
        .prepare(
          "SELECT owner,subject,EXISTS(SELECT 1 FROM group_members m WHERE m.group_id=g.id AND m.player=?) AS member FROM study_groups g WHERE g.code=?",
        )
        .get(name, normalized);
      if (!group) return { error: "Check the class code with the organizer." };
      return {
        preview: {
          owner: group.owner,
          subject: group.subject,
          member: Boolean(group.member),
        },
      };
    }
    const groups = mine.all(name);
    const active = groups.find((g) => g.id === id);
    if (action === "create" || action === "join") {
      if (groups.length >= 20)
        return { error: "Leave a class before adding another." };
      if (action === "create") {
        if (!subjects.has(subject))
          return { error: "Choose a shared subject." };
        if (!groups.some((g) => g.owner === name && g.subject === subject)) {
          const key = token();
          db.exec("BEGIN");
          try {
            db.prepare("INSERT INTO study_groups VALUES(?,?,?,?)").run(
              key,
              name,
              subject,
              token(),
            );
            add.run(key, name);
            db.exec("COMMIT");
          } catch (error) {
            db.exec("ROLLBACK");
            throw error;
          }
        }
      } else {
        const group = db
          .prepare("SELECT id FROM study_groups WHERE code=?")
          .get(normalized);
        if (!group)
          return { error: "Check the class code with the organizer." };
        if (
          !groups.some((g) => g.id === group.id) &&
          roster.all(group.id).length >= 50
        )
          return { error: "Class full." };
        add.run(group.id, name);
      }
    } else if (action !== "list") {
      if (!active) return { error: "Refresh your classes." };
      if (action === "leave") {
        if (active.owner === name)
          return { error: "Organizers cannot leave their own class." };
        remove.run(id, name);
      } else {
        if (active.owner !== name)
          return { error: "Only the organizer can manage this class." };
        if (action === "pin") {
          if (
            !db
              .prepare("SELECT id FROM decks WHERE id=? AND owner=?")
              .get(target, name)
          )
            return { error: "Choose one of your own decks." };
          // A delayed retry must never replace another tab's newer selection.
          db.prepare(
            "INSERT INTO class_decks VALUES(?,?,?) ON CONFLICT(group_id) DO NOTHING",
          ).run(id, target, "class-" + token() + token());
          if (
            db.prepare("SELECT deck FROM class_decks WHERE group_id=?").get(id)
              ?.deck !== target
          )
            return {
              error:
                "Another deck is pinned. Refresh classes before changing it.",
            };
        }
        if (action === "unpin") {
          const removed = db
            .prepare("DELETE FROM class_decks WHERE group_id=? AND access=?")
            .run(id, target);
          if (!removed.changes && pinned.get(id))
            return {
              error:
                "The pinned deck has changed. Refresh classes before removing it.",
            };
        }
        if (action === "close") {
          db.exec("BEGIN");
          try {
            db.prepare("DELETE FROM group_members WHERE group_id=?").run(id);
            db.prepare("DELETE FROM study_groups WHERE id=?").run(id);
            db.exec("COMMIT");
          } catch (error) {
            db.exec("ROLLBACK");
            throw error;
          }
        }
        if (action === "rotate")
          db.prepare("UPDATE study_groups SET code=? WHERE id=?").run(
            token(),
            id,
          );
        if (action === "remove" && target !== name) {
          db.exec("BEGIN");
          try {
            if (remove.run(id, target).changes)
              db.prepare("UPDATE study_groups SET code=? WHERE id=?").run(
                token(),
                id,
              );
            db.exec("COMMIT");
          } catch (error) {
            db.exec("ROLLBACK");
            throw error;
          }
        }
      }
    }
    return {
      groups: mine.all(name).map(({ id, owner, subject, code }) => ({
        id,
        owner,
        subject,
        code: owner === name ? code : undefined,
        pinned: pinned.get(id),
        players: roster.all(id).map((m) => m.player),
      })),
    };
  };
}
