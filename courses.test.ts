import { it, expect } from "vitest";
import { courses, courseCards } from "./courses";
import { starters } from "./starter";
it("keeps shared deck identifiers distinct", () => {
  const ids = [...courses, ...starters].map((d) => d[0]);
  expect(new Set(ids).size).toBe(ids.length);
});
it.each(courses)(
  "validates the %s question bank and its shuffled answer keys",
  (_, title, rows) => {
    const cards = courseCards(rows);
    expect(cards.length).toBeGreaterThanOrEqual(7);
    cards.forEach((card, i) =>
      expect(card.choices[card.answer]).toBe(
        rows.trim().split("\n")[i].split("|")[1],
      ),
    );
  },
);

it("requires six fields and a unique prompt on every authored row", () => {
  const prompts = new Set<string>();
  for (const [subject, title, source] of courses) {
    for (const row of source.trim().split("\n")) {
      const fields = row.trim().split("|");
      expect(fields, subject + " " + title).toHaveLength(6);
      expect(prompts.has(fields[0])).toBe(false);
      prompts.add(fields[0]);
    }
  }
});
