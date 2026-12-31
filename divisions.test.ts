import { expect, it } from "vitest";
import { division, divisionRanges, careerMilestones } from "./divisions";
it("keeps new players unranked and reflects promotion and demotion without changing Elo", () => {
  expect(division(1000, 0).title).toBe("Unranked");
  expect(division(999, 1)).toMatchObject({
    title: "Bronze",
    hint: "1 Elo to Silver",
    progress: 199,
  });
  expect(division(1000, 2)).toMatchObject({ title: "Silver", progress: 0 });
  expect(division(400, 50).progress).toBe(0);
  expect(division(1800, 60).title).toBe("Master");
  expect(division(2200, 90).progress).toBe(200);
  expect(careerMilestones(10).map((x) => x.earned)).toEqual([
    true,
    true,
    false,
    false,
  ]);
});

it("shows the same division boundaries players earn", () => {
  for (const { title, min, max } of divisionRanges) {
    for (const rating of [min ?? 0, max ?? 3000])
      expect(division(rating, 1).title).toBe(title);
  }
});
