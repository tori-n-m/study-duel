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

it("keeps colons inside definitions and rejects duplicate terms", () => {
  const lines = "abcdefg".split("").map((x) => x + ": time 12:30 " + x);
  expect(glossary(lines.join("\n"))[0].why).toContain("12:30");
  expect(() => glossary([...lines, "A: repeated"].join("\n"))).toThrow(
    "Entry 8",
  );
});
it("reads spreadsheet columns without losing quoted delimiters", () => {
  for (const [kind, d] of [
    ["csv", ","],
    ["tsv", "\t"],
  ]) {
    const rows = [
      "term" + d + "definition",
      ..."abcdefg".split("").map((x) => x + d + '"value, ' + x + '"'),
    ];
    expect(glossary("\uFEFF" + rows.join("\r\n"), kind)[0].why).toContain(
      "value, a",
    );
  }
});
it("rejects oversized imports before building choices", () => {
  expect(() => glossary("a: b\n".repeat(51))).toThrow("50");
});
