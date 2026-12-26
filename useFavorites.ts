import { useState } from "react";
export function useFavorites() {
  const favoriteKey = "studyDuel.favoriteSubjects";
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const ids = JSON.parse(localStorage.getItem(favoriteKey) ?? "[]");
      if (Array.isArray(ids)) return ids.filter((id) => typeof id === "string");
    } catch {}
    return [];
  });
  const [temporaryFavorites, temporary] = useState(false);
  function toggleFavorite(id: string) {
    const next = favorites.includes(id)
      ? favorites.filter((v) => v !== id)
      : [...favorites, id];
    setFavorites(next);
    try {
      localStorage.setItem(favoriteKey, JSON.stringify(next));
      temporary(false);
    } catch {
      temporary(true);
    }
  }
  return { favorites, temporaryFavorites, toggleFavorite };
}
