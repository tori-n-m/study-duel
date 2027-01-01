import { test, expect } from "vitest";
import { quickSubject } from "./quickSubject";
const decks = [
  { id: "personal", title: "Lecture notes" },
  { id: "Physics", title: "Motion", levels: {} },
  { id: "Astronomy", title: "Our solar system", levels: {} },
];
test("automatic quick play skips personal decks and unavailable subjects", () => {
  expect(quickSubject(decks, "Physics", [decks[2]], undefined, [])).toBe(
    "Physics",
  );
  expect(quickSubject(decks, "", [decks[0], decks[2]], decks[1], [])).toBe(
    "Astronomy",
  );
  expect(
    quickSubject(decks, "removed", [decks[0]], decks[1], ["Astronomy"]),
  ).toBe("Physics");
  expect(
    quickSubject(decks, undefined, [], undefined, [
      "removed",
      "personal",
      "Astronomy",
    ]),
  ).toBe("Astronomy");
  expect(quickSubject(decks, undefined, [], undefined, [])).toBe("");
  const standard = [...decks, { id: "Biology", title: "Life", levels: {} }];
  expect(quickSubject(standard, "", [], undefined, [])).toBe("Biology");
  expect(quickSubject(standard, "", [], undefined, ["Physics"])).toBe(
    "Physics",
  );
});
