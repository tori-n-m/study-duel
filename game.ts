import { z } from "zod";
import { randomInt } from "node:crypto";
export function elo(r: number, other: number, games: number, result: number) {
  return Math.round(
    (games < 30 ? 32 : 16) * (result - 1 / (1 + 10 ** ((other - r) / 400))),
  );
}
export function hit(answer: number, choice: number, elapsed: number) {
  return elapsed >= 0 && elapsed < 15000 && choice === answer;
}
export function shuffle<T>(items: T[]) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const line = z.string().trim().min(1).max(600);
export const card = z.object({
  prompt: line,
  choices: z.array(line).length(4),
  answer: z.number().int().min(0).max(3),
  why: line,
});
export type Card = z.infer<typeof card>;
export const deck = z
  .array(card)
  .min(7)
  .max(50)
  .refine(
    (a) =>
      new Set(a.map((q) => q.prompt.toLowerCase())).size === a.length &&
      a.every((q) => new Set(q.choices.map((c) => c.toLowerCase())).size === 4),
  );
export function glossary(text: string) {
  const pairs = text
    .trim()
    .split(/\r?\n/)
    .filter((s) => s.trim())
    .map((s) => s.split(/:\s*|\t/, 2).map((x) => x.trim()));
  if (pairs.some(([a, b]) => !a || !b) || pairs.length < 7)
    throw Error("Use at least seven lines of term: definition.");
  return deck.parse(
    pairs.map(([term, def]) => {
      const choices = shuffle([
        term,
        ...shuffle(pairs.map(([a]) => a).filter((x) => x !== term)).slice(0, 3),
      ]);
      return {
        prompt: "Which term fits this definition? " + def,
        choices,
        answer: choices.indexOf(term),
        why: term + " — " + def,
      };
    }),
  );
}
