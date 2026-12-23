import { shuffle, type Card } from "../game";
import type { Level } from "./common";
export function concepts(text: string, total: number): Card[] {
  const rows = text
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim().split("|"));
  if (rows.length !== 36 || rows.some((r) => r.length !== 3))
    throw Error(
      "Expected 36 complete concept triples, got " +
        rows.length +
        " near " +
        rows[0][0],
    );
  const result: Card[] = [];
  for (let i = 0; i < rows.length; i++) {
    const [term, meaning, example] = rows[i];
    const [b, definition, caseB] = rows[(i + 5) % rows.length];
    const [c, defC, caseC] = rows[(i + 11) % rows.length];
    const [d, defD, caseD] = rows[(i + 19) % rows.length];
    const [otherTerm, otherMeaning, otherExample] =
      rows[(i + 25) % rows.length];
    const why = term + " — " + meaning + ". Example: " + example + ".";
    function add(
      level: Level,
      prompt: string,
      options: string[],
      explanation = why,
    ) {
      const choices = shuffle(options);
      result.push({
        level,
        prompt,
        choices,
        answer: choices.indexOf(options[0]),
        why: explanation,
        family: term,
      });
    }
    add("Easy", "Identify the term: " + meaning + ".", [term, b, c, d]);
    add("Medium", "Which example best illustrates " + term + "?", [
      example,
      caseB,
      caseC,
      caseD,
    ]);
    add("Medium", "Which concept fits this clue? " + example + ".", [
      term,
      c,
      d,
      b,
    ]);
    add(
      "Hard",
      "Name both in order: (1) " + meaning + "; (2) " + caseB + ".",
      [term + " / " + b, b + " / " + term, c + " / " + b, term + " / " + d],
      term +
        " — " +
        meaning +
        ". " +
        b +
        " — " +
        definition +
        ", as in " +
        caseB +
        ".",
    );
    add(
      "Hard",
      "Find the mismatched pair: " + [term, b, c, d].sort().join(", ") + ".",
      [
        term + " — " + otherMeaning,
        b + " — " + definition,
        c + " — " + defC,
        d + " — " + defD,
      ],
      term +
        " means " +
        meaning +
        ". For example, " +
        example +
        ". The description belongs to " +
        otherTerm +
        " — " +
        otherMeaning +
        ". For example, " +
        otherExample +
        ".",
    );
  }
  return result.slice(0, total);
}
