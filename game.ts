import { parse } from "csv-parse/sync";
import { deckTextKey } from "./deckText";
import { z } from "zod";
import { randomInt } from "node:crypto";
export { elo } from "./elo";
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
  level: z.enum(["Easy", "Medium", "Hard"]).optional(),
  family: z.string().optional(),
});
export type Card = z.infer<typeof card>;
// Save the permutation once per match so both players and reconnects see the same options.
export function shuffleChoices(
  card: Card,
  permute: (indices: number[]) => number[] = shuffle,
): Card {
  const order = permute(card.choices.map((_, i) => i));
  return {
    ...card,
    choices: order.map((i) => card.choices[i]),
    answer: order.indexOf(card.answer),
  };
}
const schema = (max: number) =>
  z
    .array(card)
    .min(7)
    .max(max)
    .refine(
      (a) =>
        new Set(a.map((q) => deckTextKey(q.prompt))).size === a.length &&
        a.every((q) => new Set(q.choices.map(deckTextKey)).size === 4),
    );
export const deck = schema(50),
  sharedSchema = schema(200);
export class ImportError extends Error {}
export function glossary(text: string, format = "txt") {
  if (text.length > 100000)
    throw new ImportError("Use a smaller glossary with up to 50 entries.");
  let pairs: string[][];
  if (format === "csv" || format === "tsv") {
    try {
      pairs = parse(text, {
        delimiter: format === "csv" ? "," : "\t",
        bom: true,
        skip_empty_lines: true,
        trim: true,
        max_record_size: 4096,
        to: 52,
      });
    } catch {
      throw new ImportError(
        "Check the file for unclosed quotes or inconsistent columns. Use two columns per row.",
      );
    }
    if (
      /^term$/i.test(pairs[0]?.[0] ?? "") &&
      /^definition$/i.test(pairs[0]?.[1] ?? "") &&
      pairs[0].length === 2
    )
      pairs.shift();
  } else {
    pairs = text
      .trim()
      .split(/\r?\n/)
      .filter((s) => s.trim())
      .map((s) => {
        const at = s.search(/[:\t]/);
        return at < 0 ? [] : [s.slice(0, at), s.slice(at + 1)];
      });
  }
  if (pairs.length < 7 || pairs.length > 50)
    throw new ImportError(
      "Use 7–50 entries. Found " +
        (pairs.length > 50 ? "more than 50" : pairs.length) +
        ".",
    );
  const terms = new Set<string>(),
    definitions = new Set<string>();
  pairs = pairs.map((pair, i) => {
    const [a, b] = pair.map((v) => v.trim());
    const entry = "Entry " + (i + 1);
    if (pair.length !== 2 || !a || !b)
      throw new ImportError(entry + " needs one term and one definition.");
    if (a.length + b.length > 597 || b.length > 565)
      throw new ImportError(
        entry + " is too long. Shorten the term or definition.",
      );
    if (terms.has(deckTextKey(a)) || definitions.has(deckTextKey(b)))
      throw new ImportError(entry + " repeats a term or definition.");
    terms.add(deckTextKey(a));
    definitions.add(deckTextKey(b));
    return [a, b];
  });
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

// Break ties at random and reserve two slots for the rest of the deck.
// A ranked invitation is created before the opponent is known, so target
// the deck's neutral rating for both players instead of favoring the host.
export function selectRound(
  pool: { card: Card; difficulty: number; seen?: number }[],
  target: number,
) {
  if (pool.length < 7) throw new Error("A round requires seven questions.");
  // Finish the fresh pool before returning to the least recently shown cards.
  const fresh = shuffle(pool.filter((item) => !item.seen)).sort(
    (a, b) => Math.abs(a.difficulty - target) - Math.abs(b.difficulty - target),
  );
  const recycled = pool
    .filter((item) => item.seen)
    .sort((a, b) => a.seen! - b.seen!);
  const selected: typeof fresh = [];
  const mix = ["Easy", "Medium", "Hard", "Medium", "Easy", "Hard", "Medium"];
  // Keep the closest available mix without repeating cards ahead of fresh ones.
  const remaining = [...mix];
  const families = new Map<string, number>();
  const uses = (card: Card) =>
    card.family ? (families.get(card.family) ?? 0) : 0;
  for (let i = 0; i < 7 && fresh.length; i++) {
    if (i === 5) fresh.splice(0, fresh.length, ...shuffle(fresh));
    const slot = remaining.findIndex((level) =>
      fresh.some((q) => q.card.level === level),
    );
    const desired = slot < 0 ? undefined : remaining.splice(slot, 1)[0];
    const fits = (item: (typeof fresh)[number]) =>
      !desired || item.card.level === desired;
    // When every available template has appeared, spread repeats evenly.
    // Keep the existing difficulty order as the tie breaker.
    let at = 0,
      fewest = Infinity;
    for (const [index, candidate] of fresh.entries()) {
      if (!fits(candidate)) continue;
      const count = uses(candidate.card);
      if (count < fewest) {
        at = index;
        fewest = count;
        if (!count) break;
      }
    }
    const [item] = fresh.splice(at, 1);
    selected.push(item);
    if (item.card.family) families.set(item.card.family, fewest + 1);
  }
  // A forced repeat can require several swaps across levels. Move the
  // current owner of a template first, committing only complete paths.
  function replaceTemplate(index: number, visited: Set<number>): boolean {
    if (visited.has(index)) return false;
    visited.add(index);
    const item = selected[index];
    const alternatives = fresh.filter(
      ({ card }) => card.level === item.card.level,
    );
    let replacement = alternatives.find(({ card }) => !uses(card));
    if (!replacement) {
      replacement = alternatives.find(({ card }) => {
        if (uses(card) !== 1) return false;
        const owner = selected.findIndex((q) => q.card.family === card.family);
        return owner >= 0 && replaceTemplate(owner, visited);
      });
    }
    if (!replacement) return false;
    fresh.splice(fresh.indexOf(replacement), 1);
    selected[index] = replacement;
    if (item.card.family) families.set(item.card.family, uses(item.card) - 1);
    if (replacement.card.family) families.set(replacement.card.family, 1);
    return true;
  }
  for (const [index, item] of selected.entries()) {
    if (uses(item.card) > 1) replaceTemplate(index, new Set());
  }
  // If no new family fits, spread unavoidable repeats. Each swap reduces
  // the gap by two without changing the level or using an exposed card.
  for (const [index, item] of selected.entries()) {
    const family = item.card.family;
    const count = uses(item.card);
    if (!family || count < 3) continue;
    let best = -1,
      limit = count - 1;
    for (const [i, { card }] of fresh.entries()) {
      if (card.level !== item.card.level || uses(card) >= limit) continue;
      best = i;
      limit = uses(card);
    }
    if (best < 0) continue;
    const [replacement] = fresh.splice(best, 1, item);
    selected[index] = replacement;
    families.set(family, count - 1);
    if (replacement.card.family)
      families.set(replacement.card.family, limit + 1);
  }
  // Cards shown together can share a timestamp. Break those ties by
  // template usage, without passing over older cards in the same tier.
  function reuse(level?: string) {
    let best = -1;
    for (const [index, item] of recycled.entries()) {
      if (level && item.card.level !== level) continue;
      if (best >= 0 && item.seen !== recycled[best].seen) break;
      if (best < 0 || uses(item.card) < uses(recycled[best].card)) best = index;
      if (!uses(item.card)) break;
    }
    if (best < 0) return;
    const [item] = recycled.splice(best, 1);
    selected.push(item);
    if (item.card.family) families.set(item.card.family, uses(item.card) + 1);
  }
  for (const level of remaining) {
    if (selected.length === 7) break;
    reuse(level);
  }
  while (selected.length < 7 && recycled.length) reuse();
  return shuffle(selected).map((item) => item.card);
}
