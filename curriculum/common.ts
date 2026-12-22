import { shuffle, type Card } from "../game";
export type Level = "Easy" | "Medium" | "Hard";
export type Problem = (i: number) => [string, number, string];
export type Series = Record<Level, Problem[]>;
export const levels: Level[] = ["Easy", "Medium", "Hard"];
export function problems(series: Series, count: number): Card[] {
  const output: Card[] = [];
  for (let j = 0; j < count; j++) {
    const level = levels[j % 3],
      group = series[level];
    const n = Math.floor(j / 3),
      index = n % group.length;
    const [prompt, correct, why] = group[index](
      Math.floor(n / group.length) + 1,
    );
    if (!Number.isSafeInteger(correct)) throw Error(prompt);
    const gap = Math.max(1, Math.floor(Math.abs(correct) / 10));
    const choices = shuffle([
      correct,
      ...shuffle([-gap, gap, -2 * gap, 2 * gap, 3 * gap, -3 * gap])
        .slice(0, 3)
        .map((d) => correct + d),
    ]).map(String);
    output.push({
      prompt,
      choices,
      answer: choices.indexOf(String(correct)),
      why,
      level,
      family: level + index,
    });
  }
  return output;
}
