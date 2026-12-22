import { deck, type Card } from "../game";
import { expand, extras } from "../banks";
import { problems, levels, type Level } from "./common";
import { math } from "./commonMath";
import { quantitative } from "./quantitative";

export function buildBank(subject: string, base: Card[]) {
  const series = math[subject] ?? quantitative[subject];
  const initial = [...base, ...expand(extras[subject])].map((card) => ({
    ...card,
    level: "Easy" as Level,
  }));
  return sharedSchema.parse([
    ...initial,
    ...(series ? problems(series, 200 - initial.length) : []),
  ]);
}
import { sharedSchema } from "../game";
export function counts(bank: Card[]) {
  return Object.fromEntries(
    levels.map((l) => [l, bank.filter((q) => q.level === l).length]),
  );
}
