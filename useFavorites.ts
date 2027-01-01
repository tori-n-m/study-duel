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
  const [favoriteNotice, notify] = useState("");
  const favoriteButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!favoriteNotice || temporaryFavorites) return;
    const timer = window.setTimeout(() => notify(""), 4000);
    return () => window.clearTimeout(timer);
  }, [favoriteNotice, temporaryFavorites]);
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
    notify("");
    persist();
  }
  function retryFavorites() {
    if (persist()) {
      notify("Favorites saved on this browser.");
      favoriteButton.current?.focus();
    } else {
      notify("Still unable to save. Favorites are temporary until you reload.");
    }
  }
  function persist() {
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
      return true;
    } catch {
      temporary(true);
    }
  }
  return {
    favorites,
    temporaryFavorites,
    toggleFavorite,
    retryFavorites,
    favoriteNotice,
    favoriteButton,
  };
}
