import { minimumLobbyTime } from "./liveTiming";
import type { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { z } from "zod";

export function ensureInvitations(db: DatabaseSync) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS invitations(sender TEXT,recipient TEXT,room TEXT,PRIMARY KEY(recipient,room)); CREATE INDEX IF NOT EXISTS invitations_room_sender ON invitations(room,sender)",
  );
}
export function friends(db: DatabaseSync) {
  ensureInvitations(db);
  db.exec(`CREATE TABLE IF NOT EXISTS friend_codes(name TEXT PRIMARY KEY,code TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS friendships(sender TEXT,recipient TEXT,accepted INTEGER,PRIMARY KEY(sender,recipient));
 CREATE INDEX IF NOT EXISTS friendships_recipient ON friendships(recipient,sender);`);
  const lookupCode = db.prepare("SELECT code FROM friend_codes WHERE name=?");
  const issueCode = db.prepare(
    "INSERT OR IGNORE INTO friend_codes VALUES(?,?)",
  );
  function friendCode(name: string) {
    // Existing players poll for invites frequently. Keep those reads write-free.
    let code = lookupCode.get(name)?.code;
    for (let attempt = 0; !code && attempt < 3; attempt++) {
      issueCode.run(name, randomBytes(5).toString("hex").toUpperCase());
      code = lookupCode.get(name)?.code;
    }
    if (!code) throw new Error("Could not assign a friend code.");
    return code;
  }
  return (name: string, input: unknown) => {
    const { action, target, room } = z
      .object({
        action: z.enum([
          "list",
          "request",
          "accept",
          "remove",
          "cancelRequest",
          "declineRequest",
          "invite",
          "withdraw",
          "dismiss",
        ]),
        target: z.string().max(40).default(""),
        room: z.string().max(20).default(""),
      })
      .parse(input);
    const code = friendCode(name);
    const peer =
      action === "request"
        ? String(
            db
              .prepare("SELECT name FROM friend_codes WHERE code=?")
              .get(target.trim().toUpperCase())?.name ?? "",
          )
        : target;
    if (action !== "list" && action !== "dismiss" && (!peer || peer === name))
      return { error: "Enter another player’s friend code." };
    const pair = "(sender=? AND recipient=?) OR (sender=? AND recipient=?)";
    const args = [name, peer, peer, name];
    const relation = !peer
      ? undefined
      : db.prepare("SELECT * FROM friendships WHERE " + pair).get(...args);
    if (action === "request" && !relation) {
      db.prepare("INSERT INTO friendships VALUES(?,?,0)").run(name, peer);
    }
    if (action === "accept") {
      if (!relation || relation.recipient !== name)
        return { error: "This friend request is no longer available." };
      db.prepare(
        "UPDATE friendships SET accepted=1 WHERE sender=? AND recipient=?",
      ).run(peer, name);
    }
    if (action === "withdraw")
      db.prepare(
        "DELETE FROM invitations WHERE sender=? AND recipient=? AND room=?",
      ).run(name, peer, room);
    if (action === "cancelRequest" || action === "declineRequest") {
      if (
        !relation ||
        relation.accepted ||
        relation.sender !== (action === "cancelRequest" ? name : peer)
      )
        return {
          error: "This request has already changed. Refresh your friends list.",
        };
      db.prepare("DELETE FROM friendships WHERE " + pair).run(...args);
    }
    if (action === "remove") {
      if (!relation?.accepted)
        return {
          error: "This friendship has changed. Refresh your friends list.",
        };
      db.prepare("DELETE FROM friendships WHERE " + pair).run(...args);
      db.prepare("DELETE FROM invitations WHERE " + pair).run(...args);
    }
    if (action === "dismiss")
      db.prepare("DELETE FROM invitations WHERE recipient=? AND room=?").run(
        name,
        room,
      );
    if (action === "invite") {
      if (!relation?.accepted)
        return { error: "Accept the friend request first." };
      const row = db.prepare("SELECT state FROM rooms WHERE code=?").get(room);
      const state = row && JSON.parse(String(row.state));
      if (
        !state ||
        state.phase !== "waiting" ||
        state.until <= Date.now() ||
        state.players[0].name !== name
      )
        return { error: "Only a waiting lobby’s host can invite friends." };
      if (
        state.players.some((p: { name: string }) => p.name === peer) ||
        state.players.length >= (state.duel ? 2 : 16)
      )
        return { error: "Already in the lobby or room full." };
      db.prepare("INSERT OR REPLACE INTO invitations VALUES(?,?,?)").run(
        name,
        peer,
        room,
      );
    }
    const people = db
      .prepare(
        "SELECT CASE WHEN sender=? THEN recipient ELSE sender END AS name,accepted,recipient=? AS incoming FROM friendships WHERE sender=? OR recipient=?",
      )
      .all(name, name, name, name);
    const now = Date.now();
    const invites = db
      .prepare(
        `SELECT i.sender,i.room,json_extract(r.state,'$.title') AS title,json_extract(r.state,'$.duel') AS duel,json_extract(r.state,'$.casual') AS casual,json_extract(r.state,'$.level') AS level,
        json_extract(r.state,'$.until') AS deadline, json_extract(r.state,'$.until') - ? AS remaining,
        CASE WHEN json_extract(r.state,'$.queueUntil') IS NULL THEN NULL
             WHEN json_extract(r.state,'$.until')<=? THEN 'closed'
             WHEN json_extract(r.state,'$.queueUntil')=0 THEN 'paused'
             WHEN json_extract(r.state,'$.queueUntil')>? THEN 'active'
             ELSE 'idle' END AS matchmaking,
        json_array_length(r.state,'$.players') AS occupancy
        FROM invitations i JOIN rooms r ON r.code=i.room WHERE i.recipient=? AND json_extract(r.state,'$.phase')='waiting' AND json_extract(r.state,'$.until')>? AND json_extract(r.state,'$.players[0].name')=i.sender
        AND json_array_length(r.state,'$.players') < CASE WHEN json_extract(r.state,'$.duel') THEN 2 ELSE 16 END
        AND NOT EXISTS (SELECT 1 FROM json_each(r.state,'$.players') p WHERE json_extract(p.value,'$.name')=?) ORDER BY deadline, i.room`,
      )
      .all(now, now + minimumLobbyTime, now, name, now, name);
    const sent = room
      ? db
          .prepare(
            `SELECT i.recipient FROM invitations i JOIN rooms r ON r.code=i.room
             WHERE i.sender=? AND i.room=? AND json_extract(r.state,'$.phase')='waiting'
             AND json_extract(r.state,'$.until')>? AND json_extract(r.state,'$.players[0].name')=i.sender`,
          )
          .all(name, room, now)
          .map((row) => String(row.recipient))
      : [];
    const existing =
      action === "request" && relation
        ? {
            name: peer,
            status: relation.accepted
              ? "friends"
              : relation.recipient === name
                ? "incoming"
                : "sent",
          }
        : undefined;
    return {
      code,
      people,
      invites,
      sent,
      existing,
      requested: action === "request" && !relation ? peer : undefined,
    };
  };
}
