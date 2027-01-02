import { Community } from "./CommunityLibrary";
import { Challenge } from "./Challenge";
import { PlayerProfile } from "./PlayerProfile";
import type { Preferences, SubjectRating } from "./preferences";
import { QuickPlay } from "./QuickPlay";
import { duelRatingReason } from "./roundSummary";
import { useFavorites } from "./useFavorites";
import { quickSubject } from "./quickSubject";
import { answerText, pairFeedback } from "./pairFeedback";
import { answerHelp, answerKey } from "./answerKey";
import { nameSuggestion } from "./nameSuggestion";
import { deckTextKey } from "./deckText";
import { Friends } from "./Friends";
import { PhoneJoin } from "./PhoneJoin";
import { Retry, Review, type ReviewItem } from "./Review";
import { Arena, MatchHelp } from "./ArenaPanel";
const roomCode = new URLSearchParams(location.search).get("room");
import {
  DuelEstimate,
  RatingHistory,
  useHistorySubject,
} from "./RatingHistory";
import { Library, DeckBanner, type LibraryPosition } from "./Library";
import { ResultDownload } from "./ResultDownload";
import { createRoot } from "react-dom/client";
import { Fragment, useEffect, useState, useRef } from "react";
import {
  Star,
  ArrowLeft,
  ArrowDown,
  Shuffle,
  Users,
  Radio,
  Gamepad2,
  BookOpen,
  Infinity as Unlimited,
  Medal,
  CheckCircle2,
  Swords,
  ArrowRight,
  Flame,
  Link2,
  Timer,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "./style.css";
import type { Card } from "./game";
type Listing = {
  levels?: Record<string, number>;
  share?: string;
  id: string;
  title: string;
  count: number;
  subject: string;
  guest?: string;
  host?: string;
};
type Home = {
  preferences?: Preferences;
  subjectRatings?: SubjectRating[];
  hosted?: boolean;
  hosting?: { url: string; fixed: boolean };
  latest?: { code: string; title: string; duel?: number; casual?: number };
  room?: {
    casual?: number;
    level?: string;
    duel?: number;
    code: string;
    title: string;
    active: number;
  };
  user?: { name: string; rating: number; streak: number; games: number };
  ai: boolean;
  decks: Listing[];
  matches: {
    id: string;
    title: string;
    host: string;
    guest: string | null;
    ranked: number;
    untimed: number;
    reviewing?: number;
    level?: string;
    progress: number;
    score: number;
    delta: number | null;
  }[];
};
type Game = {
  practiceDeck?: string;
  level?: string;
  questionLevel?: string;
  review?: ReviewItem[];
  index: number;
  title: string;
  invite: boolean;
  host: string;
  ranked: boolean;
  rival: string;
  remaining: number;
  untimed: boolean;
  prompt: string;
  choices: string[];
  score: number;
  feedback?: { answer: number; why: string; correct: boolean; choice: number };
  delta?: number;
  streak?: number;
  opponentScore?: number;
  rating?: { before: number; after: number; opponent: number };
};
const match = location.hash.slice(1);
const shareToken = match.startsWith("deck/") ? match.slice(5) : null;
const go = (id = "") => {
  location.hash = id;
  location.reload();
};
function returnToDeck(savedDeck: string) {
  history.replaceState({ savedDeck }, "", "/");
  location.reload();
}
async function api(op: string, body = {}) {
  const res = await fetch("/api/" + op, {
    signal:
      (op === "community" ||
        op === "classes" ||
        op === "previewShare" ||
        op === "copyShare" ||
        op === "preferences" ||
        op === "challenge" ||
        op === "warmup" ||
        op === "home" ||
        op === "arena" ||
        op === "phone" ||
        op === "share" ||
        op === "revoke" ||
        op === "ratings" ||
        op === "board" ||
        op === "questions" ||
        op === "join" ||
        op === "answer" ||
        op === "next" ||
        op === "view") &&
      typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(4500)
        : undefined,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const gameRequest = [
    "arena",
    "join",
    "answer",
    "next",
    "view",
    "challenge",
  ].includes(op);
  if (gameRequest && (res.status === 408 || res.status >= 500))
    throw new TypeError("Game server temporarily unavailable.");
  if (res.status === 429)
    throw Error("Too many requests. Try again in a minute.");
  const data = await res.json().catch((error) => {
    // A truncated response does not tell us whether a live action committed.
    if (gameRequest) throw new TypeError("Incomplete game response.");
    throw error;
  });
  if (op === "update" && res.status === 400 && data.sharingChanged) return data;
  if (!res.ok) throw Error(data.error);
  return data;
}
function Board({ deck, name }: { deck: string; name: string }) {
  const [friendsOnly, restrict] = useState(false);
  const [rows, set] = useState<
    {
      player: string;
      wins: number;
      draws: number;
      played: number;
      correct: number;
      points: number;
      place: number;
    }[]
  >();
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const [refreshing, refresh] = useState(false);
  useEffect(() => {
    let active = true;
    api("board", { deck, friendsOnly, expectedName: name })
      .then((data) => {
        if (active) set(data);
      })
      .catch(() => {
        if (active) fail(true);
      })
      .finally(() => {
        if (active) refresh(false);
      });
    return () => {
      active = false;
    };
  }, [deck, attempt, friendsOnly, name]);
  function reloadStandings() {
    if (refreshing) return;
    fail(false);
    refresh(true);
    retry(attempt + 1);
  }
  useEffect(() => {
    if (!failed) return;
    const reconnect = () => {
      if (navigator.onLine && !document.hidden) reloadStandings();
    };
    window.addEventListener("online", reconnect);
    document.addEventListener("visibilitychange", reconnect);
    return () => {
      window.removeEventListener("online", reconnect);
      document.removeEventListener("visibilitychange", reconnect);
    };
  }, [failed, refreshing, attempt]);
  const mine = rows?.find((row) => row.player === name);
  const gap = rows?.length && mine ? rows[0].points - mine.points : 0;
  const sharedFirst = rows?.[1]?.place === 1;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>Deck standings</h2>
        <button
          type="button"
          className="underline py-2 text-sm font-bold"
          disabled={!rows}
          aria-disabled={refreshing || !rows}
          onClick={reloadStandings}
        >
          {refreshing ? "Refreshing…" : "Refresh standings"}
        </button>
      </div>
      <div className="ratingFilters" role="group" aria-label="Standings scope">
        {["All players", "Friends and me"].map((label, i) => (
          <button
            type="button"
            key={label}
            aria-pressed={friendsOnly === !!i}
            onClick={() => {
              if (friendsOnly === !!i) return;
              set(undefined);
              fail(false);
              refresh(false);
              restrict(!!i);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {rows && failed && (
        <p role="alert">
          Couldn’t refresh. Showing the last standings. Try again in a moment.
        </p>
      )}
      {!rows ? (
        failed ? (
          <p role="alert">
            Standings unavailable.{" "}
            <button className="underline" onClick={reloadStandings}>
              Retry standings
            </button>
          </p>
        ) : (
          <p role="status">Loading standings…</p>
        )
      ) : !rows.length ? (
        <p>
          {friendsOnly
            ? "No ranked duels yet for you or your friends on this deck."
            : "Finish the first ranked duel to claim a spot."}
        </p>
      ) : (
        <>
          <p>
            {friendsOnly
              ? "Top 10 among you and your friends"
              : "Top 10 ranked duel players"}{" "}
            · 3 points per win, 1 per draw. Accuracy breaks ties.
          </p>
          {mine && (
            <div className="deckRecord">
              <strong>Your record · #{mine.place}</strong>
              {rows.length > 1 && (
                <span className="font-semibold" role="status">
                  {mine.place === 1
                    ? sharedFirst
                      ? "Tied for first"
                      : "You’re in first place"
                    : gap === 0
                      ? "Level on points · Accuracy decides first place"
                      : gap +
                        (gap === 1 ? " point" : " points") +
                        " behind first place"}
                </span>
              )}
              <span>
                {mine.wins}W · {mine.draws}D ·{" "}
                {mine.played - mine.wins - mine.draws}L · {mine.points} pts ·{" "}
                {Math.round((100 * mine.correct) / (7 * mine.played))}% accuracy
              </span>
            </div>
          )}
          <table
            aria-label="Ranked duel standings"
            className="w-full text-left text-sm"
          >
            <thead>
              <tr>
                {["Player", "Won", "Played", "Accuracy", "Pts"].map((v) => (
                  <th key={v}>{v}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 10).map((r) => (
                <tr
                  key={r.player}
                  data-self={r.player === name}
                  className="border-t border-gray-200"
                >
                  <td className="py-3 max-w-24">
                    <b>#{r.place}</b> {r.player}
                    {r.player === name && " (you)"}
                  </td>
                  <td>{r.wins}</td>
                  <td>{r.played}</td>
                  <td>{Math.round((100 * r.correct) / (7 * r.played))}%</td>
                  <td>
                    <b>{r.points}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
type EditDeck = {
  pins?: string[];
  linked?: boolean;
  publication?: string;
  focusNumber?: number;
  id: string;
  title: string;
  cards: Card[];
  version: string;
};
type QuestionStat = {
  prompt: string;
  attempts: number;
  correct: number;
  difficulty: number;
};
function QuestionStats({
  id,
  edit,
  busy,
}: {
  id: string;
  edit: (number: number, prompt: string) => void;
  busy: boolean;
}) {
  const [rows, setRows] = useState<QuestionStat[]>();
  const [failed, setFailed] = useState(false);
  const [loading, loadingStats] = useState(false);
  const revision = useRef(0);
  async function refreshStats() {
    const request = ++revision.current;
    setFailed(false);
    loadingStats(true);
    try {
      const next = await api("questions", { id });
      if (request === revision.current) setRows(next);
    } catch {
      if (request === revision.current) setFailed(true);
    } finally {
      if (request === revision.current) loadingStats(false);
    }
  }
  const [query, search] = useState("");
  const [filter, choose] = useState("all");
  const [order, sortBy] = useState("deck");
  const searchField = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLOListElement>(null);
  const resetButton = useRef<HTMLButtonElement>(null);
  const flagged = (q: QuestionStat) =>
    q.attempts >= 5 && q.correct * 4 < q.attempts;
  const questions = (rows ?? []).map((q, index) => ({
    ...q,
    number: index + 1,
  }));
  const visible = questions.filter(
    (q) =>
      q.prompt.toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter === "all" ||
        (filter === "missed" && q.correct < q.attempts) ||
        (filter === "review" && flagged(q)) ||
        (filter === "new" && !q.attempts)),
  );
  // Weight each submitted answer equally, even when some cards are newer.
  const attempts = visible.reduce((total, q) => total + q.attempts, 0);
  const correct = visible.reduce((total, q) => total + q.correct, 0);
  const tried = visible.filter((q) => q.attempts > 0).length;
  if (order !== "deck")
    visible.sort((a, b) => {
      if (!a.attempts || !b.attempts)
        return Number(!a.attempts) - Number(!b.attempts);
      if (order === "misses")
        return b.attempts - b.correct - (a.attempts - a.correct);
      if (order === "difficulty") return b.difficulty - a.difficulty;
      return (
        a.correct / a.attempts - b.correct / b.attempts ||
        b.attempts - a.attempts
      );
    });
  return (
    <details
      className="my-4"
      onToggle={(e) => {
        if (e.currentTarget.open) void refreshStats();
        else revision.current++;
      }}
    >
      <summary className="cursor-pointer font-bold">
        Question statistics
      </summary>
      <p>
        Practice and ranked answers across all players. New timeouts don’t count
        as attempts. Difficulty starts at 1000 and rises after misses. Questions
        below 25% accuracy after five attempts are marked for review.
      </p>
      <button
        type="button"
        disabled={loading || busy}
        className="underline font-bold py-3"
        onClick={refreshStats}
      >
        {failed ? "Retry statistics" : "Refresh statistics"}
      </button>
      {loading && <p role="status">Updating question statistics…</p>}
      {failed && (
        <p role="alert">
          Couldn’t update statistics.
          {rows && " Showing the last available results."}
        </p>
      )}
      {rows && (
        <>
          <div className="statFilters">
            <input
              type="search"
              ref={searchField}
              aria-label="Search questions"
              enterKeyHint="search"
              aria-description="Press Enter to focus the first matching question or reset filters. Use arrow keys to move between questions and Escape to return."
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing || e.repeat)
                  return;
                e.preventDefault();
                if (!visible.length) resetButton.current?.focus();
                else
                  results.current
                    ?.querySelector<HTMLButtonElement>("button:enabled")
                    ?.focus();
              }}
              placeholder="Search questions"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Filter questions"
              value={filter}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="all">All questions</option>
              <option value="missed">Missed at least once</option>
              <option value="review">
                Needs review ({questions.filter(flagged).length})
              </option>
              <option value="new">No attempts yet</option>
            </select>
            <select
              aria-label="Sort questions"
              value={order}
              onChange={(e) => sortBy(e.target.value)}
            >
              <option value="deck">Deck order</option>
              <option value="misses">Most misses</option>
              <option value="accuracy">Lowest accuracy</option>
              <option value="difficulty">Hardest first</option>
            </select>
          </div>
          <div className="flex justify-between items-center gap-2 my-2">
            <small role="status">
              <span>
                Showing {visible.length} of {questions.length} questions
              </span>
              {visible.length > 0 && (
                <span className="block mt-1 font-semibold">
                  {attempts
                    ? correct +
                      " of " +
                      attempts +
                      " answers correct (" +
                      Math.round((100 * correct) / attempts) +
                      "%) · " +
                      tried +
                      (tried === 1
                        ? " question attempted"
                        : " questions attempted")
                    : "No answers recorded for these questions."}
                </span>
              )}
            </small>
            {(filter !== "all" || query || order !== "deck") && (
              <button
                type="button"
                ref={resetButton}
                className="underline py-2"
                onClick={() => {
                  search("");
                  choose("all");
                  sortBy("deck");
                  searchField.current?.focus();
                }}
              >
                Reset filters
              </button>
            )}
          </div>
          <ol
            ref={results}
            onKeyDown={(e) => {
              if (
                e.nativeEvent.isComposing ||
                e.altKey ||
                e.ctrlKey ||
                e.metaKey ||
                e.shiftKey
              )
                return;
              const buttons = Array.from(
                e.currentTarget.querySelectorAll<HTMLButtonElement>(
                  "button:enabled",
                ),
              );
              const i = buttons.indexOf(e.target as HTMLButtonElement);
              if (i < 0) return;
              const next = {
                ArrowUp: i - 1,
                ArrowDown: Math.min(i + 1, buttons.length - 1),
                Home: 0,
                End: buttons.length - 1,
                Escape: -1,
              }[e.key];
              if (next === undefined) return;
              e.preventDefault();
              (next < 0 ? searchField.current : buttons[next])?.focus();
            }}
          >
            {visible.map((q) => (
              <li key={q.number} className="border-t border-gray-200 py-3">
                <b id={"statPrompt-" + q.number}>
                  {q.number}. {q.prompt}
                </b>
                <div className="text-sm mt-1">
                  {q.attempts
                    ? q.correct +
                      " / " +
                      q.attempts +
                      " correct · " +
                      Math.round((100 * q.correct) / q.attempts) +
                      "% · Difficulty " +
                      q.difficulty
                    : "No attempts yet"}
                </div>
                {flagged(q) && (
                  <strong className="text-orange-800">
                    Review this question
                  </strong>
                )}
                <button
                  className="block underline font-bold py-2"
                  type="button"
                  disabled={busy || loading || failed}
                  aria-describedby={"statPrompt-" + q.number}
                  onClick={() => edit(q.number, q.prompt)}
                >
                  Edit question {q.number}
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </details>
  );
}
function ShareDeck({ deck, name }: { deck: Listing; name: string }) {
  const checking = useRef(false);
  const [token, set] = useState(deck.share);
  const [pending, busy] = useState(false);
  const [message, status] = useState("");
  const [uncertain, verify] = useState(false);
  const link = useRef<HTMLInputElement>(null);
  const url = location.origin + "/#deck/" + token;
  async function checkLink() {
    try {
      const home: Home = await api("home", { expectedName: name });
      if (home.user?.name !== name) throw Error();
      const current = home.decks.find((d) => d.id === deck.id);
      if (!current) throw Error();
      deck.share = current.share;
      set(current.share);
      verify(false);
      status(current.share ? "Sharing is active." : "No active link.");
    } catch {
      verify(true);
      status("Couldn’t confirm sharing. A link may still be active.");
    }
  }
  useEffect(() => {
    if (!uncertain || pending) return;
    const reconnect = () => {
      if (document.hidden || !navigator.onLine || checking.current) return;
      checking.current = true;
      busy(true);
      void checkLink().finally(() => {
        checking.current = false;
        busy(false);
      });
    };
    window.addEventListener("online", reconnect);
    document.addEventListener("visibilitychange", reconnect);
    return () => {
      window.removeEventListener("online", reconnect);
      document.removeEventListener("visibilitychange", reconnect);
    };
  }, [uncertain, pending, deck.id, name]);
  async function toggle() {
    if (checking.current) return;
    checking.current = true;
    busy(true);
    status("");
    try {
      if (uncertain) {
        await checkLink();
        return;
      }
      const result = await api(token ? "revoke" : "share", {
        id: deck.id,
        expectedName: name,
      });
      deck.share = result.token;
      set(result.token);
      status(result.token ? "Link ready." : "Link revoked.");
    } catch {
      await checkLink();
    } finally {
      checking.current = false;
      busy(false);
    }
  }
  return (
    <details className="my-4">
      <summary className="cursor-pointer font-bold">Share a copy</summary>
      <p>
        Anyone signed in with the link can copy all questions, answers and
        explanations. Editing this deck expires the link. Copies already saved
        stay independent.{" "}
        {location.hostname === "127.0.0.1" || location.hostname === "localhost"
          ? "Local links work only on this computer."
          : ""}
      </p>
      {token && !uncertain && (
        <>
          <input
            ref={link}
            readOnly
            aria-label="Deck link"
            value={url}
            onFocus={(e) => e.target.select()}
          />
          <button
            disabled={pending}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                status("Link copied.");
              } catch {
                link.current?.focus();
                link.current?.select();
                status("Copy the selected link above.");
              }
            }}
          >
            Copy link
          </button>
        </>
      )}
      <button disabled={pending} onClick={toggle}>
        {uncertain
          ? "Check sharing status"
          : token
            ? "Revoke link"
            : "Create deck link"}
      </button>
      <div role="status">{message}</div>
    </details>
  );
}
function ChallengeLink() {
  const url = location.origin + "/#" + match;
  const manualLink = useRef<HTMLInputElement>(null);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  return (
    <div className="challengeLink">
      <p id="challengeScope">
        {local
          ? "This link works only on this computer. For phone play, host a live duel from a shared deck."
          : "Your rival needs a separate account on this server."}
      </p>
      <button
        type="button"
        aria-describedby="challengeScope"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setState("copied");
          } catch {
            setState("manual");
            manualLink.current?.focus();
            manualLink.current?.select();
          }
        }}
      >
        <Link2 aria-hidden="true" />
        Copy challenge link
      </button>
      <div role="status">
        {state === "copied"
          ? "Challenge link copied."
          : state === "manual"
            ? "Copy the selected link below."
            : ""}
      </div>
      {state === "manual" && (
        <input
          ref={manualLink}
          aria-label="Challenge link"
          readOnly
          autoFocus
          value={url}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  );
}
function DeckSample({ cards }: { cards: Card[] }) {
  const [index, move] = useState(0);
  const [picks, answer] = useState<(number | null)[]>([]);
  const correct = picks.filter((pick, i) => pick === cards[i].answer).length;
  const revealed = picks.filter((pick) => pick === null).length;
  const heading = useRef<HTMLHeadingElement>(null);
  const card = cards[index];
  const pick = picks[index];
  return (
    <details
      className="mb-4"
      onToggle={(e) => {
        if (
          e.currentTarget.open &&
          e.currentTarget.querySelector("summary") === document.activeElement
        )
          heading.current?.focus();
      }}
      onKeyDown={(e) => {
        if (
          e.key !== "Escape" ||
          e.nativeEvent.isComposing ||
          !e.currentTarget.open
        )
          return;
        e.preventDefault();
        e.currentTarget.open = false;
        e.currentTarget.querySelector("summary")?.focus();
      }}
    >
      <summary className="cursor-pointer font-bold py-3">
        Try a sample before saving
      </summary>
      <section
        aria-label="Deck sample"
        onKeyDown={(e) => {
          if (pick !== undefined) return;
          const i = answerKey(e, card.choices.length);
          if (i !== undefined) answer([...picks, i]);
        }}
      >
        <small id="sampleKeys">
          Practice only · No score saved
          {pick === undefined && (
            <span className="liveKeys"> · {answerHelp}</span>
          )}
        </small>
        <h3
          aria-describedby="sampleKeys"
          ref={heading}
          tabIndex={-1}
          className="my-3"
        >
          Sample {index + 1} of {cards.length} · {card.prompt}
        </h3>
        {card.choices.map((choice, i) => (
          <button
            type="button"
            key={i}
            className={
              "choice " +
              (pick === undefined
                ? ""
                : i === card.answer
                  ? "right"
                  : i === pick
                    ? "wrong"
                    : "")
            }
            disabled={pick !== undefined}
            aria-keyshortcuts={
              pick === undefined ? "ABCD"[i] + " " + (i + 1) : undefined
            }
            aria-pressed={pick === i}
            onClick={() => answer([...picks, i])}
          >
            <b>{"ABCD"[i]}</b>
            {choice}
          </button>
        ))}
        {pick === undefined && (
          <button
            type="button"
            className="min-h-11 underline"
            onClick={() => answer([...picks, null])}
          >
            Show sample answer
          </button>
        )}
        <div role="status" aria-atomic="true">
          {pick !== undefined && (
            <p>
              <strong>
                {pick === card.answer
                  ? "Correct!"
                  : "Correct answer · " +
                    answerText(card.prompt, card.choices[card.answer])}
              </strong>{" "}
              {pairFeedback(
                card.prompt,
                card.choices[card.answer],
                pick === null ? null : card.choices[pick],
              )}{" "}
              {card.why}
            </p>
          )}
          {picks.length === cards.length && (
            <strong className="block">
              Sample complete · {correct} of {cards.length} correct
              {revealed > 0 && " · " + revealed + " revealed"}
            </strong>
          )}
        </div>
        {pick !== undefined && (
          <button
            type="button"
            autoFocus
            onClick={() => {
              if (index === cards.length - 1) {
                move(0);
                answer([]);
              } else move(index + 1);
              requestAnimationFrame(() => heading.current?.focus());
            }}
          >
            {index === cards.length - 1 ? "Retry sample" : "Next sample"}
          </button>
        )}
      </section>
    </details>
  );
}
function PlayerName({ signup }: { signup: boolean }) {
  const [hint, setHint] = useState("");
  const [suggestion, suggest] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const nameFix = useRef<HTMLButtonElement>(null);
  return (
    <>
      <label htmlFor="playerName">Player name</label>
      <input
        id="playerName"
        autoFocus={!match && !roomCode}
        ref={field}
        required
        name="name"
        aria-describedby="nameRules"
        aria-invalid={!!hint}
        maxLength={20}
        pattern="[A-Za-z0-9_]{3,20}"
        placeholder="Player name"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="next"
        onKeyDown={(e) => {
          if (
            e.key !== "Enter" ||
            e.nativeEvent.isComposing ||
            e.nativeEvent.keyCode === 229
          )
            return;
          if (nameFix.current) {
            e.preventDefault();
            nameFix.current.focus();
            return;
          }
          const password = e.currentTarget.form?.elements.namedItem("password");
          if (
            password instanceof HTMLInputElement &&
            !password.value &&
            e.currentTarget.validity.valid
          ) {
            e.preventDefault();
            password.focus();
          }
        }}
        onChange={(e) => {
          const value = e.currentTarget.value;
          suggest(/[^A-Za-z0-9_]/.test(value) ? nameSuggestion(value, 20) : "");
          setHint(
            /[^A-Za-z0-9_]/.test(value)
              ? "Use A–Z, numbers or underscores. Spaces aren’t allowed."
              : value && value.length < 3
                ? value.length === 1
                  ? "Add two more characters."
                  : "Add one more character."
                : "",
          );
        }}
      />
      <div
        className={
          hint ? "text-sm text-red-800 mb-2" : "text-sm text-gray-600 mb-2"
        }
        id="nameRules"
        role="status"
      >
        {hint || "Use 3 to 20 letters, numbers or underscores."}
      </div>
      {signup && suggestion.length >= 3 && (
        <button
          ref={nameFix}
          type="button"
          className="block min-h-11 underline"
          onClick={() => {
            if (!field.current) return;
            field.current.value = suggestion;
            suggest("");
            setHint("");
            field.current.focus();
            field.current.select();
          }}
        >
          Use {suggestion}
        </button>
      )}
    </>
  );
}
function PlayerPassword({ signup, busy }: { signup: boolean; busy: boolean }) {
  const [visible, reveal] = useState(false);
  const [caps, setCaps] = useState(false);
  const [short, setShort] = useState(false);
  function checkCaps(event: React.KeyboardEvent<HTMLInputElement>) {
    setCaps(event.getModifierState("CapsLock"));
  }
  useEffect(() => {
    reveal(false);
  }, [signup, busy]);
  useEffect(() => {
    if (!visible) return;
    function mask() {
      reveal(false);
    }
    function hide() {
      if (document.hidden) mask();
    }
    window.addEventListener("blur", mask);
    window.addEventListener("pagehide", mask);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("blur", mask);
      window.removeEventListener("pagehide", mask);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [visible]);
  return (
    <>
      <label htmlFor="playerPassword">Password</label>
      <div
        className="flex items-center gap-2"
        onBlur={(e) => {
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
            reveal(false);
        }}
        onKeyDown={(e) => {
          if (visible && e.key === "Escape" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.stopPropagation();
            reveal(false);
          }
        }}
      >
        <input
          className="min-w-0"
          id="playerPassword"
          enterKeyHint="go"
          required
          maxLength={128}
          name="password"
          type={visible && !busy ? "text" : "password"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          minLength={8}
          onKeyDown={checkCaps}
          onKeyUp={checkCaps}
          onBlur={() => setCaps(false)}
          onChange={(e) =>
            setShort(
              e.currentTarget.value.length > 0 &&
                e.currentTarget.value.length < 8,
            )
          }
          aria-describedby="passwordHint"
          aria-invalid={short || undefined}
          placeholder="Password · 8+ characters"
          aria-label="Password"
          autoComplete={signup ? "new-password" : "current-password"}
        />

        <button
          type="button"
          aria-controls="playerPassword"
          disabled={busy}
          className="min-h-11 min-w-12 items-center font-bold"
          onClick={() => reveal(!visible)}
        >
          {visible ? "Hide" : "Show"}
          <span className="sr-only"> password</span>
        </button>
      </div>
      <small id="passwordHint" role="status" className="block">
        {caps && "Caps Lock is on. "}
        {short && "Use at least 8 characters."}
      </small>
    </>
  );
}
function App() {
  const [challenge, openChallenge] = useState(false);
  const [daily, showDaily] = useState<ReviewItem[]>();
  // Keep a temporary selection through warm-ups and deck setup. A new
  // account or a changed profile default takes precedence.
  const [quickChoice, setQuickChoice] = useState<
    { id: string; player?: string; preferred?: string } | undefined
  >(undefined);
  const [fromQuick, setFromQuick] = useState(false);
  const [quick, confirmQuick] = useState<{ deck: Listing; host: boolean }>();
  const [unfinishedOnly, filterRounds] = useState(false);
  const roundsHeading = useRef<HTMLHeadingElement>(null);
  const [shared, preview] = useState<{
    title: string;
    count: number;
    saved?: boolean;
    savedId?: string;
    sample?: Card[];
  }>();
  const [editing, setEditing] = useState<EditDeck>();
  const [home, H] = useState<Home>(),
    [game, G] = useState<Game>(),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [page, P] = useState("home"),
    [signup, S] = useState(true),
    [seconds, T] = useState(15);
  const user = home?.user;
  const quickHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (quick && user && page === "home") quickHeading.current?.focus();
  }, [quick, user?.name, page]);
  const unfinished = home?.matches.filter((m) => m.progress < 7) ?? [];
  const singleRound = unfinished.length === 1 ? unfinished[0] : undefined;
  useEffect(() => {
    // A different tab may have finished the last open round.
    if (!unfinished.length && unfinishedOnly) filterRounds(false);
  }, [unfinished.length, unfinishedOnly]);
  const [roundType, chooseRoundType] = useState("All rounds");
  const recent = home?.matches ?? [];
  const roundLevels = ["Mixed", "Easy", "Medium", "Hard"].filter((level) =>
    recent.some((m) => m.level === level),
  );
  const [recentLevel, setRecentLevel] = useState("");
  const activeLevel =
    roundLevels.length > 1 && roundLevels.includes(recentLevel)
      ? recentLevel
      : "";
  const difficultyPicker = useRef<HTMLSelectElement>(null);
  const allRoundsButton = useRef<HTMLButtonElement>(null);
  const unfinishedToggle = useRef<HTMLInputElement>(null);
  function resetRounds() {
    roundFilter.reset();
    setRecentLevel("");
    chooseRoundType("All rounds");
    filterRounds(false);
  }
  const mixedRounds =
    recent.some((m) => m.ranked) && recent.some((m) => !m.ranked);
  const pool = unfinishedOnly && unfinished.length ? unfinished : recent;
  const byType = (type: string) => (m: (typeof recent)[number]) =>
    !mixedRounds ||
    type === "All rounds" ||
    Boolean(m.ranked) === (type === "Ranked duels");
  const inType = pool.filter(byType(roundType));
  const atLevel = pool.filter((m) => !activeLevel || m.level === activeLevel);
  const roundFilter = useHistorySubject(
    recent,
    "Filter recent rounds by deck",
    atLevel.filter(byType(roundType)),
  );
  const inDeck = (m: (typeof recent)[number]) =>
    !roundFilter.subject || m.title === roundFilter.subject;
  const difficultyOptions = inType.filter(inDeck);
  const activeFilters = [
    unfinishedOnly && unfinished.length > 0 && "Unfinished",
    mixedRounds && roundType !== "All rounds" && roundType,
    roundFilter.subject,
    activeLevel,
  ].filter(Boolean);
  const visibleRounds = difficultyOptions.filter(
    (m) => !activeLevel || m.level === activeLevel,
  );
  const completedRounds = visibleRounds.filter((round) => round.progress === 7);
  const matchingUnfinished = visibleRounds.length - completedRounds.length;
  const correctAnswers = completedRounds.reduce(
    (sum, round) => sum + round.score,
    0,
  );
  const totalQuestions = completedRounds.length * 7;
  const pending = useRef(false);
  const afterLogin = useRef("home");
  const loginOrigin = useRef("#signIn");
  const [loginActivity, setLoginActivity] = useState("");
  async function run(fn: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    B(true);
    E("");
    try {
      await fn();
    } catch (e) {
      E((e as Error).message);
    } finally {
      pending.current = false;
      B(false);
    }
  }
  const [attempted, rememberAttempt] = useState<{
    index: number;
    choice: number;
  }>();
  const needsRoundRead = useRef(false);
  const [checkingJoin, setCheckingJoin] = useState(false);
  async function play(op: string, choice?: number, expectedName = user?.name) {
    const g = await api(op, {
      expectedName,
      id: match,
      index: game?.index,
      choice,
    }).catch(async (error) => {
      if (!game || !["join", "answer", "next"].includes(op)) throw error;
      const interruptedPick =
        op === "answer" &&
        choice !== undefined &&
        choice >= 0 &&
        (error instanceof TypeError || error.name === "TimeoutError");
      if (interruptedPick) rememberAttempt({ index: game.index, choice });
      needsRoundRead.current = true;
      // A lost response or another tab may have advanced the round. Never repeat a write.
      const latest = await api("view", { expectedName, id: match }).catch(
        () => undefined,
      );
      if (
        latest &&
        ((interruptedPick &&
          latest.index === game.index &&
          latest.choices &&
          !latest.invite) ||
          (op === "join" &&
            !latest.invite &&
            latest.ranked &&
            Number.isInteger(latest.index)) ||
          latest.index > game.index ||
          (op === "answer" && latest.index === game.index && latest.feedback))
      )
        return latest;
      if (
        !latest &&
        (error instanceof TypeError || error.name === "TimeoutError")
      ) {
        if (op === "join") {
          setCheckingJoin(true);
          throw Error(
            "Could not confirm duel acceptance. The timer may be running. Check the round to resume.",
          );
        }
        throw Error("Connection lost. Check the round to see what was saved.");
      }
      throw error;
    });
    setCheckingJoin(false);
    needsRoundRead.current = false;
    T(Math.max(0, Math.ceil(g.remaining / 1000)));
    G(g);
    if (g.delta !== undefined) H(await api("home", { expectedName }));
  }
  function loadHome() {
    void run(async () => {
      const h = await api("home");
      H(h);
      const savedId = history.state?.savedDeck;
      if (!match && savedId) {
        history.replaceState(null, "", "/");
        if (
          h.user &&
          h.decks.some(
            (deck: Listing) =>
              deck.id === savedId && deck.subject === "My notes",
          )
        ) {
          rememberPosition({
            group: "My decks",
            query: "",
            id: savedId,
            featured: false,
          });
        }
      }
      if (h.user && shareToken)
        preview(
          await api("previewShare", {
            token: shareToken,
            expectedName: h.user.name,
          }),
        );
      else if (match && h.user) await play("view", undefined, h.user.name);
    });
  }
  useEffect(loadHome, []);
  const recoverRound = !!(
    error &&
    match &&
    user &&
    game &&
    (checkingJoin || (game.index < 7 && !game.invite))
  );
  function checkRound() {
    void run(() => play("view"));
  }
  useEffect(() => {
    if (!recoverRound) return;
    const visible = () => {
      if (!document.hidden && navigator.onLine) checkRound();
    };
    window.addEventListener("online", checkRound);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("online", checkRound);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [recoverRound, game]);
  useEffect(() => {
    if (home || !error) return;
    window.addEventListener("online", loadHome);
    return () => window.removeEventListener("online", loadHome);
  }, [home, error]);
  const roundDeadline = useRef(0);
  useEffect(() => {
    // A failed write may already be saved. Wait for a fresh server view
    // before submitting another answer, including the timeout sentinel.
    if (!game?.choices || game.feedback || game.untimed) return;
    roundDeadline.current = performance.now() + game.remaining;
    const timer = setInterval(() => {
      const left = Math.ceil(
        (roundDeadline.current - performance.now()) / 1000,
      );
      T(Math.max(0, left));
      if (left <= 0 && !pending.current) {
        clearInterval(timer);
        if (!needsRoundRead.current) run(() => play("answer", -1));
      }
    }, 100);
    return () => clearInterval(timer);
  }, [game]);
  // Another tab can answer or advance while this one is hidden or offline.
  // On wake, shorten a stale countdown without disturbing answer focus.
  useEffect(() => {
    if (!match || !game || game.invite || game.index >= 7 || busy || error)
      return;
    let disposed = false;
    let reading = false;
    const syncRound = async () => {
      if (document.hidden || !navigator.onLine || pending.current || reading)
        return;
      reading = true;
      try {
        const latest: Game = await api("view", {
          expectedName: user?.name,
          id: match,
        });
        if (
          disposed ||
          pending.current ||
          latest.invite ||
          latest.rival === user?.name
        )
          return;
        if (
          latest.index === game.index &&
          !latest.feedback &&
          !game.feedback &&
          !game.untimed &&
          Number.isFinite(latest.remaining)
        ) {
          roundDeadline.current = Math.min(
            roundDeadline.current,
            performance.now() + latest.remaining,
          );
        }
        if (
          latest.index > game.index ||
          (latest.index === game.index && !game.feedback && latest.feedback)
        ) {
          T(Math.max(0, Math.ceil(latest.remaining / 1000)));
          G(latest);
          if (latest.delta !== undefined) {
            const updated = await api("home", { expectedName: user?.name });
            if (updated?.user?.name === user?.name && updated) H(updated);
          }
        }
      } catch {
        // A background refresh failure must not interrupt play.
      } finally {
        reading = false;
      }
    };
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) void syncRound();
    };
    window.addEventListener("pageshow", restored);
    window.addEventListener("online", syncRound);
    document.addEventListener("visibilitychange", syncRound);
    return () => {
      disposed = true;
      window.removeEventListener("pageshow", restored);
      window.removeEventListener("online", syncRound);
      document.removeEventListener("visibilitychange", syncRound);
    };
  }, [game, busy, error, user?.name]);
  const waitingForRival =
    game?.ranked && game.index === 7 && game.delta === undefined;
  const [resultStatus, reportResult] = useState("");
  const [checking, check] = useState(false);
  const refreshing = useRef(false);
  async function refreshResult(background = false) {
    if (!waitingForRival || refreshing.current) return;
    refreshing.current = true;
    if (!background) {
      check(true);
      reportResult("");
    }
    try {
      const latest = await api("view", { expectedName: user?.name, id: match });
      if (latest.index !== 7 || !latest.ranked) throw Error();
      G(latest);
      if (latest.delta === undefined) {
        reportResult(
          latest.rival
            ? latest.rival + " is still playing."
            : "Waiting for someone to accept your challenge.",
        );
      } else {
        reportResult("Duel complete.");
        const updated = await api("home", { expectedName: user?.name }).catch(
          () => undefined,
        );
        if (updated?.user?.name === user?.name && updated) H(updated);
      }
    } catch {
      reportResult(
        "Couldn’t check the result. Your review is still here. Try again.",
      );
    } finally {
      refreshing.current = false;
      check(false);
    }
  }
  useEffect(() => {
    if (!waitingForRival) return;
    const refresh = () => {
      if (!document.hidden && navigator.onLine) void refreshResult(true);
    };
    let checks = 0;
    let timer: number;
    const schedule = () => {
      timer = window.setTimeout(
        () => {
          refresh();
          checks++;
          schedule();
        },
        checks < 12 ? 10000 : 30000,
      );
    };
    schedule();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [waitingForRival, match, user?.name]);
  const questionRef = useRef<HTMLHeadingElement>(null);
  const feedbackRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (game?.feedback) feedbackRef.current?.focus();
    else if (game?.choices) questionRef.current?.focus();
  }, [game]);
  const alertRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) alertRef.current?.focus();
  }, [error]);
  const [unconfirmed, checkLobby] = useState(false);
  const recoveredRoom = useRef("");
  const resumeRoom = useRef<HTMLAnchorElement>(null);
  // A lobby can appear at sign-in or when another tab starts a game.
  // Retire the pending confirmation so it can't reappear after the lobby ends.
  useEffect(() => {
    if (!quick || !user || !home?.room || page !== "home") return;
    recoveredRoom.current = home.room.code;
    confirmQuick(undefined);
    setQuickChoice({
      id: quick.deck.id,
      player: user.name,
      preferred: home.preferences?.subject,
    });
  }, [quick, user?.name, home?.room?.code, home?.preferences?.subject, page]);
  useEffect(() => {
    if (!recoveredRoom.current || busy) return;
    if (recoveredRoom.current === home?.room?.code) resumeRoom.current?.focus();
    recoveredRoom.current = "";
  }, [home?.room?.code, busy]);
  useEffect(() => {
    if (!unconfirmed || page !== "home" || !user || busy) return;
    const reconnect = () => {
      if (!document.hidden && navigator.onLine) void run(() => recoverLobby());
    };
    window.addEventListener("online", reconnect);
    document.addEventListener("visibilitychange", reconnect);
    return () => {
      window.removeEventListener("online", reconnect);
      document.removeEventListener("visibilitychange", reconnect);
    };
  }, [unconfirmed, page, user?.name, busy]);
  const lobbyCheck = (
    <div>
      <p id="checkLobbyHelp">
        Check whether you already joined a live game. This won’t create a lobby
        or start a search.
      </p>
      <button
        className="primary"
        disabled={busy}
        aria-describedby="checkLobbyHelp"
        onClick={() => run(() => recoverLobby())}
      >
        {busy ? "Checking lobby…" : "Check existing lobby"}
      </button>
    </div>
  );
  async function recoverLobby(original?: unknown) {
    const latest = await api("home").catch(() => undefined);
    if (latest && latest.user?.name !== user?.name) {
      checkLobby(true);
      throw Error(
        "Player session changed. Reload this page before continuing.",
      );
    }
    if (!latest) {
      checkLobby(true);
      throw Error(
        "Couldn’t confirm your lobby. Check for an existing game before trying again.",
      );
    }
    checkLobby(false);
    if (!latest.room)
      throw (
        original ?? Error("No active lobby found. You can start a new game.")
      );
    H(latest);
    rememberPosition(undefined);
    setFromQuick(false);
    D(undefined);
    recoveredRoom.current = latest.room.code;
    confirmQuick(undefined);
  }
  const [casual, setCasual] = useState(false),
    [duel, setDuel] = useState(false);
  const [level, setLevel] = useState("Mixed");
  const {
    favorites,
    temporaryFavorites,
    toggleFavorite,
    retryFavorites,
    favoriteButton,
    favoriteNotice,
  } = useFavorites();
  const [position, rememberPosition] = useState<LibraryPosition>();
  const libraryFilters = useRef<LibraryPosition>(null);
  const [selected, D] = useState<Listing>();
  useEffect(() => {
    if (
      !user ||
      selected ||
      page !== "home" ||
      match ||
      roomCode ||
      busy ||
      unconfirmed
    )
      return;
    let active = true;
    let reading = false;
    async function refreshLibrary() {
      if (document.hidden || !navigator.onLine || reading || pending.current)
        return;
      reading = true;
      try {
        const latest: Home = await api("home");
        if (active && !pending.current && latest.user?.name === user?.name)
          H(latest);
      } catch {
        // Keep the last successful library and resume links during outages.
      } finally {
        reading = false;
      }
    }
    document.addEventListener("visibilitychange", refreshLibrary);
    window.addEventListener("online", refreshLibrary);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", refreshLibrary);
      window.removeEventListener("online", refreshLibrary);
    };
  }, [user?.name, selected, page, busy, unconfirmed]);
  useEffect(() => {
    if (page === "create" && editing?.focusNumber) {
      const target = document.getElementById(
        "edit-question-" + editing.focusNumber,
      );
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "center" });
      return;
    }
    if (selected || page !== "home") window.scrollTo(0, 0);
    if (selected && page === "home")
      document
        .querySelector<HTMLElement>(".deckPanel .backLink")
        ?.focus({ preventScroll: true });
  }, [selected, page, editing]);
  function openEditor(id: string, number?: number, prompt?: string) {
    void run(async () => {
      const deck: EditDeck = await api("edit", { id });
      if (number && deck.cards[number - 1]?.prompt !== prompt)
        throw Error(
          "The deck changed. Reopen question statistics to refresh the list.",
        );
      setEditing({ ...deck, focusNumber: number });
      P("create");
    });
  }
  const [signedInAs, awaitProfile] = useState("");
  const resumeControl = useRef("");
  useEffect(() => {
    if (busy || !resumeControl.current) return;
    const selector = resumeControl.current;
    resumeControl.current = "";
    if (!selected || page !== "home" || !user) return;
    const button = document.querySelector<HTMLElement>(
      ".deckPanel " + selector,
    );
    button?.focus({ preventScroll: true });
    button?.scrollIntoView({ block: "nearest" });
  }, [busy, page, selected, user]);
  async function finishLogin(name: string) {
    const latest: Home = await api("home").catch(() => {
      throw Error(
        "Signed in, but your player profile couldn’t load. Check your connection.",
      );
    });
    awaitProfile("");
    if (latest.user?.name !== name)
      throw Error("Your session changed. Sign in again.");
    if (selected && !quick && afterLogin.current === "home")
      resumeControl.current = loginOrigin.current;
    H(latest);
    P(afterLogin.current);
    afterLogin.current = "home";
  }
  const auth = signedInAs ? (
    <section className="playerForm">
      <h2>Signed in as {signedInAs}</h2>
      {busy ? (
        <p role="status">Loading your player profile…</p>
      ) : (
        <button
          className="primary"
          onClick={() => run(() => finishLogin(signedInAs))}
        >
          Retry loading profile
        </button>
      )}
    </section>
  ) : (
    <form
      className="playerForm"
      onKeyDown={(e) => {
        if (
          e.key !== "Escape" ||
          e.repeat ||
          e.defaultPrevented ||
          e.nativeEvent.isComposing ||
          busy ||
          match ||
          roomCode
        )
          return;
        e.preventDefault();
        cancelLogin();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.currentTarget));
        run(async () => {
          await api("auth", { ...body, register: signup });
          if (match || roomCode) {
            location.reload();
            return;
          }
          const name = String(body.name).toLowerCase();
          awaitProfile(name);
          await finishLogin(name);
        });
      }}
    >
      <div className="playerBanner">
        <Swords />
        <h2>{signup ? "Create your player" : "Welcome back"}</h2>
      </div>
      <p>
        {match || roomCode
          ? "Sign in or create a player to open your invitation."
          : quick
            ? "Sign in or create a player for your casual " +
              quick.deck.subject +
              " duel."
            : selected && loginActivity
              ? "Sign in to continue. You’ll return to " +
                loginActivity +
                " · " +
                selected.subject +
                (selected.levels ? " · " + level : "") +
                "."
              : "Save your decks, scores and win streak."}
      </p>
      <PlayerName signup={signup} />
      <PlayerPassword signup={signup} busy={busy} />
      <button className="primary" disabled={busy}>
        {signup ? "Create account" : "Sign in"} <ArrowRight />
      </button>
      <button type="button" disabled={busy} onClick={() => S(!signup)}>
        {signup ? "Already playing? Sign in" : "Create an account"}
      </button>
      {!match && !roomCode && (
        <button type="button" disabled={busy} onClick={cancelLogin}>
          Back to play
        </button>
      )}
    </form>
  );
  function launchLive(
    deck: Listing,
    action: string,
    duel: boolean,
    casual: boolean,
    level: string,
  ) {
    if (!user) {
      loginOrigin.current = ".liveMode." + action;
      setLoginActivity(
        (action === "random" ? "Random battle" : "Host game") +
          " · " +
          (casual ? "Casual" : "Competitive") +
          (duel ? " duel" : " Knockout"),
      );
      return P("login");
    }
    run(async () => {
      try {
        const { code } = await api("arena", {
          expectedName: user.name,
          action,
          deck: deck.id,
          level,
          duel,
          casual,
        });
        location.href = "/?room=" + code;
      } catch (error) {
        await recoverLobby(error);
      }
    });
  }
  function cancelLogin() {
    // Keep this session's duel choice when returning from confirmation.
    // The account's saved default still applies on the next visit.
    if (quick && user) {
      setQuickChoice({
        id: quick.deck.id,
        player: user.name,
        preferred: home?.preferences?.subject,
      });
    }
    const button = quick
      ? quick.host
        ? "#quickFriend"
        : "#quickRival"
      : loginOrigin.current;
    afterLogin.current = "home";
    S(true);
    confirmQuick(undefined);
    P("home");
    E("");
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(button)?.focus(),
    );
  }
  function quickDuel(deck: Listing, host: boolean) {
    if (!user) {
      rememberPosition(libraryFilters.current ?? undefined);
      confirmQuick({ deck, host });
      P("login");
      return;
    }
    launchLive(deck, host ? "create" : "random", true, true, "Mixed");
  }
  function start(
    d: Listing,
    ranked: boolean,
    untimed = false,
    difficulty = level,
  ) {
    if (!user) {
      loginOrigin.current = ranked
        ? ".mode.ranked"
        : untimed
          ? '[aria-label="Untimed practice"]'
          : '[aria-label="Solo practice"]';
      setLoginActivity(
        ranked ? "Ranked duel" : untimed ? "Untimed practice" : "Solo practice",
      );
      return P("login");
    }
    run(async () =>
      go(
        (
          await api("start", {
            expectedName: user.name,
            deck: d.id,
            ranked,
            untimed,
            level: d.levels ? difficulty : "Mixed",
          })
        ).id,
      ),
    );
  }
  const g = game,
    f = g?.feedback;
  const replayDeck =
    g?.practiceDeck && !g.ranked
      ? home?.decks.find((d) => d.id === g.practiceDeck)
      : undefined;
  const accepting =
    !!g?.choices &&
    !g.invite &&
    g.index < 7 &&
    !f &&
    !recoverRound &&
    !busy &&
    (g.untimed || seconds > 0);
  const previousPick =
    accepting && attempted?.index === g?.index ? attempted?.choice : undefined;
  function exploreSubject(subject: string) {
    if (!home) return;
    const deck = home.decks.find((d) => d.levels && d.subject === subject);
    if (!deck) return;
    showDaily(undefined);
    openChallenge(false);
    rememberPosition({
      group: "All",
      query: "",
      featured: false,
      id: deck.id,
    });
    D(deck);
  }
  const openSubject =
    home &&
    page === "home" &&
    !selected &&
    !daily &&
    !challenge &&
    !quick &&
    !roomCode &&
    !match
      ? exploreSubject
      : undefined;
  function chooseByKey(e: React.KeyboardEvent) {
    if (!accepting || !g?.choices) return;
    const choice = answerKey(e, g.choices.length);
    if (choice !== undefined) void run(() => play("answer", choice));
  }
  return (
    <>
      <header>
        <nav>
          <a href="/" className="logo">
            <Swords />
            Study Duel
          </a>
          <div className="grow" />
          {user ? (
            <>
              {!roomCode && !match && (
                <Friends
                  compact
                  key={user.name}
                  expectedName={user.name}
                  classes={
                    home && openSubject
                      ? {
                          personal: home.decks.filter(
                            (d) => d.subject === "My notes",
                          ),
                          subjects: home.decks
                            .filter((d) => d.levels)
                            .map((d) => d.subject)
                            .sort(),
                          request: (body) =>
                            api("classes", {
                              ...body,
                              expectedName: user.name,
                            }),
                          choose: openSubject,
                        }
                      : undefined
                  }
                />
              )}
              <RatingHistory
                review={go}
                rating={user.rating}
                refresh={async () => {
                  const latest = await api("ratings", {
                    expectedName: user.name,
                  });
                  H((current) =>
                    current === home &&
                    current?.user?.name === latest.user.name &&
                    current
                      ? { ...current, user: latest.user }
                      : current,
                  );
                  return latest;
                }}
              />
              <span>
                <Flame aria-label="Win streak" />
                {user.streak}
              </span>
              <PlayerProfile
                key={user.name}
                user={user}
                preferences={home?.preferences}
                automaticSubject={
                  home &&
                  quickSubject(
                    home.decks,
                    undefined,
                    home.matches,
                    home.latest,
                    favorites,
                  )
                }
                ratings={home?.subjectRatings}
                openSubject={openSubject}
                subjects={
                  home?.decks
                    .filter((d) => d.levels)
                    .map((d) => d.subject)
                    .sort() ?? []
                }
                busy={busy}
                save={async (next) => {
                  const preferences = await api("preferences", {
                    expectedName: user.name,
                    ...next,
                  }).catch(async (error) => {
                    if (!(
                      error instanceof TypeError ||
                      error?.name === "TimeoutError"
                    ))
                      throw error;
                    // The save may have committed even though the reply was lost.
                    const latest: Home = await api("home", {
                      expectedName: user.name,
                    });
                    if (
                      latest.user?.name !== user.name ||
                      latest.preferences?.avatar !== next.avatar ||
                      latest.preferences.subject !== next.subject
                    )
                      throw Error(
                        "Couldn’t confirm your changes. Review your profile and try again.",
                      );
                    return latest.preferences;
                  });
                  H((current) =>
                    current?.user?.name === user.name
                      ? { ...current, preferences }
                      : current,
                  );
                }}
                logout={() =>
                  run(async () => {
                    await api("logout", { expectedName: user.name });
                    go();
                  })
                }
              />
            </>
          ) : (
            <button
              id="signIn"
              onClick={() => {
                if (page !== "login") {
                  if (libraryFilters.current)
                    rememberPosition(libraryFilters.current);
                  loginOrigin.current = "#signIn";
                  setLoginActivity("");
                }
                S(false);
                P("login");
              }}
            >
              Sign in
            </button>
          )}
        </nav>
      </header>
      <main aria-busy={busy}>
        {home?.hosted &&
          !match &&
          !roomCode &&
          page === "home" &&
          !selected &&
          !daily &&
          !challenge &&
          !quick && (
            <p className="mb-4 text-center">
              <a className="font-bold underline" href="/join">
                {user ? "Join by game code" : "Join by game code as a guest"}
              </a>
            </p>
          )}
        {error && (
          <div role="alert" ref={alertRef} tabIndex={-1}>
            {!home ? (
              <>
                Couldn’t load Study Duel. Check your connection.{" "}
                <button onClick={loadHome}>Retry connection</button>
              </>
            ) : (
              <>
                {" "}
                {error}{" "}
                {recoverRound ? (
                  <button onClick={checkRound}>Check round</button>
                ) : (
                  match && (
                    <button onClick={() => location.reload()}>
                      Reload round
                    </button>
                  )
                )}{" "}
                <a href="/">Home</a>
              </>
            )}
          </div>
        )}
        {!home ? (
          !error && <p role="status">Loading Study Duel…</p>
        ) : !user && (match || roomCode || page === "login") ? (
          auth
        ) : roomCode && user ? (
          <Arena
            hosted={home.hosted}
            code={roomCode}
            name={user.name}
            api={api}
            currentGame={async () => {
              const latest: Home = await api("home");
              return latest.user?.name === user.name
                ? latest.room?.code
                : undefined;
            }}
          />
        ) : shared ? (
          <article>
            <small>Shared deck</small>
            <h2>{shared.title}</h2>
            <p>
              {shared.count} questions ·{" "}
              {shared.saved
                ? "You already have this deck in your library."
                : "Save an independent copy to edit and practice."}
            </p>
            {!!shared.sample?.length && <DeckSample cards={shared.sample} />}
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  let savedId = shared.savedId;
                  if (!shared.saved) {
                    const body = {
                      token: shareToken,
                      expectedName: user?.name,
                    };
                    try {
                      savedId = (await api("copyShare", body)).id;
                    } catch (error) {
                      const check = await api("previewShare", body).catch(
                        () => undefined,
                      );
                      if (!check?.saved) throw error;
                      savedId = check.savedId;
                    }
                  }
                  if (savedId) returnToDeck(savedId);
                  else go();
                })
              }
            >
              {shared.saved ? "Go to library" : "Save a copy"}
            </button>
            <a href="/"> Cancel</a>
          </article>
        ) : page === "create" ? (
          <Create
            hosted={home.hosted}
            editing={editing}
            ai={home.ai}
            run={run}
            busy={busy}
          />
        ) : g ? (
          <article
            className={
              "gamePanel " + (g.invite || g.index === 7 ? "outcome" : "playing")
            }
          >
            <div className="roundBar">
              <Swords size={20} />
              <strong>{g.title}</strong>
              <small>
                {g.invite || g.ranked ? "Ranked" : "Practice"}
                {g.questionLevel || g.level
                  ? " / " + (g.questionLevel ?? g.level)
                  : ""}
              </small>
            </div>
            {(g.invite || g.index === 7) && (
              <div className="roundMedal">
                {g.invite ? <Swords /> : <Medal />}
              </div>
            )}
            {g.invite ? (
              <>
                <h2>{g.host} challenged you</h2>
                <p id="challengeRules">
                  7 questions · 15 seconds each · Your result affects Elo. The
                  timer starts when you accept.
                </p>
                <button
                  className="primary"
                  disabled={busy || checkingJoin}
                  aria-describedby="challengeRules"
                  onClick={() => run(() => play("join"))}
                >
                  {busy ? "Joining duel…" : "Accept duel"}
                </button>
              </>
            ) : g.index === 7 ? (
              <>
                <h2>
                  {!g.ranked
                    ? "Practice complete"
                    : g.delta === undefined
                      ? "Waiting for your rival"
                      : g.score === g.opponentScore
                        ? "Draw"
                        : g.score > g.opponentScore!
                          ? "Victory!"
                          : "Defeat"}
                </h2>
                <h1>{g.score} / 7</h1>
                {(!g.ranked || g.delta !== undefined) && (
                  <ResultDownload name={user!.name} game={g} />
                )}
                {g.rating && g.opponentScore !== undefined && (
                  <details className="ratingBreakdown">
                    <summary>
                      Your Elo · {g.rating.before} → {g.rating.after}
                    </summary>
                    <p>Opponent rating · {g.rating.opponent} Elo</p>
                    <p>
                      {duelRatingReason(
                        g.rating.before,
                        g.rating.opponent,
                        g.score - g.opponentScore,
                        g.rating.after - g.rating.before,
                      )}
                    </p>
                  </details>
                )}
                {g.delta !== undefined ? (
                  <p>
                    {g.rival} scored {g.opponentScore} / 7 ·{" "}
                    {g.delta >= 0 ? "+" : ""}
                    {g.delta} Elo · {g.streak ?? user?.streak} win streak
                  </p>
                ) : (
                  g.ranked && (
                    <>
                      {!g.rival && <ChallengeLink key={match} />}
                      <small className="block">
                        Results update automatically while this tab is visible.
                      </small>
                      <button
                        disabled={checking}
                        onClick={() => refreshResult()}
                      >
                        {checking ? "Checking result…" : "Refresh result"}
                      </button>
                    </>
                  )
                )}
                <div role="status">{resultStatus}</div>
                {!!g.review?.length && (
                  <Review
                    player={user!.name}
                    items={g.review}
                    score={g.score}
                  />
                )}
                {replayDeck && (
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      start(replayDeck, false, g.untimed, g.level ?? "Mixed")
                    }
                  >
                    Practice again · {g.untimed ? "Untimed" : "Timed"}
                  </button>
                )}
                <button
                  className={replayDeck ? "block min-h-11 mx-auto" : "primary"}
                  disabled={busy}
                  onClick={() => go()}
                >
                  Back to decks
                </button>
              </>
            ) : (
              <>
                <div className="roundStatus">
                  <b>Question {g.index + 1} of 7</b>
                  <span className="points">
                    <CheckCircle2 size={17} />
                    {g.score} correct
                  </span>
                  {g.untimed ? (
                    <span>Untimed</span>
                  ) : (
                    <span
                      role="timer"
                      className={seconds <= 5 ? "urgent" : ""}
                      aria-label={seconds + " seconds remaining"}
                    >
                      <Timer aria-hidden="true" />
                      {seconds}s
                    </span>
                  )}
                </div>
                <span
                  className="sr-only answerWarning"
                  role="status"
                  aria-atomic="true"
                >
                  {accepting && !g.untimed && seconds <= 5
                    ? "Five seconds or less to answer."
                    : ""}
                </span>
                {!g.untimed && (
                  <progress
                    aria-label="Seconds remaining"
                    max={15}
                    value={seconds}
                  />
                )}
                <h2
                  tabIndex={-1}
                  ref={questionRef}
                  onKeyDown={chooseByKey}
                  aria-describedby={accepting ? "answerKeys" : undefined}
                >
                  <span className="sr-only">Item {g.index + 1} of 7. </span>
                  {g.prompt}
                </h2>
                {accepting && (
                  <span id="answerKeys" className="liveKeys">
                    {answerHelp}
                  </span>
                )}
                {previousPick !== undefined && (
                  <p role="alert" className="font-bold text-rose-800">
                    Answer not confirmed. You tried {"ABCD"[previousPick]}.
                    Choose again.
                  </p>
                )}
                {g.choices.map((c, i) => (
                  <button
                    key={i}
                    disabled={!accepting}
                    data-unconfirmed={previousPick === i}
                    aria-description={
                      previousPick === i
                        ? "Previous attempt unconfirmed"
                        : undefined
                    }
                    onKeyDown={chooseByKey}
                    aria-keyshortcuts={
                      accepting ? "ABCD"[i] + " " + (i + 1) : undefined
                    }
                    className={
                      "choice " +
                      (f?.answer === i
                        ? "right"
                        : f?.choice === i
                          ? "wrong"
                          : "")
                    }
                    onClick={() => run(() => play("answer", i))}
                  >
                    <b>{"ABCD"[i]}</b>
                    <span className="choiceText">{c}</span>
                    {f?.answer === i ? (
                      <strong className="ml-auto">Correct</strong>
                    ) : f?.choice === i ? (
                      <strong className="ml-auto">Your pick</strong>
                    ) : null}
                  </button>
                ))}
                {f && (
                  <>
                    <p
                      className={f.correct ? "explanation good" : "explanation"}
                      ref={feedbackRef}
                      tabIndex={-1}
                    >
                      <strong>
                        {f.correct
                          ? "Correct!"
                          : f.choice < 0
                            ? "Time’s up."
                            : "Incorrect."}
                      </strong>{" "}
                      {!f.correct && (
                        <>
                          The answer is{" "}
                          {answerText(g.prompt, g.choices[f.answer])}.{" "}
                        </>
                      )}
                      {pairFeedback(
                        g.prompt,
                        g.choices[f.answer],
                        g.choices[f.choice],
                      )}{" "}
                      {f.why}
                    </p>
                    <button
                      className="primary"
                      disabled={busy || recoverRound}
                      onClick={() => run(() => play("next"))}
                    >
                      {g.index === 6 ? "See result" : "Next question"}
                      <ArrowRight />
                    </button>
                  </>
                )}
              </>
            )}
          </article>
        ) : match ? null : challenge && user ? (
          <article>
            <Challenge
              openSubject={exploreSubject}
              name={user.name}
              request={(data) =>
                api("challenge", { ...data, expectedName: user.name })
              }
              close={() => {
                openChallenge(false);
                requestAnimationFrame(() =>
                  document.getElementById("dailyStart")?.focus(),
                );
              }}
            />
          </article>
        ) : daily ? (
          <article>
            <Retry
              daily
              items={daily}
              openSubject={exploreSubject}
              challenge={
                user
                  ? () => {
                      showDaily(undefined);
                      openChallenge(true);
                    }
                  : undefined
              }
              close={() => {
                showDaily(undefined);
                requestAnimationFrame(() =>
                  document.getElementById("dailyStart")?.focus(),
                );
              }}
            />
          </article>
        ) : quick && user && !home.room ? (
          <article>
            <h2
              ref={quickHeading}
              tabIndex={-1}
              aria-describedby="quickDetails"
            >
              {quick.deck.subject} · Casual duel
            </h2>
            <p id="quickDetails">
              7 mixed questions · 15 seconds each · No rating change
              {!unconfirmed && (
                <span className="block mt-2">
                  {quick.host
                    ? "Create a lobby, then share the six-digit game code with your friend."
                    : "We’ll look for another player studying " +
                      quick.deck.subject +
                      "."}
                </span>
              )}
            </p>
            {unconfirmed ? (
              lobbyCheck
            ) : (
              <button
                className="primary"
                disabled={busy}
                onClick={() => quickDuel(quick.deck, quick.host)}
              >
                {quick.host ? "Create friend lobby" : "Find a rival"}
              </button>
            )}
            <button
              className="block min-h-11"
              disabled={busy}
              onClick={cancelLogin}
            >
              Back to play
            </button>
          </article>
        ) : selected ? (
          <article
            className={selected.levels ? "deckPanel sharedDeck" : "deckPanel"}
          >
            <div className="flex flex-wrap justify-between items-baseline">
              <button
                className="backLink"
                onClick={() => {
                  D(undefined);
                  if (fromQuick) {
                    setFromQuick(false);
                    requestAnimationFrame(() =>
                      document.getElementById("quickMore")?.focus(),
                    );
                  }
                }}
              >
                <ArrowLeft size={17} />
                {fromQuick ? "Back to Quick play" : "Deck library"}
              </button>
              {selected.levels && (
                <button
                  className="backLink min-h-11"
                  ref={favoriteButton}
                  aria-pressed={favorites.includes(selected.id)}
                  onClick={() => toggleFavorite(selected.id)}
                >
                  <Star
                    aria-hidden="true"
                    size={17}
                    fill={
                      favorites.includes(selected.id) ? "currentColor" : "none"
                    }
                  />{" "}
                  Favorite on this browser
                </button>
              )}
            </div>
            {(temporaryFavorites || favoriteNotice) && (
              <small role="status">
                {favoriteNotice ||
                  "Favorites are temporary because browser storage is unavailable."}
                {temporaryFavorites && (
                  <button
                    type="button"
                    className="block min-h-11 underline"
                    onClick={retryFavorites}
                  >
                    Retry saving favorites
                  </button>
                )}
              </small>
            )}
            <DeckBanner deck={selected} />
            {selected.levels &&
              Object.values(selected.levels).every((n) => n >= 7) && (
                <section className="difficulty">
                  <h3>Difficulty</h3>
                  <div
                    className="levels"
                    role="group"
                    aria-label="Round difficulty"
                  >
                    {Object.entries({
                      Mixed: selected.count,
                      ...selected.levels,
                    }).map(([key, n]) => (
                      <button
                        key={key}
                        disabled={busy}
                        aria-pressed={key === level}
                        onClick={() => setLevel(key)}
                      >
                        {key}
                        <small>{n} questions</small>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            <div className="modes">
              {selected.levels && (
                <section className="liveSetup">
                  <div className="liveHeading">
                    <h3>
                      <Radio /> Play live
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        const heading =
                          document.getElementById("ownPaceHeading");
                        heading?.focus({ preventScroll: true });
                        heading?.parentElement?.scrollIntoView({
                          block: "start",
                        });
                      }}
                    >
                      Practice <ArrowDown size={16} aria-hidden />
                    </button>
                  </div>
                  <div className="battleLabels">
                    <span>Format</span>
                    <span>Stakes</span>
                  </div>
                  <div className="battleControls">
                    <div
                      className="battleSwitch"
                      role="group"
                      aria-label="Live format"
                    >
                      {["Knockout", "Live duel"].map((label, i) => (
                        <button
                          key={label}
                          disabled={busy}
                          aria-pressed={duel === !!i}
                          onClick={() => setDuel(!!i)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <div
                      className="battleSwitch"
                      role="group"
                      aria-label="Live stakes"
                    >
                      {["Competitive", "Casual"].map((label, i) => (
                        <button
                          key={label}
                          disabled={busy}
                          aria-pressed={casual === !!i}
                          onClick={() => setCasual(!!i)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p
                    className="ruleLine"
                    role="status"
                    id="liveRules"
                    aria-atomic="true"
                  >
                    <strong className="block">
                      {selected.title} · {level} · 15s per question
                    </strong>
                    {duel
                      ? "Two players. Highest score after seven questions wins."
                      : "2–16 players. Three misses or timeouts knock you out. Up to seven questions."}{" "}
                    {casual
                      ? "Casual · Elo stays the same."
                      : "Competitive · Your result affects Elo."}
                  </p>
                  {unconfirmed
                    ? lobbyCheck
                    : ["create", "random"].map((action) => (
                        <button
                          key={action}
                          className={"mode liveMode " + action}
                          aria-describedby="liveRules"
                          disabled={busy}
                          onClick={() =>
                            launchLive(selected, action, duel, casual, level)
                          }
                        >
                          {action === "random" ? <Shuffle /> : <Users />}
                          <div>
                            {action === "random"
                              ? "Random battle"
                              : duel
                                ? "Host live duel"
                                : "Host Live Knockout"}
                            <small>
                              {action === "random"
                                ? [
                                    casual ? "Casual" : "Competitive",
                                    duel ? "Duel" : "Knockout",
                                    level,
                                  ].join(" · ")
                                : duel
                                  ? "Invite a friend by code or link"
                                  : "Invite friends by code or link"}
                            </small>
                          </div>
                          <ArrowRight />
                        </button>
                      ))}
                  {user && duel && !casual && !unconfirmed && (
                    <div className="col-span-full text-sm">
                      <DuelEstimate user={user} />
                    </div>
                  )}
                  <MatchHelp casual={casual} />
                </section>
              )}
              <section className="ownPace">
                <h3 id="ownPaceHeading" tabIndex={-1}>
                  <Gamepad2 /> Play on your schedule
                </h3>
                {(!selected.levels || !casual) && (
                  <button
                    className="mode ranked"
                    disabled={busy}
                    onClick={() => start(selected, true)}
                  >
                    <Swords />
                    <div>
                      Start ranked duel
                      <small>
                        {selected.levels && level + " · "}
                        {home.hosted
                          ? "Share a link so your rival can play later."
                          : "Your rival plays later. Local links only work on this computer."}
                      </small>
                    </div>
                    <ArrowRight />
                  </button>
                )}
                <button
                  className="mode"
                  aria-label="Solo practice"
                  aria-description={
                    (selected.levels ? level + " · " : "") +
                    "15 seconds per question · No rating change"
                  }
                  disabled={busy}
                  onClick={() => start(selected, false)}
                >
                  <Timer />
                  <div>
                    Solo practice
                    <small>
                      {selected.levels && level + " · "}15s per question
                      &middot; No rating change
                    </small>
                  </div>
                  <ArrowRight />
                </button>
                <button
                  className="mode"
                  aria-label="Untimed practice"
                  aria-description={
                    (selected.levels ? level + " · " : "") +
                    "Take your time · No rating change"
                  }
                  disabled={busy}
                  onClick={() => start(selected, false, true)}
                >
                  <Unlimited />
                  <div>
                    Untimed practice
                    <small>
                      {selected.levels && level + " · "}Take your time &middot;
                      No rating change
                    </small>
                  </div>
                  <ArrowRight />
                </button>
              </section>
            </div>
            {user && selected.subject === "My notes" && (
              <>
                <ShareDeck key={selected.id} deck={selected} name={user.name} />
                <Community
                  key={"community" + selected.id}
                  deck={selected.id}
                  request={(body) =>
                    api("community", { ...body, expectedName: user.name })
                  }
                />
                <QuestionStats
                  key={"stats" + selected.id}
                  id={selected.id}
                  busy={busy}
                  edit={(number, prompt) =>
                    openEditor(selected.id, number, prompt)
                  }
                />
              </>
            )}
            {user && selected.subject === "My notes" && (
              <button disabled={busy} onClick={() => openEditor(selected.id)}>
                Edit deck
              </button>
            )}
            {user && (
              <section className="deckRanks">
                <Board
                  key={JSON.stringify([selected.id, user.name])}
                  deck={selected.id}
                  name={user.name}
                />
              </section>
            )}
          </article>
        ) : (
          <>
            {home.hosting && (
              <div className="hostingBar">
                <Radio size={19} />
                <div>
                  <strong>
                    {home.hosting.fixed
                      ? "Reusable join page"
                      : "Online session"}
                  </strong>
                  <div>{home.hosting.url}</div>
                </div>
                <button
                  onClick={() =>
                    run(async () => {
                      await api("joinSettings", { action: "stop" });
                      H(await api("home"));
                    })
                  }
                >
                  Stop hosting
                </button>
              </div>
            )}
            {unconfirmed && lobbyCheck}
            {home.room && (
              <a
                ref={resumeRoom}
                className="resumeKnockout"
                href={"/?room=" + home.room.code}
              >
                <Swords />
                <span>
                  <strong>Resume {home.room.duel ? "duel" : "Knockout"}</strong>
                  <small>
                    {home.room.title} · {home.room.level} ·{" "}
                    {home.room.casual
                      ? "Casual · No Elo change"
                      : "Competitive · Elo at stake"}{" "}
                    · {home.room.active ? "In progress" : "Waiting in lobby"}
                  </small>
                </span>
                <ArrowRight />
              </a>
            )}
            {!home.room && home.latest && (
              <a className="lastGame" href={"/?room=" + home.latest.code}>
                <BookOpen size={18} />
                Review last {home.latest.casual ? "casual" : "competitive"}{" "}
                {home.latest.duel ? "duel" : "Knockout"} · {home.latest.title}
                <ArrowRight size={18} />
              </a>
            )}
            {!!home.matches.length && (
              <button
                type="button"
                className="lastGame w-full"
                onClick={() => {
                  if (singleRound) return go(singleRound.id);
                  resetRounds();
                  filterRounds(unfinished.length > 0);
                  roundsHeading.current?.focus({ preventScroll: true });
                  roundsHeading.current?.scrollIntoView({ block: "start" });
                }}
              >
                <BookOpen size={18} aria-hidden="true" />
                {singleRound ? (
                  <span className="min-w-0 break-words">
                    Resume{" "}
                    {singleRound.ranked
                      ? "ranked duel"
                      : singleRound.untimed
                        ? "untimed practice"
                        : "timed practice"}{" "}
                    · {singleRound.title}
                    <small className="block">
                      {singleRound.reviewing ? "Feedback" : "Question"}{" "}
                      {singleRound.progress + 1} of 7
                      {singleRound.level && " · " + singleRound.level}
                    </small>
                  </span>
                ) : unfinished.length ? (
                  "Resume unfinished rounds (" + unfinished.length + ")"
                ) : (
                  "View recent rounds"
                )}
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            )}
            <Library
              ref={libraryFilters}
              play={
                <QuickPlay
                  key={home.preferences?.subject ?? ""}
                  decks={home.decks}
                  favorites={favorites}
                  busy={busy}
                  signedIn={!!user}
                  available={!home.room && !unconfirmed}
                  remember={(id) => {
                    setQuickChoice({
                      id,
                      player: user?.name,
                      preferred: home.preferences?.subject,
                    });
                  }}
                  last={
                    quickChoice &&
                    quickChoice.player === user?.name &&
                    quickChoice.preferred === home.preferences?.subject
                      ? quickChoice.id
                      : quickSubject(
                          home.decks,
                          home.preferences?.subject,
                          home.matches,
                          home.latest,
                          favorites,
                        )
                  }
                  warmup={() =>
                    run(async () => {
                      const items = await api("warmup");
                      if (!Array.isArray(items) || items.length !== 7)
                        throw Error(
                          "Daily warm-up unavailable. Try a deck below.",
                        );
                      rememberPosition(libraryFilters.current ?? undefined);
                      showDaily(items);
                    })
                  }
                  live={quickDuel}
                  more={(deck) => {
                    setFromQuick(true);
                    rememberPosition(libraryFilters.current ?? undefined);
                    D(deck);
                  }}
                />
              }
              favorites={favorites}
              decks={home.decks}
              position={position}
              choose={(deck, origin) => {
                rememberPosition(origin);
                D(deck);
              }}
              create={(origin, fromPersonal) => {
                rememberPosition(origin);
                loginOrigin.current = fromPersonal
                  ? "#createPersonalDeck"
                  : ".hero .primary";
                afterLogin.current = "create";
                P(user ? "create" : "login");
              }}
            />
            {user && (
              <Community
                request={(body) =>
                  api("community", { ...body, expectedName: user.name })
                }
              />
            )}
            {!!home.matches.length && (
              <>
                <h2 tabIndex={-1} ref={roundsHeading}>
                  Recent rounds
                </h2>
                {(mixedRounds ||
                  unfinished.length > 0 ||
                  roundFilter.picker ||
                  roundLevels.length > 1) && (
                  <details className="mb-2">
                    <summary className="cursor-pointer font-bold py-3 break-words">
                      Filter rounds
                      {activeFilters.length
                        ? " · " + activeFilters.join(" · ")
                        : ""}
                    </summary>
                    {mixedRounds && (
                      <div
                        role="group"
                        aria-label="Recent round type"
                        className="ratingFilters"
                      >
                        {["All rounds", "Ranked duels", "Practice"].map(
                          (type) => (
                            <button
                              type="button"
                              key={type}
                              ref={
                                type === "All rounds"
                                  ? allRoundsButton
                                  : undefined
                              }
                              aria-pressed={roundType === type}
                              onClick={() => chooseRoundType(type)}
                            >
                              {type} (
                              {
                                atLevel.filter(inDeck).filter(byType(type))
                                  .length
                              }
                              )
                            </button>
                          ),
                        )}
                      </div>
                    )}
                    {unfinished.length > 0 && (
                      <label className="flex gap-2 items-center py-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={unfinishedOnly}
                          ref={unfinishedToggle}
                          onChange={(e) => filterRounds(e.target.checked)}
                        />
                        Unfinished only ({matchingUnfinished})
                      </label>
                    )}
                    {roundFilter.picker}
                    {roundLevels.length > 1 && (
                      <select
                        ref={difficultyPicker}
                        aria-label="Filter recent rounds by difficulty"
                        className="w-full min-w-0 rounded-lg border p-3 mb-2 font-bold"
                        value={activeLevel}
                        onChange={(e) => setRecentLevel(e.target.value)}
                      >
                        <option value="">
                          All difficulties ({difficultyOptions.length})
                        </option>
                        {roundLevels.map((level) => (
                          <option key={level} value={level}>
                            {level} (
                            {
                              difficultyOptions.filter((m) => m.level === level)
                                .length
                            }
                            )
                          </option>
                        ))}
                      </select>
                    )}
                    {roundFilter.clearFilters(
                      resetRounds,
                      activeLevel
                        ? difficultyPicker
                        : mixedRounds && roundType !== "All rounds"
                          ? allRoundsButton
                          : unfinishedOnly && unfinished.length
                            ? unfinishedToggle
                            : undefined,
                    )}
                  </details>
                )}
                {activeFilters.length > 0 && (
                  <small role="status">
                    {visibleRounds.length
                      ? "Showing " +
                        visibleRounds.length +
                        " of " +
                        recent.length +
                        " recent rounds"
                      : roundFilter.subject || activeLevel
                        ? "No rounds match these filters."
                        : "No unfinished rounds here."}
                  </small>
                )}
                {totalQuestions > 0 && (
                  <small
                    className="block py-2"
                    role="status"
                    aria-label="Recent accuracy"
                  >
                    {Math.round((100 * correctAnswers) / totalQuestions)}%
                    accuracy · {correctAnswers} of {totalQuestions} correct
                    across {completedRounds.length} completed{" "}
                    {completedRounds.length === 1 ? "round" : "rounds"}
                  </small>
                )}
                {!visibleRounds.length && (
                  <button
                    type="button"
                    className="block min-h-11 font-bold underline"
                    onClick={() => {
                      resetRounds();
                      roundsHeading.current?.focus();
                    }}
                  >
                    Show all recent rounds
                  </button>
                )}
                {visibleRounds.map((m) => (
                  <button
                    className="choice"
                    key={m.id}
                    onClick={() => go(m.id)}
                  >
                    <div>
                      {m.title}
                      <div className="text-xs text-gray-600">
                        {m.ranked
                          ? m.guest
                            ? "vs " + (m.host === user?.name ? m.guest : m.host)
                            : "Ranked duel"
                          : m.untimed
                            ? "Untimed practice"
                            : "Solo practice"}
                        {m.level && " · " + m.level}
                      </div>
                    </div>
                    <span className="ml-auto text-sm">
                      {m.progress < 7
                        ? (m.reviewing ? "Resume feedback · " : "Resume · ") +
                          (m.progress + 1) +
                          "/7"
                        : m.score +
                          "/7" +
                          (!m.ranked
                            ? " · Review"
                            : m.delta === null
                              ? m.guest
                                ? " · Waiting for rival"
                                : " · Awaiting challenger"
                              : " · " +
                                (m.delta >= 0 ? "+" : "") +
                                m.delta +
                                " Elo")}
                      <ArrowRight />
                    </span>
                  </button>
                ))}
              </>
            )}
          </>
        )}
      </main>
    </>
  );
}
function deckIssues(cards: Card[]) {
  const issues = new Map<number, { i: number; j: number; message: string }>();
  const prompts = new Map<string, number>();
  for (const [i, card] of cards.entries()) {
    const choices = new Map<string, number>();
    const values = [card.prompt, ...card.choices, card.why];
    for (const [j, raw] of values.entries()) {
      const field = [
        "Question text",
        "Choice 1",
        "Choice 2",
        "Choice 3",
        "Choice 4",
        "Explanation",
      ][j];
      const value = raw.trim();
      let message = "";
      if (!value) message = field + " is required.";
      else if (value.length > 600) message = field + " exceeds 600 characters.";
      else if (j < 5) {
        const seen = j === 0 ? prompts : choices;
        const key = deckTextKey(value);
        const other = seen.get(key);
        if (other !== undefined)
          message =
            field +
            " duplicates " +
            (j === 0 ? "question " : "choice ") +
            other +
            ".";
        seen.set(key, j === 0 ? i + 1 : j);
      }
      if (message) {
        issues.set(i, { i, j, message });
        break;
      }
    }
  }
  return issues;
}
function focusDeckIssue({ i, j }: { i: number; j: number }) {
  const group = document
    .getElementById("edit-question-" + (i + 1))
    ?.closest("fieldset");
  const field = group?.querySelectorAll<HTMLElement>(
    "textarea, input:not([type=radio])",
  )[j];
  field?.focus();
  field?.scrollIntoView({ block: "center" });
}
function Create({
  hosted,
  editing,
  ai,
  run,
  busy,
}: {
  hosted?: boolean;
  editing?: EditDeck;
  ai: boolean;
  run: (fn: () => Promise<void>) => void;
  busy: boolean;
}) {
  const [changed, setChanged] =
    useState<Pick<EditDeck, "linked" | "pins" | "publication">>();
  const sharing = changed ?? editing;
  const impact = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (changed) impact.current?.focus();
  }, [changed]);
  const [removed, remember] = useState<{ index: number; card: Card }>();
  const fileInput = useRef<HTMLInputElement>(null);
  const focusNext = useRef<number | "undo" | null>(null);
  const [cards, K] = useState<Card[]>(editing?.cards ?? []),
    [title, L] = useState(editing?.title ?? ""),
    [text, X] = useState(""),
    [auto, A] = useState(false),
    [file, F] = useState<File>();
  useEffect(() => {
    const target = focusNext.current;
    if (target === null) return;
    focusNext.current = null;
    document.getElementById("edit-question-" + target)?.focus();
  }, [cards.length]);
  const [editingSource, showSource] = useState(false);
  const previewHeading = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (editingSource) {
      if (file) fileInput.current?.focus();
      else document.getElementById("deckNotes")?.focus();
    } else if (!editing && cards.length) previewHeading.current?.focus();
  }, [editingSource, !!cards.length]);
  const [validate, showIssues] = useState(false);
  const issues = validate ? deckIssues(cards) : undefined;
  const issue = issues?.values().next().value;
  function validation(i: number, j: number) {
    if (issues?.get(i)?.j === j)
      return { "aria-invalid": true, "aria-describedby": "deckIssue-" + i };
  }
  const undo = removed && (
    <div className="my-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-violet-50 p-3">
      <span role="status">Question {removed.index + 1} removed</span>
      <button
        type="button"
        id="edit-question-undo"
        className="font-bold underline py-2"
        disabled={busy || cards.length >= 50}
        onClick={() => {
          const restored = [...cards];
          restored.splice(removed.index, 0, removed.card);
          focusNext.current = removed.index + 1;
          remember(undefined);
          K(restored);
        }}
      >
        Undo removal
      </button>
    </div>
  );
  return (
    <article>
      <h2>{editing ? "Edit deck" : "New deck"}</h2>
      <input
        aria-label="Deck title"
        placeholder="Deck title"
        maxLength={70}
        value={title}
        onChange={(e) => L(e.target.value)}
      />
      {!cards.length || editingSource ? (
        <>
          <p>
            {auto
              ? "Paste notes or choose a TXT, DOCX, PDF, JPEG or PNG file. The selected file replaces pasted text. Use non-sensitive material only."
              : hosted
                ? "Paste a glossary or upload TXT, CSV or TSV. Use 7 to 50 term and definition pairs. Your deck is saved on the server."
                : "Paste 7–50 term: definition lines or choose a TXT or DOCX glossary. CSV and TSV files need two columns, term and definition. A header is optional. Glossaries stay local."}
          </p>
          {ai && (
            <label>
              <input
                type="checkbox"
                checked={auto}
                disabled={busy}
                onChange={(e) => {
                  A(e.target.checked);
                  F(undefined);
                }}
              />{" "}
              Send notes to Gemini for AI questions
            </label>
          )}
          <textarea
            id="deckNotes"
            aria-label="Study notes"
            disabled={busy || !!file}
            rows={8}
            placeholder={
              auto
                ? "Paste your study notes here"
                : "Orbit: The path of one body around another"
            }
            value={text}
            onChange={(e) => X(e.target.value)}
          />
          <input
            key={String(auto)}
            type="file"
            aria-label="Import notes"
            ref={fileInput}
            disabled={busy}
            aria-describedby="importSource"
            accept={
              auto
                ? ".txt,.pdf,.docx,.png,.jpg,.jpeg"
                : hosted
                  ? ".txt,.csv,.tsv"
                  : ".txt,.csv,.tsv,.docx"
            }
            onChange={(e) => F(e.target.files?.[0])}
          />
          <div id="importSource" role="status" className="break-words text-sm">
            {file && (
              <>
                <strong>
                  {auto ? "Selected for Gemini" : "Local preview"} · {file.name}
                </strong>
                <p>Remove the file to use pasted notes.</p>
              </>
            )}
          </div>
          {file && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                F(undefined);
                if (fileInput.current) {
                  fileInput.current.value = "";
                  fileInput.current.focus();
                }
              }}
            >
              Remove file
            </button>
          )}
          {editingSource && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => run(async () => showSource(false))}
              >
                Back to edited questions
              </button>
              <p id="replacePreview">
                A new preview replaces your {cards.length} questions and any
                edits.
              </p>
            </>
          )}
          <button
            disabled={busy || (!file && !text.trim())}
            aria-describedby={
              editingSource ? "importSource replacePreview" : "importSource"
            }
            className="primary"
            onClick={() =>
              run(async () => {
                if (hosted && file && file.size > 100000)
                  throw Error("Choose a glossary under 100 KB.");
                if (file && file.size > 5000000)
                  throw Error("Choose a file under 5 MB.");
                const format =
                  file?.name.toLowerCase().split(".").pop() ?? "txt";
                const plain = ["txt", "csv", "tsv"].includes(format);
                if (hosted && file && !plain)
                  throw Error("Select a TXT, CSV or TSV glossary.");
                if (file && !auto && !plain && format !== "docx")
                  throw Error("Select a TXT, CSV, TSV or DOCX glossary.");
                const data =
                  file && !plain
                    ? await new Promise<string>((resolve, reject) => {
                        const r = new FileReader();
                        r.onload = () =>
                          resolve(String(r.result).split(",")[1]);
                        r.onerror = reject;
                        r.readAsDataURL(file);
                      })
                    : "";
                K(
                  await api("draft", {
                    format,
                    text: file ? (plain ? await file.text() : "") : text,
                    ai: auto,
                    data,
                    mime: format === "docx" ? "docx" : file?.type,
                  }),
                );
                remember(undefined);
                showIssues(false);
                showSource(false);
              })
            }
          >
            {busy ? "Preparing…" : "Preview questions"}
          </button>
        </>
      ) : (
        <>
          <p tabIndex={-1} ref={previewHeading}>
            Review each question and select the correct answer. Keep at least
            seven.
          </p>
          <select
            id="deck-question-picker"
            className="w-full min-h-11 truncate rounded-lg border p-2"
            aria-label="Jump to a question or deck actions"
            value=""
            onChange={(e) => {
              const problem = issues?.get(Number(e.target.value) - 1);
              if (problem) {
                focusDeckIssue(problem);
                return;
              }
              const target = document.getElementById(
                "edit-question-" + e.target.value,
              );
              target?.focus({ preventScroll: true });
              target?.scrollIntoView({ block: "center" });
            }}
          >
            <option value="" disabled>
              Jump to… ({cards.length} questions)
            </option>
            <option value="actions">Deck actions · Add or save</option>
            {cards.map((card, index) => (
              <option key={index} value={index + 1}>
                {index + 1}. {issues?.has(index) && "Needs attention · "}
                {card.prompt.trim().slice(0, 60) || "Untitled question"}
              </option>
            ))}
          </select>
          {cards.map((c, i) => (
            <Fragment key={i}>
              {removed?.index === i && undo}
              <fieldset>
                <legend className="font-bold">Question {i + 1}</legend>
                {issues?.has(i) && (
                  <p
                    id={"deckIssue-" + i}
                    className="font-bold text-red-800"
                    role={issue?.i === i ? "alert" : undefined}
                  >
                    {issues.get(i)?.message}
                  </p>
                )}
                <textarea
                  id={"edit-question-" + (i + 1)}
                  {...validation(i, 0)}
                  aria-label="Question text"
                  value={c.prompt}
                  onChange={(e) => {
                    c.prompt = e.target.value;
                    K([...cards]);
                  }}
                />
                {c.choices.map((v, j) => (
                  <div className="flex gap-2" key={j}>
                    <label className="flex min-h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
                      <input
                        aria-label={"Mark choice " + (j + 1) + " correct"}
                        aria-description={v.trim() || "Empty choice"}
                        type="radio"
                        name={"q" + i}
                        checked={c.answer === j}
                        onChange={() => {
                          c.answer = j;
                          K([...cards]);
                        }}
                      />
                    </label>
                    <input
                      {...validation(i, j + 1)}
                      className="min-w-0"
                      aria-description={
                        c.answer === j ? "Correct answer" : undefined
                      }
                      aria-label={"Choice " + (j + 1)}
                      value={v}
                      onChange={(e) => {
                        c.choices[j] = e.target.value;
                        K([...cards]);
                      }}
                    />
                  </div>
                ))}
                <textarea
                  {...validation(i, 5)}
                  aria-label="Explanation"
                  value={c.why}
                  onChange={(e) => {
                    c.why = e.target.value;
                    K([...cards]);
                  }}
                />
                <button
                  disabled={busy || cards.length <= 7}
                  onClick={() => {
                    remember({ index: i, card: c });
                    focusNext.current = "undo";
                    K(cards.filter((q) => q !== c));
                  }}
                >
                  Remove
                </button>
              </fieldset>
            </Fragment>
          ))}
          {removed?.index === cards.length && undo}
          <h3
            id="edit-question-actions"
            tabIndex={-1}
            className="font-bold my-3"
          >
            Deck actions
          </h3>
          <button
            type="button"
            className="min-h-11 underline"
            onClick={() => {
              const picker = document.getElementById("deck-question-picker");
              picker?.focus({ preventScroll: true });
              picker?.scrollIntoView({ block: "center" });
            }}
          >
            Back to question list
          </button>
          {issue && issues && (
            <button
              type="button"
              className="block min-h-11 underline"
              onClick={() => focusDeckIssue(issue)}
            >
              {issues.size}{" "}
              {issues.size === 1 ? "question needs" : "questions need"}{" "}
              attention · Go to question {issue.i + 1}
            </button>
          )}
          <button
            disabled={busy || cards.length >= 50}
            onClick={() => {
              if (cards.length === 49) remember(undefined);
              focusNext.current = cards.length + 1;
              K([
                ...cards,
                { prompt: "", choices: ["", "", "", ""], answer: 0, why: "" },
              ]);
            }}
          >
            Add question
          </button>
          {editing ? (
            <button onClick={() => returnToDeck(editing.id)}>Cancel</button>
          ) : (
            <button
              onClick={() => {
                showSource(true);
              }}
            >
              Edit source
            </button>
          )}
          {sharing &&
            (sharing.linked ||
              sharing.publication ||
              !!sharing.pins?.length) && (
              <p
                id="sharingImpact"
                ref={impact}
                tabIndex={-1}
                className="rounded-xl bg-amber-50 p-3 text-amber-950"
              >
                {changed && (
                  <strong className="block">
                    Sharing changed. Your edits are still here. Review the
                    impact before saving again.
                  </strong>
                )}
                Saving changes will{" "}
                {[
                  sharing.publication ? "remove the community listing" : "",
                  sharing.linked ? "revoke the deck link" : "",
                  sharing.pins?.length
                    ? "unpin this deck from " + sharing.pins.join(", ")
                    : "",
                ]
                  .filter(Boolean)
                  .join(" and ")}
                . Saved copies stay independent.
              </p>
            )}
          <button
            aria-describedby={
              sharing &&
              (sharing.linked || sharing.publication || !!sharing.pins?.length)
                ? "sharingImpact"
                : undefined
            }
            disabled={busy || !title.trim()}
            className="primary"
            onClick={() =>
              run(async () => {
                showIssues(true);
                const invalid = deckIssues(cards).values().next().value;
                if (invalid) {
                  focusDeckIssue(invalid);
                  return;
                }
                const result = await api(editing ? "update" : "save", {
                  id: editing?.id,
                  version: editing?.version,
                  pins: sharing?.pins,
                  linked: sharing?.linked,
                  publication: sharing?.publication,
                  title,
                  cards,
                });
                if (result.sharingChanged) {
                  setChanged(result.sharingChanged);
                  return;
                }
                returnToDeck(editing?.id ?? result.id);
              })
            }
          >
            Save deck
          </button>
        </>
      )}
    </article>
  );
}
createRoot(document.getElementById("root")!).render(
  location.pathname === "/join" ? <PhoneJoin /> : <App />,
);
