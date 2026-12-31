import { expect, it } from "vitest";
import { dailyWarmup } from "./warmup";
it("rotates seven distinct subjects at midnight UTC and keeps the right answers", () => {
  const bank = Array.from({ length: 19 }, (_, i) => ({
    subject: "Subject " + i,
    cards: Array.from({ length: 3 }, (_, j) => ({
      prompt: i + "." + j,
      choices: ["a", "b", "c", "d"],
      answer: j,
      why: "Because",
    })),
  }));
  const first = dailyWarmup(bank, 0);
  expect(new Set(first.map((item) => item.subject)).size).toBe(7);
  expect(dailyWarmup(bank, 86399999)).toEqual(first);
  expect(dailyWarmup(bank, 86400000)).not.toEqual(first);
  expect(
    new Set(
      Array.from({ length: 8 }, (_, d) => dailyWarmup(bank, d * 86400000))
        .flat()
        .map((item) => item.prompt),
    ).size,
  ).toBe(56);
  expect(dailyWarmup(bank, 3 * 86400000).map((item) => item.answer)).toEqual(
    Array(7).fill("b"),
  );
});
