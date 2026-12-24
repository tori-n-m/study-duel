// Explain common mistakes in paired concepts without awarding partial credit.
export function pairFeedback(
  prompt: string,
  answer: string,
  selected?: string | null,
) {
  if (!selected || answer === selected) return null;
  if (prompt.startsWith("Find the mismatched pair: ")) {
    const [term, meaning] = selected.split(" — ");
    const [wrongTerm, wrongMeaning] = answer.split(" — ");
    if (term && meaning && wrongTerm && wrongMeaning && term !== wrongTerm)
      return (
        "The definition for " +
        term +
        " matches. The mismatched definition is the one beside " +
        wrongTerm +
        "."
      );
    return null;
  }
  if (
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

// A winning choice on a mismatch question is itself a false statement.
export function answerText(prompt: string, answer: string) {
  if (!prompt.startsWith("Find the mismatched pair: ")) return answer;
  const parts = answer.split(" — ");
  if (parts.length !== 2 || !parts.every(Boolean)) return answer;
  return parts[0] + " does not mean “" + parts[1] + "”";
}
