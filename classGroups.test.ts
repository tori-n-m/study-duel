import { DatabaseSync } from "node:sqlite";
import { it, expect } from "vitest";
import { classGroups } from "./classGroups";
it("keeps class rosters and organizer codes private and invalidates removed members' codes", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(
    "CREATE TABLE decks(id,title,cards,owner); INSERT INTO decks VALUES('d','Test','[]','a')",
  );
  const act = classGroups(db, new Set(["Physics"]));
  const create = { action: "create", subject: "Physics" };
  const group = act("a", create).groups![0];
  const { id, code } = group;
  expect(act("a", create).groups).toHaveLength(1);
  expect(act("outside", { action: "list" }).groups).toEqual([]);
  expect(act("b", { action: "preview", code })).toEqual({
    preview: { owner: "a", subject: "Physics", member: false },
  });
  expect(act("b", { action: "list" }).groups).toEqual([]);
  const join = { action: "join", code };
  expect(act("b", join).groups![0]).toMatchObject({
    code: undefined,
    players: ["a", "b"],
  });
  for (const action of ["remove", "close", "rotate"])
    expect(act("b", { action, id, target: "a" })).toHaveProperty("error");
  const pin = { action: "pin", id, target: "d" };
  expect(act("b", pin)).toHaveProperty("error");
  const pinned = act("a", pin).groups![0].pinned;
  expect(pinned?.title).toBe("Test");
  expect(act("a", pin).groups![0].pinned).toEqual(pinned);
  db.exec("INSERT INTO decks VALUES('second','Other','[]','a')");
  const second = { ...pin, target: "second" };
  expect(act("a", second)).toHaveProperty("error");
  const unpin = { action: "unpin", id, target: pinned?.access };
  expect(act("a", unpin).groups![0].pinned).toBeUndefined();
  expect(act("a", unpin).groups![0].pinned).toBeUndefined();
  const fresh = act("a", second).groups![0].pinned;
  expect(act("a", unpin)).toHaveProperty("error");
  expect(act("a", pin)).toHaveProperty("error");
  expect(act("b", { action: "list" }).groups![0].pinned).toEqual(fresh);

  db.exec("UPDATE decks SET title='Edited'");
  expect(act("b", { action: "list" }).groups![0].pinned).toBeUndefined();
  const updated = act("a", { action: "remove", id, target: "b" }).groups![0];
  expect(act("b", { action: "preview", code })).toHaveProperty("error");
  expect(updated.code).not.toBe(code);
  expect(act("b", join)).toHaveProperty("error");
  expect(act("b", { action: "list" }).groups).toEqual([]);
  act("c", { ...join, code: updated.code });
  expect(act("c", { action: "leave", id }).groups).toEqual([]);
  expect(act("a", { action: "close", id }).groups).toEqual([]);
  expect(act("c", { ...join, code: updated.code })).toHaveProperty("error");
  db.close();
});
