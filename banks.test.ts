import { expect, it } from "vitest";
import { expand, extras } from "./banks";
import { courses, courseCards } from "./courses";
import { starters } from "./starter";
import { glossary, deck, selectRound } from "./game";

it.each([...courses, ...starters])(
  "%s serves three disjoint rounds and only recycles after exhausting the bank",
  (id, title, source) => {
    const base = starters.some((row) => row[0] === id)
      ? glossary(source)
      : courseCards(source);
    const extra = expand(extras[id]);
    const keys = extras[id]
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .map((l) => l.split("|"));
    extra.forEach((q, i) => {
      expect(keys[i]).toHaveLength(3);
      expect(q.choices[q.answer]).toBe(keys[i][0]);
      expect(q.why).toBe(keys[i][2]);
    });
    const bank = deck.parse([...base, ...extra]);
    expect(bank.length).toBeGreaterThanOrEqual(21);
    const pool = bank.map((card, i) => ({
      card,
      difficulty: 800 + i * 20,
      seen: 0,
    }));
    const seen = new Set<string>();
    for (let i = 0; i < 4; i++) {
      const round = selectRound(pool, 1000);
      expect(new Set(round).size).toBe(7);
      for (const c of round) {
        seen.add(c.prompt);
        pool.find((x) => x.card === c)!.seen = i + 1;
      }
      expect(seen.size).toBe(Math.min((i + 1) * 7, bank.length));
    }
  },
);
