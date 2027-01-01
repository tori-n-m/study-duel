import { Swords, ArrowRight, Sun, Users, Settings2 } from "lucide-react";
import { useState } from "react";
export function QuickPlay<
  T extends { id: string; subject: string; levels?: Record<string, number> },
>({
  decks,
  favorites,
  busy,
  last,
  remember,
  live,
  more,
  warmup,
  available,
  signedIn,
}: {
  decks: T[];
  favorites: string[];
  busy: boolean;
  last: string;
  remember: (id: string) => void;
  live: (deck: T, host: boolean) => void;
  more: (deck: T) => void;
  warmup: () => void;
  available: boolean;
  signedIn: boolean;
}) {
  const options = decks
    .filter((d) => d.levels)
    .sort((a, b) => a.subject.localeCompare(b.subject));
  const saved = options.filter((d) => favorites.includes(d.id));
  const others = options.filter((d) => !favorites.includes(d.id));
  const option = (d: T) => (
    <option value={d.id} key={d.id}>
      {d.subject}
    </option>
  );
  const [choice, pick] = useState(last);
  const current =
    options.find((d) => d.id === choice) ??
    options.find((d) => d.id === "Biology") ??
    options[0];
  return (
    <section className="quickPlay" aria-label="Quick play">
      <h2>Quick play</h2>
      <button
        className="sunPlay"
        id="dailyStart"
        disabled={busy}
        onClick={warmup}
      >
        <Sun aria-hidden />
        <span>
          Daily warm-up
          <small>
            7 easy questions · No timer{!signedIn && " · No sign-in"}
          </small>
        </span>
        <ArrowRight aria-hidden />
      </button>
      {available && current && (
        <>
          <label htmlFor="quickSubject">
            Live duel
            <span id="quickRules">
              Casual · No rating change{!signedIn && " · Sign in first"}
            </span>
          </label>
          <select
            id="quickSubject"
            aria-label="Duel subject"
            aria-describedby="quickRules"
            disabled={busy}
            value={current.id}
            onChange={(e) => {
              pick(e.target.value);
              remember(e.target.value);
            }}
          >
            {saved.length ? (
              <>
                <optgroup label="Favorites">{saved.map(option)}</optgroup>
                {others.length > 0 && (
                  <optgroup label="Other subjects">
                    {others.map(option)}
                  </optgroup>
                )}
              </>
            ) : (
              options.map(option)
            )}
          </select>
          <div className="quickActions">
            <button
              id="quickRival"
              aria-description={`Find an opponent for a casual ${current.subject} duel. No rating change.${signedIn ? "" : " Sign in first."}`}
              disabled={busy}
              onClick={() => live(current, false)}
            >
              <Swords size={19} aria-hidden />
              Find a rival
            </button>
            <button
              id="quickFriend"
              aria-description={`Host a casual ${current.subject} duel. No rating change.${signedIn ? "" : " Sign in first."}`}
              disabled={busy}
              onClick={() => live(current, true)}
            >
              <Users size={19} aria-hidden />
              Play a friend
            </button>
          </div>
          <button
            id="quickMore"
            aria-description={`Open game options for ${current.subject}.`}
            className="quickMore"
            disabled={busy}
            onClick={() => {
              remember(current.id);
              more(current);
            }}
          >
            <Settings2 size={17} aria-hidden />
            Ranked, Knockout &amp; practice
          </button>
        </>
      )}
    </section>
  );
}
