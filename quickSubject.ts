export function quickSubject(
  decks: { id: string; title: string; levels?: unknown }[],
  preferred: string | undefined,
  recent: { title: string }[],
  latest: { title: string } | undefined,
  favorites: string[],
) {
  const shared = decks.filter((deck) => deck.levels);
  const available = (id: string) => shared.some((deck) => deck.id === id);
  if (preferred && available(preferred)) return preferred;
  // A personal deck at the top of history shouldn't hide the last shared subject.
  for (const match of [...recent, latest]) {
    const deck = shared.find((deck) => deck.title === match?.title);
    if (deck) return deck.id;
  }
  return favorites.find(available) ?? (available("Biology") ? "Biology" : "");
}
