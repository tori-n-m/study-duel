import { expect, it } from "vitest";
import { scoreLine } from "./result";
const game = { title: "Biology", score: 4 };
const live = {
  duel: true,
  casual: true,
  level: "Mixed",
  place: 1,
  tied: false,
  players: 2,
  questions: 7,
};
it("compares live duel scores even for a shutout and keeps the opponent anonymous", () => {
  for (const casual of [true, false])
    expect(
      scoreLine({
        ...game,
        live: { ...live, casual },
        rival: "Guest",
        opponentScore: 0,
      }),
    ).toEqual({ label: "Opponent", separator: "–", value: 0 });
});
it("keeps question totals for practice and early Knockout elimination", () => {
  expect(scoreLine(game)).toEqual({
    label: "Questions",
    separator: "/",
    value: 7,
  });
  expect(
    scoreLine({
      ...game,
      score: 1,
      live: { ...live, duel: false, questions: 4 },
      opponentScore: 2,
    }),
  ).toEqual({ label: "Questions", separator: "/", value: 4 });
});
it("shows ranked duel opponent scores when Elo stays level", () => {
  expect(
    scoreLine({ ...game, delta: 0, rival: "Rival", opponentScore: 4 }),
  ).toEqual({ label: "Rival", separator: "–", value: 4 });
});
