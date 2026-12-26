import { useEffect, useState } from "react";
const favoriteKey = "studyDuel.favoriteSubjects";
function readFavorites(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(favoriteKey) ?? "[]");
    if (Array.isArray(ids)) return ids.filter((id) => typeof id === "string");
  } catch {}
  return [];
}
export function useFavorites() {
  const [favorites, setFavorites] = useState(readFavorites);
  const [temporaryFavorites, temporary] = useState(false);
  useEffect(() => {
    if (temporaryFavorites) return;
    function sync(event: StorageEvent) {
      if (event.key === favoriteKey || event.key === null)
        setFavorites(readFavorites());
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [temporaryFavorites]);
  function toggleFavorite(id: string) {
    const current = temporaryFavorites ? favorites : readFavorites();
    const next = favorites.includes(id)
      ? current.filter((v) => v !== id)
      : [...new Set([...current, id])];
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
