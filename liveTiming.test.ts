import { it, expect } from "vitest";
import { livePollDelay } from "./liveTiming";
it.each(["waiting", "question"])(
  "refreshes near the %s deadline without slowing ordinary updates",
  (phase) => {
    expect(livePollDelay(phase, 15000)).toBe(900);
    expect(livePollDelay(phase, 220)).toBe(245);
    expect(livePollDelay(phase, 0)).toBe(100);
  },
);
it("waits for review transitions and bounds malformed timer values", () => {
  expect(livePollDelay("review", 4500)).toBe(4525);
  expect(livePollDelay("review", 2100)).toBe(2125);
  expect(livePollDelay("review", -100)).toBe(100);
  expect(livePollDelay("review", NaN)).toBe(900);
});
