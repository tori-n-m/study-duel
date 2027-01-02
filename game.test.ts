import { expect, it } from "vitest";
import { deck, elo, hit, glossary, shuffleChoices, selectRound } from "./game";
it("catches visually identical prompts, choices and glossary entries while preserving exponents", () => {
  const rows = Array.from({ length: 7 }, (_, i) => ({
    prompt: "Question " + i,
    choices: ["x²", "x2", "Café latte", "tea"],
    answer: 0,
    why: "Example",
  }));
  expect(deck.safeParse(rows).success).toBe(true);
  expect(
    deck.safeParse([...rows, { ...rows[0], prompt: "QUESTION   0" }]).success,
  ).toBe(false);
  rows[0].choices[3] = "Cafe\u0301\u00a0latte";
  expect(deck.safeParse(rows).success).toBe(false);
  expect(() =>
    glossary(
      rows.map((r) => r.prompt + ": " + r.prompt).join("\n") +
        "\nNew: question    1",
    ),
  ).toThrow("Entry 8");
});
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

it("selects five close matches and two distinct exploration questions without mutating the deck", () => {
  const cards = glossary(
    "abcdefghij"
      .split("")
      .map((x) => x + ": " + x)
      .join("\n"),
  );
  const pool = cards.map((card, i) => ({ card, difficulty: 900 + i * 50 }));
  for (const target of [900, 1350]) {
    const round = selectRound(pool, target);
    expect(new Set(round).size).toBe(7);
    for (const c of target === 900 ? cards.slice(0, 5) : cards.slice(-5))
      expect(round).toContain(c);
  }
  expect(pool.map((x) => x.card)).toEqual(cards);
  expect(new Set(selectRound(pool.slice(0, 7), 1000))).toEqual(
    new Set(cards.slice(0, 7)),
  );
  expect(() => selectRound(pool.slice(0, 6), 1000)).toThrow();
});

it("loads the sample statistics glossary shipped with the project", async () => {
  const { readFile } = await import("node:fs/promises");
  expect(
    glossary(await readFile("examples/statistics.csv", "utf8"), "csv"),
  ).toHaveLength(10);
});

it("balances fresh templates when a difficulty has fewer than seven families", () => {
  const pool = Array.from({ length: 18 }, (_, i) => ({
    card: {
      prompt: String(i),
      choices: ["a", "b", "c", "d"],
      answer: 0,
      why: "Example",
      family: String(Math.floor(i / 6)),
      level: "Hard" as const,
    },
    difficulty: 1000 + i,
  }));
  for (let pass = 0; pass < 12; pass++) {
    const round = selectRound(pool, 1000);
    const counts = ["0", "1", "2"].map(
      (family) => round.filter((card) => card.family === family).length,
    );
    expect(counts.sort()).toEqual([2, 2, 3]);
  }
});

it("remaps every answer position without changing the source deck", () => {
  for (let answer = 0; answer < 4; answer++) {
    const card = {
      prompt: "Question",
      choices: ["a", "b", "c", "d"],
      answer,
      why: "Example",
    };
    const shown = shuffleChoices(card, () => [2, 0, 3, 1]);
    expect(shown.choices).toEqual(["c", "a", "d", "b"]);
    expect(shown.choices[shown.answer]).toBe(card.choices[answer]);
    expect(card.choices).toEqual(["a", "b", "c", "d"]);
  }
});

it("balances equally old templates across fresh and recycled cards without skipping older questions", () => {
  const pool = Array.from("AAAAAAABBBBBBBCCCCCCCD", (family, i) => ({
    card: {
      prompt: String(i),
      choices: ["a", "b", "c", "d"],
      answer: 0,
      why: "Example",
      family,
      level: "Hard" as const,
    },
    difficulty: 1000,
    seen: i === 0 ? 0 : i === 1 ? 1 : family === "D" ? 3 : 2,
  }));
  const round = selectRound(pool, 1000);
  expect(round).toContain(pool[0].card);
  expect(round).toContain(pool[1].card);
  expect(
    round
      .map((q) => q.family)
      .sort()
      .join(""),
  ).toBe("AAABBCC");
});

it("trades an easy template when a later difficulty forces the same family", () => {
  const pool = Array.from("ABCADEFG", (family, i) => ({
    card: {
      prompt: String(i),
      choices: ["a", "b", "c", "d"],
      answer: 0,
      why: "Example",
      family,
      level: (
        [
          "Easy",
          "Easy",
          "Easy",
          "Medium",
          "Medium",
          "Medium",
          "Hard",
          "Hard",
        ] as const
      )[i],
    },
    difficulty: 1000 + i,
  }));
  const round = selectRound(pool, 1000);
  expect(
    round
      .map((card) => card.family)
      .sort()
      .join(""),
  ).toBe("ABCDEFG");
  expect(round).toContain(pool[3].card);
  expect(round).not.toContain(pool[0].card);
});

it("chains level-preserving swaps to avoid repeats across three difficulties", () => {
  const pool = Array.from("ABCCDEFAG", (family, i) => ({
    card: {
      prompt: String(i),
      choices: ["a", "b", "c", "d"],
      answer: 0,
      why: "Example",
      family,
      level: (
        [
          "Easy",
          "Easy",
          "Easy",
          "Medium",
          "Medium",
          "Medium",
          "Medium",
          "Hard",
          "Hard",
        ] as const
      )[i],
    },
    difficulty: 1000 + i,
  }));
  for (let pass = 0; pass < 12; pass++) {
    const round = selectRound(pool, 1000);
    expect(
      round
        .map((q) => q.family)
        .sort()
        .join(""),
    ).toBe("ABCDEFG");
    expect(round.filter((q) => q.level === "Easy")).toHaveLength(2);
    expect(round.filter((q) => q.level === "Medium")).toHaveLength(3);
    expect(new Set(round)).toHaveProperty("size", 7);
  }
});

it("spreads unavoidable repeats when later difficulty slots force one template", () => {
  const pool = Array.from("ABBCDEAAZ", (family, i) => ({
    card: {
      prompt: String(i),
      choices: ["a", "b", "c", "d"],
      answer: 0,
      why: "Example",
      family,
      level: (
        [
          "Easy",
          "Easy",
          "Easy",
          "Medium",
          "Medium",
          "Medium",
          "Hard",
          "Hard",
          "Easy",
        ] as const
      )[i],
    },
    difficulty: 1000 + i,
    seen: i === 8 ? 1 : 0,
  }));
  const round = selectRound(pool, 1000);
  expect(
    round
      .map((q) => q.family)
      .sort()
      .join(""),
  ).toBe("AABBCDE");
  expect(round.filter((q) => q.level === "Easy")).toHaveLength(2);
  expect(round.filter((q) => q.level === "Medium")).toHaveLength(3);
  expect(new Set(round).size).toBe(7);
});
