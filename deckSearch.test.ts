import { expect, test } from "vitest";
import { matchesDeck } from "./deckSearch";

test.each([
  ["American Government", "Poli Sci 101"],
  ["Programming", "Intro to CompSci"],
  ["Statistics", "Introduction to stats-101"],
  ["Anatomy & Physiology", "A&P101"],
  ["Calculus", "  CALC101  "],
])("finds %s using %s", (subject, query) => {
  expect(matchesDeck("Course", subject, query)).toBe(true);
});
test("preserves specific numbers and literal custom deck names", () => {
  expect(matchesDeck("Calculus", "Calculus", "calc 201")).toBe(false);
  expect(matchesDeck("Calculus", "Calculus", "101")).toBe(false);
  expect(matchesDeck("History 101", "Personal", "History 101")).toBe(true);
});
