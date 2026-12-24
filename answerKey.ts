import type { KeyboardEvent } from "react";
export function answerKey(event: KeyboardEvent, count: number) {
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.shiftKey ||
    event.nativeEvent.isComposing ||
    !/^[a-d1-4]$/i.test(event.key)
  )
    return;
  const index = "abcd1234".indexOf(event.key.toLowerCase()) % 4;
  if (index >= count) return;
  event.preventDefault();
  return index;
}
