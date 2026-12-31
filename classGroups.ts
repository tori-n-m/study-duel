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
  ]),
  subject: z.string().max(80).default(""),
  code: z.string().max(40).default(""),
  id: z.string().max(32).default(""),
  target: z.string().max(20).default(""),
});
const token = () => randomBytes(6).toString("hex").toUpperCase();
export function classGroups(db: DatabaseSync, subjects: Set<string>) {
  db.exec(`CREATE TABLE IF NOT EXISTS study_groups(id TEXT PRIMARY KEY,owner TEXT,subject TEXT,code TEXT UNIQUE, UNIQUE(owner,subject));
 CREATE TABLE IF NOT EXISTS group_members(group_id TEXT,player TEXT,PRIMARY KEY(group_id,player));
 CREATE INDEX IF NOT EXISTS groups_by_player ON group_members(player);`);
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
        players: roster.all(id).map((m) => m.player),
      })),
    };
  };
}
