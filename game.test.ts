import { expect, it } from "vitest";
import { elo, hit, glossary } from "./game";
it("reduces K after 30 matches", () => {
  expect(elo(1000, 1000, 29, 1)).toBe(16);
  expect(elo(1000, 1000, 30, 0)).toBe(-8);
});
it("rewards upsets and handles ties", () => {
  expect(elo(800, 1200, 0, 1)).toBe(29);
  expect(elo(900, 900, 1, 0.5)).toBe(0);
});
it("rejects expired and wrong answers", () => {
  expect(hit(1, 1, 14999)).toBe(true);
  expect(hit(1, 1, 15000)).toBe(false);
  expect(hit(0, 2, 100)).toBe(false);
});
it("validates glossary decks", () => {
  expect(() => glossary("short")).toThrow();
  expect(
    glossary(
      "abcdefg"
        .split("")
        .map((x) => x + ": " + x)
        .join("\n"),
    ),
  ).toHaveLength(7);
});
