import { useEffect, useState, useRef } from "react";
const favoriteKey = "studyDuel.favoriteSubjects";
function readFavorites(): string[] | undefined {
  let raw;
  try {
    raw = localStorage.getItem(favoriteKey);
  } catch {
    return undefined;
  }
  try {
    const ids = JSON.parse(raw ?? "[]");
    if (Array.isArray(ids)) return ids.filter((id) => typeof id === "string");
  } catch {}
  return [];
}
export function useFavorites() {
  const [favorites, setFavorites] = useState(() => readFavorites() ?? []);
  const [temporaryFavorites, temporary] = useState(false);
  const pending = useRef(new Map<string, boolean>());
  useEffect(() => {
    if (temporaryFavorites) return;
    function sync(event: StorageEvent) {
      if (event.key === favoriteKey || event.key === null)
        setFavorites((current) => readFavorites() ?? current);
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [temporaryFavorites]);
  function toggleFavorite(id: string) {
    pending.current.set(id, !favorites.includes(id));
    retryFavorites();
  }
  function retryFavorites() {
    if (!pending.current.size) return;
    // Merge only local edits so recovering storage preserves changes from other tabs.
    const stored = readFavorites();
    const current = new Set(stored ?? favorites);
    for (const [subject, saved] of pending.current) {
      if (saved) current.add(subject);
      else current.delete(subject);
    }
    const next = [...current];
    setFavorites(next);
    if (!stored) return temporary(true);
    try {
      localStorage.setItem(favoriteKey, JSON.stringify(next));
      pending.current.clear();
      temporary(false);
    } catch {
      temporary(true);
    }
  }
  return { favorites, temporaryFavorites, toggleFavorite, retryFavorites };
}
