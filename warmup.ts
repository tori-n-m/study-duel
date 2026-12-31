import type { Card } from "./game";
// Use the same seven easy prompts worldwide. This unranked exercise has
// no result submission and draws only from built-in subjects.
export function dailyWarmup(
  subjects: { subject: string; cards: Card[] }[],
  now: number,
) {
  const day = Math.floor(now / 86400000);
  return Array.from({ length: 7 }, (_, i) => {
    const slot = day * 7 + i;
    const { subject, cards: pool } = subjects[slot % subjects.length];
    const card = pool[Math.floor(slot / subjects.length) % pool.length];
    return {
      subject,
      number: i + 1,
      prompt: card.prompt,
      choices: card.choices,
      answer: card.choices[card.answer],
      why: card.why,
      correct: false,
      selected: null,
    };
  });
}
