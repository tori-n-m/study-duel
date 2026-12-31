import { useState, useRef, useEffect } from "react";
import type { ReviewItem } from "./Review";
type State = {
  day: number;
  index: number;
  prompt: string;
  choices: string[];
  score?: number;
  items?: ReviewItem[];
  standings?: { name: string; place: number; score: number }[];
};
export function Challenge({
  name,
  request,
  close,
}: {
  name: string;
  request: (data: object) => Promise<State>;
  close: () => void;
}) {
  const [round, set] = useState<State>();
  const [error, warn] = useState("");
  const [busy, lock] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [round]);
  async function load(choice?: number) {
    if (busy) return;
    lock(true);
    warn("");
    try {
      set(
        await request(
          choice === undefined
            ? { action: "view" }
            : {
                action: "answer",
                day: round?.day,
                index: round?.index,
                choice,
              },
        ),
      );
    } catch {
      warn("Couldn’t confirm your progress. Sync before continuing.");
    } finally {
      lock(false);
    }
  }
  return (
    <section aria-label="Daily challenge">
      <small>Daily challenge · No Elo change</small>
      <h2 ref={heading} tabIndex={-1}>
        {!round
          ? "Challenge your friends"
          : round.items
            ? round.score + " of 7 correct"
            : "Question " + (round.index + 1) + " of 7"}
      </h2>
      {!round ? (
        <p>
          Seven medium questions, one attempt per day. Each pick locks
          immediately. Your final score is visible to friends. A new set opens
          at midnight UTC.
        </p>
      ) : round.items ? (
        <>
          <h3>Friends today</h3>
          {round.standings?.map((r) => (
            <div className="subjectStat" key={r.name}>
              <strong>
                #{r.place} · {r.name === name ? "You" : r.name}
              </strong>
              {r.score}/7
            </div>
          ))}
          <details>
            <summary className="cursor-pointer py-3 font-bold">
              Review answers
            </summary>
            {round.items.map((q) => (
              <div key={q.number} className="border-t py-3">
                <strong>
                  {q.number}. {q.prompt}
                </strong>
                <div>{q.correct ? "Correct" : "Your pick · " + q.selected}</div>
                <b>{q.answer}</b>
                <p>{q.why}</p>
              </div>
            ))}
          </details>
        </>
      ) : (
        <>
          <h3>{round.prompt}</h3>
          {round.choices.map((c, i) => (
            <button
              key={i}
              disabled={busy || !!error}
              className="choice"
              onClick={() => load(i)}
            >
              <b>{"ABCD"[i]}</b>
              {c}
            </button>
          ))}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {(!round || error || round.items) && (
        <button disabled={busy} className="primary" onClick={() => load()}>
          {error
            ? "Sync progress"
            : round
              ? "Refresh standings"
              : "Start or resume"}
        </button>
      )}
      <button disabled={busy} className="block min-h-11" onClick={close}>
        Back to play
      </button>
    </section>
  );
}
