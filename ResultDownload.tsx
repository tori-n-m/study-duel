import { useMemo, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { downloadResult, shareResult, renderResult, scoreLine } from "./result";
export function ResultDownload({
  name,
  game,
}: {
  name: string;
  game: Parameters<typeof downloadResult>[1];
}) {
  const [hide, setHide] = useState(false);
  const [sharing, lock] = useState(false);
  const [message, tell] = useState("");
  const player = hide ? "You" : name;
  const [preview, togglePreview] = useState(false);
  const card = useMemo(
    () => (hide ? { ...game, rival: "Opponent" } : game),
    [hide, game],
  );
  const image = useMemo(() => {
    if (!preview) return;
    try {
      return renderResult(player, card).toDataURL("image/png");
    } catch {
      return;
    }
  }, [preview, player, card]);
  const line = scoreLine(card);
  async function share() {
    lock(true);
    tell("");
    try {
      await shareResult(player, card);
    } catch (error) {
      if ((error as Error).name !== "AbortError")
        tell("Sharing unavailable. Download the card to share it manually.");
    } finally {
      lock(false);
    }
  }
  return (
    <div>
      <button
        type="button"
        className={game.live ? "localLink resultDownload" : "download"}
        onClick={() => {
          tell("");
          try {
            downloadResult(player, card);
          } catch {
            tell(
              "Couldn’t create the image. Try a screenshot of your results.",
            );
          }
        }}
      >
        <Download size={18} aria-hidden="true" /> Download result card
      </button>
      {typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" && (
          <button
            type="button"
            className="localLink min-h-11"
            disabled={sharing}
            onClick={share}
          >
            <Share2 size={18} aria-hidden="true" /> Share result card
          </button>
        )}
      <div role="status">{message}</div>
      <label className="flex justify-center items-center text-sm gap-2 min-h-11 cursor-pointer">
        <input
          type="checkbox"
          disabled={sharing}
          checked={hide}
          onChange={(e) => setHide(e.target.checked)}
        />
        Hide player names on card
      </label>
      <details onToggle={(e) => togglePreview(e.currentTarget.open)}>
        <summary className="cursor-pointer py-2 font-semibold">
          Preview result card
        </summary>
        {preview &&
          (image ? (
            <img
              src={image}
              className="block w-full rounded-xl"
              width={1200}
              height={720}
              alt={
                card.title +
                " · " +
                player +
                " " +
                card.score +
                " · " +
                line.label +
                " " +
                line.value
              }
            />
          ) : (
            <p role="alert">Card preview unavailable.</p>
          ))}
      </details>
    </div>
  );
}
