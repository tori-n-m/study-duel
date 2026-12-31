import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { communityLibrary, moderate, publishedDeck } from "./community";
it("only lists reviewed revisions and immediately retires edited and withdrawn copies", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(
    "CREATE TABLE decks(id TEXT PRIMARY KEY,title,cards,owner); INSERT INTO decks VALUES('one','Notes','[]','author')",
  );
  const api = communityLibrary(db);
  const status = () => api("author", { action: "status", deck: "one" });
  const submit = { action: "submit", deck: "one", version: status().version };
  const browse = () => api("reader", { action: "browse" }).decks;
  expect(api("reader", submit).error).toBeTruthy();
  const revision = String(api("author", submit).listing?.revision);
  expect(api("author", { ...submit, action: "approve" }).error).toBeTruthy();
  expect(browse()).toEqual([]);
  expect(publishedDeck(db, revision)).toBeUndefined();
  expect(moderate(db, revision, "approved")).toBe(1);
  expect(browse()).toEqual([{ revision, title: "Notes", count: 0 }]);
  expect(publishedDeck(db, revision)?.title).toBe("Notes");
  db.exec("UPDATE decks SET title='Changed'");
  expect(publishedDeck(db, revision)).toBeUndefined();
  expect(api("author", submit).error).toContain("deck changed");
  expect(status().listing).toBeNull();
  const newer = String(
    api("author", { ...submit, version: status().version }).listing?.revision,
  );
  expect(moderate(db, revision, "approved")).toBe(0);
  expect(moderate(db, newer, "declined")).toBe(1);
  expect(browse()).toEqual([]);
  api("author", { ...submit, action: "withdraw", revision: newer });
  expect(api("author", { ...submit, action: "status" }).listing).toBeNull();
  db.close();
});
it("searches all approved titles and paginates past withdrawn entries without duplicates", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE decks(id TEXT PRIMARY KEY,title,cards,owner)");
  const api = communityLibrary(db);
  for (let i = 0; i < 55; i++) {
    db.prepare("INSERT INTO decks VALUES(?,?,?,?)").run(
      i,
      i ? "Physics " + i : "100% Energy",
      "[]",
      "author",
    );
    db.prepare("INSERT INTO publications VALUES(?,?,?)").run(
      i,
      "r" + i,
      i === 54 ? "pending" : "approved",
    );
  }
  const browse = (query: string, before?: number) =>
    api("reader", { action: "browse", query, before });
  expect(browse("%").decks).toEqual([
    { title: "100% Energy", count: 0, revision: "r0" },
  ]);
  const page = browse("PHYSICS");
  expect(page.decks?.length).toBe(10);
  expect(page.decks?.[0].revision).toBe("r53");
  db.exec("DELETE FROM publications WHERE revision='r44'");
  expect(browse("Physics", page.next).decks?.[0].revision).toBe("r43");
  db.close();
});
