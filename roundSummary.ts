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

export function knockoutFinish(
  question: number,
  survivors: number,
  winners: number,
) {
  const end =
    survivors === 0
      ? "No players survived question " + question + "."
      : survivors === 1
        ? "One player remained after question " + question + "."
        : survivors + " players survived all seven questions.";
  return end + (winners > 1 ? " " + winners + " players tied for first." : "");
}

type KnockoutPlayer = { name: string; out?: number; score: number };

// Once out, only players eliminated on the same question can tie you.
export function knockoutStanding(
  players: readonly KnockoutPlayer[],
  me: KnockoutPlayer,
) {
  let place = 1,
    tied = false;
  for (const player of players) {
    if (player.name === me.name) continue;
    const difference =
      player.out === me.out
        ? player.score - me.score
        : (player.out ?? Infinity) - (me.out ?? Infinity);
    if (difference > 0) place++;
    if (difference === 0) tied = true;
  }
  return { place, tied };
}

export function duelOutlook(gap: number, left: number) {
  if (left <= 0) return "";
  if (left === 1 && gap === 0)
    return "If only one player answers correctly, they win. Otherwise it’s a draw.";
  if (gap === left)
    return left === 1
      ? "A correct answer secures the win."
      : "One more correct answer secures the win.";
  if (-gap === left)
    return left === 1
      ? "You can draw if you answer correctly and your opponent misses."
      : "You can draw if you get every remaining question right and your opponent misses them all.";
  return "";
}

export function duelRatingReason(
  before: number,
  rival: number,
  margin: number,
  delta: number,
) {
  const gap = rival - before;
  const comparison =
    gap === 0
      ? "You had equal ratings."
      : "Your opponent was rated " +
        Math.abs(gap) +
        (Math.abs(gap) === 1 ? " point" : " points") +
        (gap > 0 ? " higher." : " lower.");
  if (delta === 0 && gap !== 0) {
    const outcome = margin === 0 ? "draw" : margin > 0 ? "win" : "loss";
    return (
      comparison +
      " Your " +
      outcome +
      " changed your rating by less than one point, which rounded to zero Elo."
    );
  }
  const reason =
    margin === 0
      ? gap === 0
        ? "An even matchup ended in a draw, so your Elo stayed the same."
        : gap > 0
          ? "A draw beat your expected result."
          : "A draw fell short of your expected result."
      : margin > 0
        ? gap > 0
          ? "Beating a higher-rated player can earn a larger reward."
          : gap < 0
            ? "Winning as the favorite can earn a smaller reward."
            : "You won an evenly matched duel."
        : gap > 0
          ? "Losing to a higher-rated player usually costs fewer points."
          : gap < 0
            ? "Losing as the favorite usually costs more points."
            : "You lost an evenly matched duel.";
  return comparison + " " + reason;
}

// A one-point swing can only change the leader by passing through a tie.
export function duelTurningPoint(
  items: readonly { correct: boolean; rivalScored?: boolean }[],
) {
  let gap = 0,
    index = -1,
    label = "";
  for (const [i, item] of items.entries()) {
    if (item.rivalScored === undefined) return;
    const swing = Number(item.correct) - Number(item.rivalScored);
    if (!swing) continue;
    if (!gap) {
      index = i;
      label =
        swing > 0
          ? "You took the lead for good"
          : "Opponent took the lead for good";
    }
    gap += swing;
    if (!gap) {
      index = i;
      label = swing > 0 ? "You tied the game" : "Opponent tied the game";
    }
  }
  if (index >= 0) return { index, label };
}

// Knockout groups shrink, so compare accuracy rather than raw miss counts.
export function knockoutReviewFocus(
  items: readonly {
    correct: boolean;
    questionStats?: { total: number; correct: number };
  }[],
) {
  let best = 1,
    index = -1;
  for (const [i, item] of items.entries()) {
    const stats = item.questionStats;
    if (!stats || stats.total < 2 || stats.correct === stats.total) continue;
    const accuracy = stats.correct / stats.total;
    if (
      accuracy < best ||
      (accuracy === best && !item.correct && items[index]?.correct)
    ) {
      best = accuracy;
      index = i;
    }
  }
  if (index >= 0) return { index, label: "Lowest group accuracy" };
}
