import { expect, test } from "vitest";
import { matchesDeck, searchDecks } from "./deckSearch";

test("ranks exact subjects and titles before partial matches without rearranging the library", () => {
  const macro = { id: "Macroeconomics", title: "Growth" };
  const notes = { id: "notes", subject: "Personal", title: "Economics notes" };
  const econ = { id: "Economics", title: "Markets" };
  const decks = [macro, notes, econ];
  expect(searchDecks(decks, " ＥＣＯＮＯＭＩＣＳ ")).toEqual([
    econ,
    notes,
    macro,
  ]);
  expect(searchDecks(decks, "econ")).toEqual([notes, econ, macro]);
  expect(searchDecks(decks, "")).toEqual([macro, notes, econ]);
});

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

test.each(["calclus", "calcluus", "calcuulus", "calcolus"])(
  "finds Calculus despite a typo in %s",
  (query) => {
    expect(matchesDeck("Derivatives", "Calculus", query)).toBe(true);
  },
);
test("keeps course numbers and short codes distinct during typo matching", () => {
  expect(matchesDeck("Course 12345", "Calculus", "12346")).toBe(false);
  expect(matchesDeck("Course", "Programming", "cx")).toBe(false);
  expect(matchesDeck("Course", "Calculus", "calcluus 201")).toBe(false);
  expect(matchesDeck("Course", "Calculus", "calxxlus")).toBe(false);
});

test("keeps microeconomics distinct from macroeconomics", () => {
  expect(matchesDeck("Course", "Economics", "macroeconomics")).toBe(false);
  expect(matchesDeck("Course", "Macroeconomics", "microeconomics")).toBe(false);
  expect(matchesDeck("Course", "Macroeconomics", "micro")).toBe(false);
});

test.each([
  ["Chemistry", "Gen Chem 101"],
  ["Physics", "intro to mechanics"],
  ["Financial Accounting", "ACCTG101"],
  ["American Government", "POLS-101"],
  ["Marketing", "MKT 101"],
  ["Calculus", "math calc 101"],
  ["Literature", "English Lit"],
  ["Anatomy & Physiology", "Human Anatomy"],
  ["Biology", "ＧＥＮＢＩＯ‑１０１"],
  ["Sociology", "Intro to SOC–101"],
  ["Statistics", "Introductory Stats"],
])("finds %s by college catalog shorthand %s", (subject, query) => {
  expect(matchesDeck("Course", subject, query)).toBe(true);
});
test("requires complete course numbers even for literal title matches", () => {
  expect(matchesDeck("History 2010", "Personal", "History 201")).toBe(false);
  expect(matchesDeck("History 2010", "Personal", "201")).toBe(false);
  expect(matchesDeck("History 2010", "Personal", "History 2010")).toBe(true);
});

test("respects explicit course numbers in custom deck names", () => {
  expect(matchesDeck("CS201", "Personal", "CS101")).toBe(false);
  expect(matchesDeck("CS 201", "Personal", "CS101")).toBe(false);
  expect(matchesDeck("CS201", "Personal", "CS 201")).toBe(true);
  expect(matchesDeck("CS 101", "Personal", "CS101")).toBe(true);
  expect(matchesDeck("CS ２０１", "Personal", "CS101")).toBe(false);
  expect(matchesDeck("CS ２０１０", "Personal", "ＣＳ２０１")).toBe(false);
  expect(matchesDeck("CS ２０１", "Personal", "CS-201")).toBe(true);
});
