import { answerText, pairFeedback } from "./pairFeedback";
import { expect, it } from "vitest";
import { courses, courseCards } from "./courses";
import { starters } from "./starter";
import { buildBank } from "./curriculum/index";
import { glossary, selectRound } from "./game";
import { math } from "./curriculum/commonMath";
import { levels, problems } from "./curriculum/common";

it.each([...courses, ...starters])(
  "%s has valid seven-question draws across difficulty pools",
  (name, title, source) => {
    const base = starters.some(([id]) => id === name)
      ? glossary(source)
      : courseCards(source);
    const cards = buildBank(name, base);

    expect(cards).toHaveLength(200);
    for (const card of cards) {
      if (card.prompt.startsWith("Name both in order:")) {
        const answer = card.choices[card.answer];
        const hints = card.choices.map((choice) =>
          pairFeedback(card.prompt, answer, choice),
        );
        expect(hints[card.answer]).toBeNull();
        expect(new Set(hints).size).toBe(4);
      }
      const display = answerText(card.prompt, card.choices[card.answer]);
      if (!card.prompt.startsWith("Find the mismatched pair:")) {
        expect(display).toBe(card.choices[card.answer]);
        continue;
      }
      const [term, meaning] = card.choices[card.answer].split(" — ");
      expect(display).toBe(term + " does not mean “" + meaning + "”");
      for (const [index, choice] of card.choices.entries()) {
        const feedback = pairFeedback(
          card.prompt,
          card.choices[card.answer],
          choice,
        );
        if (index === card.answer) expect(feedback).toBeNull();
        else {
          expect(feedback).toContain(choice.split(" — ")[0]);
          expect(feedback).toContain("beside " + term + ".");
        }
      }
      expect(card.why.startsWith(term + " means ")).toBe(true);
      expect(card.why).toContain(" — " + meaning + ".");
      expect(card.why.match(/For example,/g)).toHaveLength(2);
    }
    for (const key of [...levels, "Mixed"]) {
      const pool = cards
        .filter((c) => key === "Mixed" || c.level === key)
        .map((card) => ({ card, difficulty: 1000, seen: 0 }));
      expect(pool.length).toBeGreaterThanOrEqual(50);
      const seen = new Set<string>();
      for (let i = 0; i < Math.ceil(pool.length / 7); i++) {
        const round = selectRound(pool, 1000);
        expect(new Set(round).size).toBe(7);
        if (i === 0 && key === "Mixed")
          expect(
            levels.map(
              (level) => round.filter((q) => q.level === level).length,
            ),
          ).toEqual([2, 3, 2]);
        if (key !== "Mixed")
          expect(round.every((q) => q.level === key)).toBe(true);
        for (const q of round)
          expect([q.prompt, q.why, ...q.choices].join(" ")).not.toMatch(
            /undefined|NaN|\uFFFD/,
          );
        round.forEach((c) => {
          seen.add(c.prompt);
          pool.find((p) => p.card === c)!.seen = i + 1;
        });
        expect(seen.size).toBe(Math.min((i + 1) * 7, pool.length));
      }
      if (key === "Mixed") {
        // Simulate a player who practiced one difficulty at a time.
        pool.forEach(
          (item, index) =>
            (item.seen = levels.indexOf(item.card.level!) * 200 + index + 1),
        );
        const replay = selectRound(pool, 1000);
        for (const level of levels) {
          const oldest = pool
            .filter((q) => q.card.level === level)
            .slice(0, level === "Medium" ? 3 : 2);
          for (const item of oldest) expect(replay).toContain(item.card);
        }
      }
    }
  },
);
it("keeps College Algebra distractors distinct and includes common sign and operation mistakes", () => {
  const cards = problems(math["College Algebra"], 200);
  for (const card of cards) {
    expect(card.family).toMatch(/^fixed:/);
    expect(new Set(card.choices).size).toBe(4);
    const match = /^Solve x \+ (\d+) = (\d+)\.$/.exec(card.prompt);
    if (match) {
      const left = Number(match[1]),
        right = Number(match[2]);
      expect(card.choices[card.answer]).toBe(String(right - left));
      expect(card.choices).toContain(String(right + left));
      expect(card.choices).toContain(String(left - right));
    }
  }
});
it("tests calculus misconceptions without duplicate choices or missing chain factors", () => {
  const cards = problems(math.Calculus, 200);
  let chain = 0;
  for (const card of cards) {
    expect(new Set(card.choices).size).toBe(4);
    expect(card.family).toMatch(/^fixed:/);
    const match = /^If y = \(2x \+ (\d+)\)²/.exec(card.prompt);
    if (match) {
      chain++;
      const inner = 4 + Number(match[1]);
      expect(card.choices[card.answer]).toBe(String(4 * inner));
      expect(card.choices).toContain(String(2 * inner));
    }
  }
  expect(chain).toBeGreaterThan(0);
});
it("checks statistics answer sets and distinguishes variance from standard deviation", () => {
  const cards = problems(math.Statistics, 200);
  let cases = 0;
  for (const card of cards) {
    expect(new Set(card.choices).size).toBe(4);
    expect(card.family).toMatch(/^fixed:/);
    const match = /^If Var\(X\) = (\d+)/.exec(card.prompt);
    if (match) {
      cases++;
      const v = Number(match[1]);
      expect(card.choices[card.answer]).toBe(String(4 * v));
      expect(card.choices).toContain(String(2 * v));
      expect(card.choices).toContain(String(4 * v + 7));
    }
  }
  expect(cases).toBeGreaterThan(0);
});
it("covers negative floor division and string concatenation in programming practice", async () => {
  const { quantitative } = await import("./curriculum/quantitative");
  const cards = problems(quantitative.Programming, 200);
  let cases = 0;
  for (const card of cards) {
    expect(new Set(card.choices).size).toBe(4);
    expect(card.family).toMatch(/^fixed:/);
    const division = /^Evaluate -(\d+) \/\/ 4/.exec(card.prompt);
    if (division) {
      cases++;
      const quotient = -Number(division[1]) / 4;
      expect(card.choices[card.answer]).toBe(String(Math.floor(quotient)));
      expect(card.choices).toContain(String(Math.trunc(quotient)));
    }
    const concat = /^Find int\('(\d+)'/.exec(card.prompt);
    if (concat) expect(card.choices[card.answer]).toBe(concat[1] + "3");
  }
  expect(cases).toBeGreaterThan(0);
});
it("keeps formula choices distinct when different arithmetic mistakes coincide", async () => {
  const { quantitative } = await import("./curriculum/quantitative");
  for (const [subject, series] of Object.entries(quantitative)) {
    if (subject === "Programming") continue;
    for (const card of problems(series, 200)) {
      expect(card.family).toMatch(/^fixed:/);
      expect(new Set(card.choices).size).toBe(4);
      expect(
        card.choices.every(
          (x) => Number.isSafeInteger(Number(x)) && Number(x) > 0,
        ),
      ).toBe(true);
      expect(card.why.endsWith(" = " + card.choices[card.answer] + ".")).toBe(
        true,
      );
    }
  }
});

it("distinguishes reversed pairs from a single missed clue", () => {
  const prompt = "Name both in order: (1) first; (2) second.";
  expect(pairFeedback(prompt, "A / B", "B / A")).toContain("reversed");
  expect(pairFeedback(prompt, "A / B", "C / B")).toContain("first points to A");
  expect(pairFeedback(prompt, "A / B", "A / C")).toContain(
    "second points to B",
  );
  expect(pairFeedback(prompt, "A / B", null)).toBeNull();
  expect(pairFeedback("Divide", "A / B", "B / A")).toBeNull();
});

it.each(["College Algebra", "Calculus", "Statistics"])(
  "ends each generated %s walkthrough with the keyed value",
  (subject) => {
    for (const card of problems(math[subject], 200)) {
      expect(card.why.endsWith(" = " + card.choices[card.answer] + ".")).toBe(
        true,
      );
    }
  },
);
