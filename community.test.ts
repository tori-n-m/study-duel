import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { communityLibrary, moderate, publishedDeck } from "./community";
it("only lists reviewed revisions and immediately retires edited and withdrawn copies", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(
    "CREATE TABLE decks(id,title,cards,owner); INSERT INTO decks VALUES('one','Notes','[]','author')",
  );
  const api = communityLibrary(db);
  const submit = { action: "submit", deck: "one" };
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
  const newer = String(api("author", submit).listing?.revision);
  expect(moderate(db, revision, "approved")).toBe(0);
  expect(moderate(db, newer, "declined")).toBe(1);
  expect(browse()).toEqual([]);
  api("author", { ...submit, action: "withdraw", revision: newer });
  expect(api("author", { ...submit, action: "status" }).listing).toBeNull();
  db.close();
});
