import { it, expect } from "vitest";
import { roundSummary, knockoutFinish, knockoutStanding } from "./roundSummary";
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

it("explains Knockout endings and shared first place", () => {
  expect(knockoutFinish(4, 0, 2)).toBe(
    "No players survived question 4. 2 players tied for first.",
  );
  expect(knockoutFinish(6, 1, 1)).toBe("One player remained after question 6.");
  expect(knockoutFinish(7, 3, 1)).toBe(
    "3 players survived all seven questions.",
  );
  expect(knockoutFinish(7, 4, 3)).toBe(
    "4 players survived all seven questions. 3 players tied for first.",
  );
});

it("Knockout placement stays fixed as survivors take more turns", () => {
  const me = { name: "A", out: 4, score: 1 };
  const players = [
    me,
    { ...me, name: "B" },
    { name: "C", out: 3, score: 0 },
    { name: "D", score: 1 },
    { name: "E", score: 2 },
  ];
  expect(knockoutStanding(players, me)).toEqual({ place: 3, tied: true });
  expect(knockoutStanding(players, players[3])).toEqual({
    place: 2,
    tied: false,
  });
  players[3] = { ...players[3], out: 5 };
  players[3].score = 2;
  expect(knockoutStanding(players, me)).toEqual({ place: 3, tied: true });
});
