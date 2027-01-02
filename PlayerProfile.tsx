import { useState, useRef } from "react";
import { Shield, Rocket, Bird, Cat, Orbit, Zap, X, LogOut } from "lucide-react";
import {
  avatarNames,
  type Preferences,
  type SubjectRating,
} from "./preferences";
import { division } from "./divisions";
const icons = { Knight: Shield, Rocket, Bird, Cat, Planet: Orbit, Bolt: Zap };
export function PlayerProfile({
  user,
  preferences,
  automaticSubject,
  ratings,
  openSubject,
  subjects,
  save,
  logout,
  busy,
}: {
  user: { name: string; rating: number; games: number; streak: number };
  preferences?: Preferences;
  automaticSubject?: string;
  openSubject?: (subject: string) => void;
  ratings?: SubjectRating[];
  subjects: string[];
  save: (next: Preferences) => Promise<void>;
  logout: () => void;
  busy: boolean;
}) {
  const [open, display] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const current = preferences ?? { avatar: "Knight", subject: "" };
  const defaultDeck = current.subject || automaticSubject;
  const [draft, set] = useState<Preferences>(current);
  const selectedRating = ratings?.find(
    (row) => row.deck === (draft.subject || automaticSubject),
  );
  const changed =
    draft.avatar !== current.avatar || draft.subject !== current.subject;
  const subjectSelect = useRef<HTMLSelectElement>(null);
  const [saving, lock] = useState(false);
  const [error, warn] = useState("");
  const [order, sort] = useState("Highest Elo");
  const ranked = [...(ratings ?? [])].sort((a, b) => {
    const difference =
      order === "Most played"
        ? b.games - a.games
        : order === "Lowest Elo"
          ? a.rating - b.rating
          : order === "Highest Elo"
            ? b.rating - a.rating
            : 0;
    return difference || a.deck.localeCompare(b.deck);
  });
  const Icon = icons[current.avatar] ?? Shield;
  return (
    <>
      <button
        className="playerChip"
        aria-label={"Player profile for " + user.name}
        aria-haspopup="dialog"
        onClick={() => {
          display(true);
          set(current);
          warn("");
          modal.current?.showModal();
        }}
      >
        <i data-avatar={current.avatar}>
          <Icon size={21} aria-hidden />
        </i>
        <b>{user.name}</b>
      </button>
      <dialog
        ref={modal}
        onClose={() => display(false)}
        className="ratings playerProfile"
        aria-labelledby="myProfileTitle"
        onCancel={(e) => {
          if (saving) e.preventDefault();
        }}
      >
        <div className="rankHeader">
          <button
            type="button"
            aria-label="Close player profile"
            disabled={saving}
            onClick={() => modal.current?.close()}
          >
            <X size={20} />
          </button>
          <small>My profile</small>
          <h2 id="myProfileTitle">{user.name}</h2>
          <div>
            {division(user.rating, user.games).title} · {user.rating} Elo ·{" "}
            {user.games} competitive {user.games === 1 ? "game" : "games"}
          </div>
        </div>
        {open && (
          <form
            className="rankBody"
            onSubmit={async (e) => {
              e.preventDefault();
              if (saving || busy) return;
              lock(true);
              warn("");
              try {
                await save(draft);
                modal.current?.close();
              } catch (err) {
                warn((err as Error).message || "Couldn’t save. Please retry.");
              } finally {
                lock(false);
              }
            }}
          >
            <fieldset disabled={saving}>
              <legend className="font-bold">Your avatar</legend>
              <div className="avatarList">
                {avatarNames.map((name) => {
                  const Art = icons[name];
                  return (
                    <label key={name} title={name}>
                      <input
                        className="sr-only"
                        type="radio"
                        name="avatar"
                        aria-label={name}
                        checked={draft.avatar === name}
                        onChange={() => set({ ...draft, avatar: name })}
                      />
                      <i data-avatar={name}>
                        <Art size={23} aria-hidden />
                      </i>
                    </label>
                  );
                })}
              </div>
              <label htmlFor="favoriteSubject" className="font-bold">
                Quick play subject
              </label>
              <select
                ref={subjectSelect}
                id="favoriteSubject"
                aria-describedby="subjectHelp"
                value={draft.subject}
                onChange={(e) => set({ ...draft, subject: e.target.value })}
              >
                <option value="">Automatic</option>
                {subjects.map((subject) => (
                  <option key={subject}>{subject}</option>
                ))}
              </select>
              <div id="subjectHelp">
                {draft.subject ? (
                  "Your default on every device. Switch anytime."
                ) : (
                  <>
                    Automatic uses your last built-in subject, then a favorite
                    on this browser, then Biology.
                    {automaticSubject && (
                      <strong className="block">
                        Current default · {automaticSubject}
                      </strong>
                    )}
                  </>
                )}
                {selectedRating && (
                  <span className="block" role="status">
                    {selectedRating.rating} subject Elo · {selectedRating.games}{" "}
                    {selectedRating.games === 1 ? "game" : "games"}
                  </span>
                )}
              </div>
            </fieldset>
            {error && <div role="alert">{error}</div>}
            <button className="primary" type="submit" disabled={busy || saving}>
              {saving ? "Saving…" : "Save profile"}
            </button>
            {changed && (
              <button
                type="button"
                className="min-h-11 underline"
                disabled={busy || saving}
                onClick={() => {
                  set(current);
                  warn("");
                  subjectSelect.current?.focus();
                }}
              >
                Undo profile changes
              </button>
            )}
            <details>
              <summary>
                Subject ratings
                {ratings?.length ? " (" + ratings.length + ")" : ""}
              </summary>
              <p>
                Each subject starts at 1,000 Elo. New competitive games on
                built-in decks count here. Overall Elo still determines your
                division.
              </p>
              {ratings?.length === 0 && (
                <>
                  <p>
                    Finish a competitive game to see your first subject rating.
                    Casual games and practice leave Elo unchanged.
                  </p>
                  {openSubject &&
                    defaultDeck &&
                    subjects.includes(defaultDeck) &&
                    !changed && (
                      <button
                        type="button"
                        className="studyCards min-h-11"
                        disabled={busy || saving}
                        onClick={() => {
                          modal.current?.close();
                          openSubject(defaultDeck);
                        }}
                      >
                        Open {defaultDeck} deck
                      </button>
                    )}
                </>
              )}
              {changed && openSubject && (!!ratings?.length || defaultDeck) && (
                <p>Save or undo your changes to open a subject deck.</p>
              )}
              {ranked.length > 1 && (
                <select
                  aria-label="Sort subject ratings"
                  value={order}
                  onChange={(e) => sort(e.target.value)}
                >
                  <option>Highest Elo</option>
                  <option>Lowest Elo</option>
                  <option>Most played</option>
                  <option>Subject A–Z</option>
                </select>
              )}
              {ranked.map((row) => (
                <div key={row.deck} className="subjectStat">
                  {openSubject && subjects.includes(row.deck) && !changed ? (
                    <button
                      type="button"
                      className="font-bold underline min-h-11"
                      aria-label={"Open " + row.deck + " deck"}
                      disabled={busy || saving}
                      onClick={() => {
                        modal.current?.close();
                        openSubject(row.deck);
                      }}
                    >
                      {row.deck}
                    </button>
                  ) : (
                    <strong>{row.deck}</strong>
                  )}
                  <div>
                    {row.rating} Elo · {row.games}{" "}
                    {row.games === 1 ? "game" : "games"}
                  </div>
                </div>
              ))}
            </details>
            <button
              className="profileExit"
              type="button"
              disabled={busy || saving}
              onClick={() => {
                modal.current?.close();
                logout();
              }}
            >
              <LogOut size={17} />
              Sign out
            </button>
          </form>
        )}
      </dialog>
    </>
  );
}
