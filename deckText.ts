// Compare what players see without rewriting the stored question or answer.
// NFC keeps meaningful distinctions such as x² versus x2.
export function deckTextKey(value: string) {
  return value.trim().replace(/\s+/gu, " ").toLowerCase().normalize("NFC");
}
