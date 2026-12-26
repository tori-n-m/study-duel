export function roundSummary(
  items: readonly { correct: boolean; selected: string | null }[],
) {
  let best = 0,
    run = 0,
    wrong = 0,
    timeouts = 0;
  for (const item of items) {
    if (item.correct) {
      best = Math.max(best, ++run);
    } else {
      run = 0;
      if (item.selected === null) timeouts++;
      else wrong++;
    }
  }
  return [
    best === items.length && best > 0
      ? "Perfect round"
      : best >= 2
        ? best + " correct in a row"
        : "",
    wrong ? wrong + " incorrect" : "",
    timeouts ? timeouts + " timed out" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
