import { expect, it } from "vitest";
import { courses, courseCards } from "./courses";
import { starters } from "./starter";
import { buildBank } from "./curriculum/index";
import { glossary, selectRound } from "./game";
import { levels } from "./curriculum/common";

it.each([...courses, ...starters])(
  "%s has valid seven-question draws across difficulty pools",
  (name, title, source) => {
    const base = starters.some(([id]) => id === name)
      ? glossary(source)
      : courseCards(source);
    const cards = buildBank(name, base);
    if (cards.length < 200) return;
    expect(cards).toHaveLength(200);
    for (const key of [...levels, "Mixed"]) {
      const pool = cards
        .filter((c) => key === "Mixed" || c.level === key)
        .map((card) => ({ card, difficulty: 1000, seen: 0 }));
      expect(pool.length).toBeGreaterThanOrEqual(50);
      const seen = new Set<string>();
      for (let i = 0; i < Math.ceil(pool.length / 7); i++) {
        const round = selectRound(pool, 1000);
        expect(new Set(round).size).toBe(7);
        round.forEach((c) => {
          seen.add(c.prompt);
          pool.find((p) => p.card === c)!.seen = i + 1;
        });
        expect(seen.size).toBe(Math.min((i + 1) * 7, pool.length));
      }
    }
  },
);
