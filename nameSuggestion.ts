export function nameSuggestion(value: string, limit: number) {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .trim()
    .replace(/[^A-Za-z0-9_]+/g, "_")
    .slice(0, limit)
    .replace(/^_+|_+$/g, "");
}
