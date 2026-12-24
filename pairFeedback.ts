// Give feedback on the two independent clues without awarding partial credit.
export function pairFeedback(
  prompt: string,
  answer: string,
  selected?: string | null,
) {
  if (
    !selected ||
    answer === selected ||
    !prompt.startsWith("Name both in order: (1) ") ||
    !prompt.includes("; (2) ")
  )
    return null;
  const correct = answer.split(" / "),
    pick = selected.split(" / ");
  if (correct.length !== 2 || pick.length !== 2 || correct[0] === correct[1])
    return null;
  if (pick[0] === correct[1] && pick[1] === correct[0])
    return "You identified both concepts but reversed their order.";
  if (pick[0] === correct[0])
    return (
      "You matched the first clue. The second points to " + correct[1] + "."
    );
  if (pick[1] === correct[1])
    return (
      "You matched the second clue. The first points to " + correct[0] + "."
    );
  return null;
}
