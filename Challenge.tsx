import { answerText, pairFeedback } from "./pairFeedback";
import { answerHelp, answerKey } from "./answerKey";
import { useState, useRef, useEffect } from "react";
import { Flashcards, Retry, type ReviewItem } from "./Review";
type State = {
  day: number;
  index: number;
  subject?: string;
  prompt: string;
  choices: string[];
  score?: number;
  streak?: number;
  items?: ReviewItem[];
  standings?: { name: string; place: number; score: number }[];
};
export function Challenge({
  name,
  openSubject,
  request,
  close,
}: {
  name: string;
  openSubject: (subject: string) => void;
  request: (data: object) => Promise<State>;
  close: () => void;
}) {
  const [progress, set] = useState<State>();
  const [started, begin] = useState(false);
  const round = started ? progress : undefined;
  const checked = useRef(false);
  useEffect(() => {
    if (checked.current) return;
    checked.current = true;
    void load();
  }, []);
  const [notice, tell] = useState("");
  const [error, warn] = useState("");
  const [busy, lock] = useState(false);
  const [practice, study] = useState<"cards" | "retry">();
  const [reviewOpen, showReview] = useState(false);
  const reviewSummary = useRef<HTMLElement>(null);
  const [missedOnly, filter] = useState(false);
  const practiceButton = useRef<HTMLButtonElement>(null);
  const cardsButton = useRef<HTMLButtonElement>(null);
  const returning = useRef<typeof practice>(undefined);
  const missed = round?.items?.filter((item) => !item.correct) ?? [];
  useEffect(() => {
    if (!practice && returning.current) {
      const target =
        returning.current === "cards" ? cardsButton : practiceButton;
      returning.current = undefined;
      target.current?.focus();
    }
  }, [practice]);
  const sync = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (busy) return;
    if (error) sync.current?.focus();
    else heading.current?.focus();
  }, [round, error, busy]);
  const syncing = useRef(false);
  useEffect(() => {
    // A second tab or device can lock answers while this tab is hidden.
    // Leave completed reviews and local practice undisturbed.
    if (busy || practice || (!error && (!progress || progress.items))) return;
    const reconnect = () => {
      if (!document.hidden && navigator.onLine) void load();
    };
    window.addEventListener("online", reconnect);
    document.addEventListener("visibilitychange", reconnect);
    return () => {
      window.removeEventListener("online", reconnect);
      document.removeEventListener("visibilitychange", reconnect);
    };
  }, [error, busy, practice, progress, started]);
  async function load(choice?: number) {
    if (syncing.current) return;
    syncing.current = true;
    lock(true);
    tell("");
    warn("");
    try {
      const result = await request(
        choice === undefined
          ? { action: "view" }
          : {
              action: "answer",
              day: round?.day,
              index: round?.index,
              choice,
            },
      ).catch(async (err) => {
        if (
          choice === undefined ||
          !(
            err instanceof TypeError ||
            err?.name === "TimeoutError" ||
            err?.message ===
              "A new challenge has started. Reopen the challenge."
          )
        )
          throw err;
        // The server may already have locked this pick. Never repeat the write.
        const latest = await request({ action: "view" });
        if (latest.day === round?.day && latest.index === round.index) {
          tell("Your answer wasn’t recorded. Choose again.");
        }
        return latest;
      });
      if (result.day !== progress?.day) {
        if (progress)
          tell(
            "A new daily challenge is ready. Previous answers don’t count toward today’s score.",
          );
        showReview(false);
        filter(false);
      } else if (choice === undefined && progress?.items && result.items) {
        const before = progress.standings?.find((r) => r.name === name);
        const current = result.standings?.find((r) => r.name === name);
        tell(
          !current
            ? "Standings refreshed."
            : before && before.place !== current.place
              ? `Your rank changed from #${before.place} to #${current.place}.`
              : `Standings refreshed. You’re #${current.place} today.`,
        );
      } else if (
        choice === undefined &&
        progress &&
        result.index > progress.index
      ) {
        tell("Progress synced. Your saved answers are already locked.");
      }
      begin(result.index > 0 || (started && progress?.day === result.day));
      set(result);
    } catch {
      warn("Couldn’t confirm your progress. Sync before continuing.");
    } finally {
      syncing.current = false;
      lock(false);
    }
  }
  if (!progress && !error)
    return <p role="status">Checking today’s challenge…</p>;
  const reviewItems = missedOnly ? missed : round?.items;
  if (practice && round?.items && reviewItems) {
    const Activity = practice === "cards" ? Flashcards : Retry;
    return (
      <>
        <p>Practice only. Your daily score of {round?.score}/7 is locked.</p>
        <Activity
          items={
            practice === "cards"
              ? reviewItems
              : missed.length
                ? missed
                : round.items
          }
          close={() => {
            returning.current = practice;
            study(undefined);
          }}
        />
      </>
    );
  }
  const reset = progress && new Date((progress.day + 1) * 86400000);
  const resetTime = reset && (
    <small className="block">
      Next challenge ·{" "}
      <time dateTime={reset.toISOString()}>
        {reset.toLocaleString(undefined, {
          weekday: "short",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          timeZoneName: "short",
        })}
      </time>
    </small>
  );
  return (
    <section
      aria-label="Daily challenge"
      onKeyDown={(e) => {
        if (!round || round.items || busy || error) return;
        const i = answerKey(e, round.choices.length);
        if (i !== undefined) void load(i);
      }}
    >
      <small>Daily challenge · No Elo change</small>
      <h2
        ref={heading}
        tabIndex={-1}
        aria-describedby={
          round && !round.items ? "challengePrompt challengeKeys" : undefined
        }
      >
        {!round
          ? "Challenge your friends"
          : round.items
            ? round.score + " of 7 correct"
            : "Question " + (round.index + 1) + " of 7"}
      </h2>
      {notice && <p role="status">{notice}</p>}
      {!round ? (
        <p>
          Seven medium questions, one attempt per day. Each pick locks
          immediately. Your final score is visible to friends.
          {resetTime}
        </p>
      ) : round.items ? (
        <>
          {round.streak && (
            <p className="mb-3">
              {round.streak === 1
                ? "Day 1 complete. Play the next challenge to build your streak."
                : round.streak + " days in a row!"}
              {resetTime}
            </p>
          )}
          <h3>Friends today</h3>
          <small>
            {round.standings?.length === 1
              ? "Friends appear when they finish all seven questions."
              : "Top five finishers by score and your place. Equal scores share a rank."}
          </small>
          {round.standings?.map((r) => (
            <div className="subjectStat" key={r.name}>
              <strong>
                #{r.place} · {r.name === name ? "You" : r.name}
              </strong>
              {r.score}/7
            </div>
          ))}
          <button
            type="button"
            className="studyCards mt-3"
            ref={practiceButton}
            disabled={busy || !!error}
            onClick={() => study("retry")}
          >
            {missed.length
              ? "Practice missed questions (" + missed.length + ")"
              : "Practice all seven"}
          </button>
          <details
            open={reviewOpen}
            onToggle={(e) => showReview(e.currentTarget.open)}
          >
            <summary
              ref={reviewSummary}
              className="cursor-pointer py-3 font-bold"
            >
              Review answers
            </summary>
            {missed.length > 0 && missed.length < round.items.length && (
              <label className="flex gap-2 items-center min-h-11 cursor-pointer">
                <input
                  type="checkbox"
                  checked={missedOnly}
                  onChange={(e) => filter(e.target.checked)}
                />
                Missed only ({missed.length})
              </label>
            )}
            <button
              type="button"
              className="studyCards"
              ref={cardsButton}
              disabled={busy || !!error}
              onClick={() => study("cards")}
            >
              Study flashcards ({reviewItems?.length})
            </button>
            {reviewItems?.map((q) => (
              <div key={q.number} className="border-t py-3">
                <strong>
                  {q.number}.{" "}
                  {q.subject && (
                    <>
                      <button
                        type="button"
                        className="min-h-11 underline text-violet-800"
                        aria-label={"Open " + q.subject + " deck"}
                        disabled={busy}
                        onClick={() => q.subject && openSubject(q.subject)}
                      >
                        {q.subject}
                      </button>
                      {" · "}
                    </>
                  )}
                  {q.prompt}
                </strong>
                <div>{q.correct ? "Correct" : "Your pick · " + q.selected}</div>
                <div className="text-emerald-800 font-bold">
                  Correct answer · {answerText(q.prompt, q.answer)}
                </div>
                {pairFeedback(q.prompt, q.answer, q.selected)}
                <p>{q.why}</p>
              </div>
            ))}
            <button
              type="button"
              className="studyCards min-h-11"
              onClick={() => {
                showReview(false);
                reviewSummary.current?.focus();
                reviewSummary.current?.scrollIntoView({ block: "center" });
              }}
            >
              Close answer review
            </button>
          </details>
        </>
      ) : (
        <>
          <div
            className="answerProgress"
            role="progressbar"
            aria-label="Daily answers saved"
            aria-valuenow={round.index}
            aria-valuemin={0}
            aria-valuemax={7}
            aria-valuetext={round.index + " of 7 saved"}
          >
            <div aria-hidden="true">
              {Array.from({ length: 7 }, (_, i) => (
                <i key={i} data-filled={i < round.index} />
              ))}
            </div>
          </div>
          <h3 id="challengePrompt">
            {round.subject && (
              <small className="block text-sm font-bold">{round.subject}</small>
            )}
            {round.prompt}
          </h3>
          <small className="liveKeys" id="challengeKeys">
            {answerHelp}
          </small>
          {round.choices.map((c, i) => (
            <button
              key={i}
              disabled={busy || !!error}
              aria-keyshortcuts={"ABCD"[i] + " " + (i + 1)}
              className="choice"
              onClick={() => load(i)}
            >
              <b>{"ABCD"[i]}</b>
              {c}
            </button>
          ))}
        </>
      )}
      {busy && <p role="status">Syncing progress…</p>}
      {error && <p role="alert">{error}</p>}
      {(!round || error || round.items) && (
        <button
          ref={sync}
          disabled={busy}
          className="primary"
          onClick={() => {
            if (!started && progress && !error) {
              tell("");
              begin(true);
            } else void load();
          }}
        >
          {error
            ? "Sync progress"
            : round
              ? "Refresh standings"
              : "Start challenge"}
        </button>
      )}
      <button disabled={busy} className="block min-h-11" onClick={close}>
        Back to play
      </button>
    </section>
  );
}
