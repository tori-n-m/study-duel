import type { KeyboardEvent } from "react";
export const answerHelp =
  "Choose with A–D or 1–4, or use Up and Down and press Enter.";
export function answerKey(event: KeyboardEvent, count: number) {
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.shiftKey ||
    event.nativeEvent.isComposing ||
    event.nativeEvent.keyCode === 229
  )
    return;
  const target = event.target as HTMLElement;
  if (
    target.closest(
      "input, textarea, select, [contenteditable], a, button:not(.choice)",
    )
  )
    return;
  // Arrow navigation previews a choice without committing a timed or daily answer.
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    const button = target.closest<HTMLButtonElement>("button.choice");
    const group = target.matches('[role="group"]')
      ? target
      : (button ?? target).parentElement;
    const choices = group?.querySelectorAll<HTMLButtonElement>(
      ":scope > button.choice:enabled",
    );
    if (!choices || choices.length !== count || !count) return;
    const index = button ? Array.from(choices).indexOf(button) : -1;
    const down = event.key === "ArrowDown";
    event.preventDefault();
    choices[
      index < 0
        ? down
          ? 0
          : count - 1
        : (index + (down ? 1 : -1) + count) % count
    ].focus();
    return;
  }
  if (!/^[a-d1-4]$/i.test(event.key)) return;
  const index = "abcd1234".indexOf(event.key.toLowerCase()) % 4;
  if (index >= count) return;
  event.preventDefault();
  return index;
}
