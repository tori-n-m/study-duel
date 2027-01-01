import { useMemo, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { downloadResult, shareResult, resultImage, resultText } from "./result";
const privacyKey = "studyDuel.hideResultNames";
const titleKey = "studyDuel.hideResultTitle";
const copyHint = "Select and copy the result below.";
function hidden(key: string) {
  try {
    return sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}
export function ResultDownload({
  name,
  game,
}: {
  name: string;
  game: Parameters<typeof downloadResult>[1];
}) {
  const [hide, setHide] = useState(() => hidden(privacyKey));
  const [hideTitle, setHideTitle] = useState(() => hidden(titleKey));
  const [temporary, setTemporary] = useState(false);
  const [sharing, lock] = useState(false);
  const [message, tell] = useState("");
  const player = hide ? "You" : name;
  const [preview, togglePreview] = useState(false);
  const card = useMemo(
    () => ({
      ...game,
      rival: hide ? "Opponent" : game.rival,
      title: hideTitle ? "Private deck" : game.title,
    }),
    [hide, hideTitle, game],
  );
  const image = useMemo(() => {
    if (!preview) return;
    try {
      return resultImage(player, card);
    } catch {
      return;
    }
  }, [preview, player, card]);
  const summary = resultText(player, card);
  const [textOnly, setTextOnly] = useState(
    typeof navigator.canShare !== "function",
  );
  async function share() {
    lock(true);
    tell("");
    try {
      if (textOnly) await navigator.share({ text: summary });
      else await shareResult(player, card);
    } catch (error) {
      if ((error as Error)?.name === "AbortError") return;
      if (textOnly) tell("Sharing unavailable. Use Copy result text instead.");
      else {
        setTextOnly(true);
        tell(
          "Image sharing unavailable. Share the text instead or download the card to share it manually.",
        );
      }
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
            setTextOnly(true);
            tell("Couldn’t create the image. " + copyHint);
          }
        }}
      >
        <Download size={18} aria-hidden="true" /> Download result card
      </button>
      {typeof navigator.share === "function" && (
        <button
          type="button"
          className="localLink min-h-11"
          disabled={sharing}
          onClick={share}
        >
          <Share2 size={18} aria-hidden="true" />{" "}
          {textOnly ? "Share result text" : "Share result card"}
        </button>
      )}
      <button
        type="button"
        className="localLink min-h-11"
        disabled={sharing}
        onClick={async () => {
          lock(true);
          try {
            await navigator.clipboard.writeText(summary);
            tell("Result copied.");
          } catch {
            tell(copyHint);
          } finally {
            lock(false);
          }
        }}
      >
        Copy result text
      </button>
      <div role="status">{message}</div>
      {message.endsWith(copyHint) && (
        <textarea
          className="w-full"
          readOnly
          autoFocus
          aria-label="Result text"
          value={summary}
          onFocus={(e) => e.target.select()}
        />
      )}
      {[
        { key: privacyKey, label: "Hide player names on card", checked: hide },
        { key: titleKey, label: "Hide deck title on card", checked: hideTitle },
      ].map((option) => (
        <label
          key={option.key}
          className="flex justify-center items-center text-sm gap-2 min-h-11 cursor-pointer"
        >
          <input
            type="checkbox"
            disabled={sharing}
            checked={option.checked}
            aria-describedby="resultPrivacy"
            onChange={(e) => {
              tell("");
              const names = option.key === privacyKey ? e.target.checked : hide;
              const title =
                option.key === titleKey ? e.target.checked : hideTitle;
              setHide(names);
              setHideTitle(title);
              try {
                sessionStorage.setItem(privacyKey, names ? "1" : "0");
                sessionStorage.setItem(titleKey, title ? "1" : "0");
                setTemporary(false);
              } catch {
                setTemporary(true);
              }
            }}
          />
          {option.label}
        </label>
      ))}
      <small id="resultPrivacy" className="block text-center">
        {temporary
          ? "Applies to this result only. Browser storage is unavailable."
          : "Applies to cards, shared and copied text for this tab."}
      </small>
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
              alt={summary}
            />
          ) : (
            <div role="alert">
              Image preview unavailable. Here’s the result text.
              <p className="select-all">{summary}</p>
            </div>
          ))}
      </details>
    </div>
  );
}
