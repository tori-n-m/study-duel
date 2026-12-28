import { it, expect } from "vitest";
import {
  duelTurningPoint,
  knockoutReviewFocus,
  duelRatingReason,
  duelOutlook,
  roundSummary,
  knockoutFinish,
  knockoutStanding,
} from "./roundSummary";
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

it("explains live duel outcomes only when a draw or win is on the line", () => {
  expect(duelOutlook(0, 1)).toContain("draw");
  expect(duelOutlook(1, 1)).toContain("secures the win");
  expect(duelOutlook(-1, 1)).toContain("opponent misses");
  expect(duelOutlook(-2, 2)).toContain("every remaining question");
  expect(duelOutlook(2, 2)).toContain("One more");
  for (const [gap, left] of [
    [0, 7],
    [1, 2],
    [-2, 1],
    [2, 1],
    [0, 0],
    [-1, 0],
  ])
    expect(duelOutlook(gap, left)).toBe("");
});

it("explains live duel Elo from the original rating gap and outcome", () => {
  expect(duelRatingReason(1000, 1000, 0, 0)).toContain("stayed the same");
  expect(duelRatingReason(1000, 1100, 0, 4)).toContain(
    "100 points higher. A draw beat",
  );
  expect(duelRatingReason(1100, 1000, 0, -4)).toContain(
    "100 points lower. A draw fell short",
  );
  expect(duelRatingReason(1000, 1200, 1, 24)).toContain("larger reward");
  expect(duelRatingReason(1000, 1200, 1, 24)).toBe(
    duelRatingReason(1000, 1200, 7, 24),
  );
  expect(duelRatingReason(1200, 1000, -1, -24)).toContain("costs more");
  expect(duelRatingReason(1000, 1200, -1, -8)).toContain("costs fewer");
});

it("explains zero-point results even when duel ratings differ", () => {
  expect(duelRatingReason(1000, 1001, 0, 0)).toContain(
    "1 point higher. Your draw",
  );
  expect(duelRatingReason(1000, 999, 0, 0)).toContain("rounded to zero Elo");
  expect(duelRatingReason(1800, 1000, 1, 0)).toContain("Your win");
  expect(duelRatingReason(1000, 1800, -1, 0)).toContain("Your loss");
});

it("finds the last lasting lead or equalizer in a duel recap", () => {
  const gain = { correct: true, rivalScored: false },
    loss = { correct: false, rivalScored: true },
    even = { correct: true, rivalScored: true };
  expect(duelTurningPoint([loss, gain, even, gain, gain, loss, even])).toEqual({
    index: 3,
    label: "You took the lead for good",
  });
  expect(duelTurningPoint([gain, loss, even, loss])).toEqual({
    index: 3,
    label: "Opponent took the lead for good",
  });
  expect(duelTurningPoint([gain, loss, even])).toEqual({
    index: 1,
    label: "Opponent tied the game",
  });
  expect(duelTurningPoint([loss, gain])).toEqual({
    index: 1,
    label: "You tied the game",
  });
  expect(duelTurningPoint([even, even])).toBeUndefined();
  expect(duelTurningPoint([gain, miss])).toBeUndefined();
});

it("compares Knockout accuracy across changing group sizes and favors personal misses on ties", () => {
  const wide = { correct: false, questionStats: { correct: 3, total: 8 } };
  const narrow = { correct: true, questionStats: { correct: 1, total: 3 } };
  expect(knockoutReviewFocus([wide, narrow])?.index).toBe(1);
  expect(
    knockoutReviewFocus([
      narrow,
      { correct: false, questionStats: { correct: 2, total: 6 } },
      narrow,
    ])?.index,
  ).toBe(1);
  expect(
    knockoutReviewFocus([
      hit,
      { correct: true, questionStats: { correct: 3, total: 3 } },
    ]),
  ).toBeUndefined();
});
