import { it, expect } from "vitest";
import { roundSummary } from "./roundSummary";
const hit = { correct: true, selected: "A" },
  miss = { correct: false, selected: "B" },
  timeout = { correct: false, selected: null };
it("reports the longest run and separates wrong answers from timeouts", () => {
  expect(roundSummary([hit, hit, timeout, hit, hit, hit, miss])).toBe(
    "3 correct in a row · 1 incorrect · 1 timed out",
  );
  expect(roundSummary([miss, timeout, timeout])).toBe(
    "1 incorrect · 2 timed out",
  );
});
it("uses the questions played for short Knockout rounds", () => {
  expect(roundSummary([hit, hit, hit])).toBe("Perfect round");
  expect(roundSummary([])).toBe("");
});
