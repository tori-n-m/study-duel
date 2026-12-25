import { useState } from "react";
import { Download } from "lucide-react";
import { downloadResult } from "./result";
export function ResultDownload({
  name,
  game,
}: {
  name: string;
  game: Parameters<typeof downloadResult>[1];
}) {
  const [hide, setHide] = useState(false);
  return (
    <div>
      <button
        type="button"
        className={game.live ? "localLink resultDownload" : "download"}
        onClick={() =>
          downloadResult(
            hide ? "You" : name,
            hide ? { ...game, rival: "Opponent" } : game,
          )
        }
      >
        <Download size={18} aria-hidden="true" /> Download result card
      </button>
      <label className="flex justify-center items-center text-sm gap-2 min-h-11 cursor-pointer">
        <input
          type="checkbox"
          checked={hide}
          onChange={(e) => setHide(e.target.checked)}
        />
        Hide player names on card
      </label>
    </div>
  );
}
