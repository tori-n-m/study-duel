import {
  roundSummary,
  duelTurningPoint,
  knockoutReviewFocus,
} from "./roundSummary";
import { Bookmark } from "lucide-react";
import { answerText, pairFeedback } from "./pairFeedback";
import { answerHelp, answerKey } from "./answerKey";
import { useState, useRef, useEffect } from "react";
export type ReviewItem = {
  subject?: string;
  rivalScored?: boolean;
  questionStats?: { total: number; correct: number; timedOut: number };
  number: number;
  prompt: string;
  choices: string[];
  selected: string | null;
  answer: string;
  correct: boolean;
  why: string;
};
export function Review({
  items,
  score,
  player,
}: {
  player: string;
  items: ReviewItem[];
  score?: number;
}) {
  const [misses, filter] = useState(false);
  const [selectedOnly, showSelected] = useState(false);
  // Each result page owns its selection. Keep prompts, answers and game codes out of history state.
  const [marked, mark] = useState<number[]>(() => {
    const saved = window.history.state?.studySelection;
    if (saved?.player !== player || !Array.isArray(saved?.numbers)) return [];
    return items
      .map((item) => item.number)
      .filter((n) => saved.numbers.includes(n));
  });
  useEffect(() => {
    try {
      const state = { ...window.history.state };
      if (marked.length) state.studySelection = { player, numbers: marked };
      else delete state.studySelection;
      window.history.replaceState(state, "");
    } catch {
      // Browsers may restrict history writes. Keep the in-memory selection usable.
    }
  }, [player, marked]);
  const [expanded, expand] = useState(false);
  const [cleared, rememberCleared] = useState<number[]>([]);
  function toggle(number: number) {
    rememberCleared([]);
    mark((current) =>
      current.includes(number)
        ? current.filter((n) => n !== number)
        : [...current, number],
    );
  }
  const selected = items.filter((item) => marked.includes(item.number));
  const selectionInputs = useRef(new Map<number, HTMLInputElement>());
  const focusAfterRemoval = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!selected.length) showSelected(false);
    const number = focusAfterRemoval.current;
    if (number !== undefined && (selected.length || !selectedOnly)) {
      focusAfterRemoval.current = undefined;
      if (document.activeElement === document.body)
        selectionInputs.current.get(number)?.focus();
    }
  }, [selected.length, selectedOnly]);
  const missed = items.filter((item) => !item.correct);
  const count = missed.length;
  const expired = missed.filter((item) => item.selected === null);
  const [kind, setKind] = useState("all");
  const split = misses && expired.length > 0 && expired.length < count;
  const subset =
    split && kind !== "all"
      ? missed.filter(
          (item) => (item.selected === null) === (kind === "timeout"),
        )
      : missed;
  const group =
    split && kind !== "all"
      ? kind === "timeout"
        ? "timed-out"
        : "incorrectly answered"
      : "missed";
  const allMarked = subset.every((item) => marked.includes(item.number));
  const timeoutTrigger = useRef<HTMLButtonElement>(null);
  const study = selected.length ? selected : items;
  const retry = selected.length ? selected : count ? missed : items;
  const [practice, start] = useState<"retry" | "cards" | "timeouts">();
  const cards = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const returning = useRef<"retry" | "cards" | "timeouts" | undefined>(
    undefined,
  );
  useEffect(() => {
    if (!practice && returning.current) {
      (returning.current === "cards"
        ? cards
        : returning.current === "timeouts"
          ? timeoutTrigger
          : trigger
      ).current?.focus();
      returning.current = undefined;
    }
  }, [practice]);
  if (practice === "cards")
    return (
      <Flashcards
        items={study}
        close={() => {
          returning.current = "cards";
          start(undefined);
        }}
      />
    );
  if (practice)
    return (
      <Retry
        items={practice === "timeouts" ? expired : retry}
        close={() => {
          returning.current = practice;
          start(undefined);
        }}
      />
    );
  return (
    <>
      {score !== undefined && items.length > 0 && (
        <RoundRecap
          items={items}
          score={score}
          marked={marked}
          toggle={toggle}
        />
      )}
      {(selected.length > 0 || cleared.length > 0) && (
        <div className="studySelection">
          <strong role="status">
            {selected.length
              ? selected.length + " selected for study"
              : "Selection cleared"}
          </strong>
          <button
            type="button"
            onClick={() => {
              if (selected.length) {
                rememberCleared(marked);
                mark([]);
              } else {
                mark(cleared);
                rememberCleared([]);
              }
            }}
          >
            {selected.length
              ? "Clear selection"
              : "Undo clear (" + cleared.length + ")"}
          </button>
        </div>
      )}
      {retry.length > 0 && retry.every((item) => item.choices?.length) && (
        <button
          ref={trigger}
          className="primary retryStart"
          onClick={() => start("retry")}
        >
          {selected.length
            ? "Practice selected (" + selected.length + ")"
            : count
              ? "Retry missed questions (" + count + ")"
              : "Practice again"}
        </button>
      )}
      {expired.length > 0 &&
        expired.length < count &&
        !selected.length &&
        expired.every((item) => item.choices?.length) && (
          <button
            type="button"
            className="studyCards"
            ref={timeoutTrigger}
            onClick={() => start("timeouts")}
          >
            Retry timed-out questions ({expired.length})
          </button>
        )}
      {items.length > 0 && (
        <button
          ref={cards}
          className="studyCards"
          onClick={() => start("cards")}
        >
          {selected.length ? "Study selected flashcards" : "Study flashcards"} (
          {study.length})
        </button>
      )}
      <details
        className="my-6"
        open={expanded}
        onToggle={(e) => expand(e.currentTarget.open)}
      >
        <summary className="cursor-pointer font-bold">
          Review answers ({items.length})
        </summary>
        <p>
          Select questions below to practice them or study them as flashcards.
        </p>
        <label className="flex gap-2 my-4">
          <input
            type="checkbox"
            checked={misses}
            onChange={(e) => {
              filter(e.target.checked);
              showSelected(false);
              setKind("all");
            }}
          />
          Missed only ({count})
        </label>
        {selected.length > 0 && (
          <label className="flex gap-2 items-center min-h-11">
            <input
              type="checkbox"
              checked={selectedOnly}
              onChange={(e) => {
                showSelected(e.target.checked);
                filter(false);
                setKind("all");
              }}
            />
            Selected only ({selected.length})
          </label>
        )}
        {split && (
          <label className="block my-4">
            Show missed questions
            <select
              className="block w-full p-3 rounded-lg border"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
            >
              <option value="all">All misses ({count})</option>
              <option value="wrong">
                Incorrect answers ({count - expired.length})
              </option>
              <option value="timeout">Timed out ({expired.length})</option>
            </select>
          </label>
        )}
        {count > 0 && !selectedOnly && (
          <button
            type="button"
            className="studyCards"
            disabled={allMarked}
            onClick={() => {
              rememberCleared([]);
              mark((current) => [
                ...new Set([...current, ...subset.map((item) => item.number)]),
              ]);
            }}
          >
            {allMarked
              ? "All " + group + " questions selected"
              : "Add all " + group + " questions to selection"}
          </button>
        )}
        {misses && !count && <p>Perfect round. Nothing to review!</p>}
        {(misses ? subset : selectedOnly ? selected : items).map(
          (item, index) => (
            <div
              key={item.number}
              className="answer-review border-t border-gray-200 py-4 space-y-2"
            >
              <AnswerReview item={item} />
              <label className="markQuestion">
                <input
                  type="checkbox"
                  ref={(node) => {
                    if (node) selectionInputs.current.set(item.number, node);
                    else selectionInputs.current.delete(item.number);
                  }}
                  checked={marked.includes(item.number)}
                  onChange={() => {
                    if (selectedOnly)
                      focusAfterRemoval.current = (
                        selected[index + 1] ??
                        selected[index - 1] ??
                        item
                      ).number;
                    toggle(item.number);
                  }}
                />
                Select question {item.number}
              </label>
            </div>
          ),
        )}
        {selected.length > 0 && (
          <button className="studyCards" onClick={() => cards.current?.focus()}>
            Go to study options ({selected.length})
          </button>
        )}
      </details>
    </>
  );
}

function ReviewChoices({ item }: { item: ReviewItem }) {
  if (!item.choices?.length) return null;
  return (
    <details className="reviewChoices" key={item.number}>
      <summary className="cursor-pointer py-3 font-semibold">
        Compare answer choices
      </summary>
      <ol className="space-y-2">
        {item.choices.map((choice, index) => (
          <li key={index} className="break-words">
            {String.fromCharCode(65 + index)}. {choice}
            {choice === item.answer && (
              <strong className="block text-emerald-800">Correct</strong>
            )}
            {choice === item.selected && (
              <strong className="block">Your pick</strong>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}
function GroupResult({ questionStats: stats, rivalScored }: ReviewItem) {
  if (rivalScored !== undefined)
    return (
      <div>{rivalScored ? "Opponent scored" : "No point for opponent"}</div>
    );
  return stats ? (
    <div>
      Group &middot; {stats.correct} of {stats.total} correct
      {stats.timedOut > 0 && <> &middot; {stats.timedOut} timed out</>}
    </div>
  ) : null;
}
function AnswerReview({
  item,
  practice = false,
}: {
  item: ReviewItem;
  practice?: boolean;
}) {
  return (
    <>
      <b>
        {item.number}. {item.prompt}
      </b>
      {!item.correct && (
        <div>
          {item.selected === null
            ? practice
              ? "Answer revealed"
              : "Time expired"
            : "Your answer · " + item.selected}
        </div>
      )}
      <div className="text-emerald-800 font-bold">
        Correct answer · {answerText(item.prompt, item.answer)}
      </div>
      {pairFeedback(item.prompt, item.answer, item.selected)}
      <GroupResult {...item} />
      <div>{item.why}</div>
      <ReviewChoices item={item} />
    </>
  );
}

// Shuffle once per practice pass so rerenders never move an option under a tap.
function practiceCards(items: ReviewItem[]) {
  return items.map((item) => {
    const choices = [...item.choices];
    for (let i = choices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [choices[i], choices[j]] = [choices[j], choices[i]];
    }
    if (
      choices.length > 1 &&
      choices.every((choice, i) => choice === item.choices[i])
    ) {
      choices.push(choices.shift()!);
    }
    return { ...item, choices };
  });
}

export function Retry({
  items,
  close,
  backToCards,
  daily = false,
  openSubject,
  challenge,
}: {
  items: ReviewItem[];
  close: () => void;
  daily?: boolean;
  backToCards?: () => void;
  openSubject?: (subject: string) => void;
  challenge?: () => void;
}) {
  const [index, move] = useState(0);
  const [pick, select] = useState<string | null>();
  const [batch, setBatch] = useState(() => practiceCards(items));
  const [missed, addMiss] = useState<ReviewItem[]>([]);
  const [total] = useState(items.length);
  const [attempt, setAttempt] = useState(1);
  const [firstMisses, rememberFirstMisses] = useState<number[]>([]);
  const solvedSubjects =
    daily && index === batch.length
      ? items.filter((item) => !missed.some((m) => m.number === item.number))
      : [];
  const subjectOption = (item: ReviewItem) => (
    <option key={item.number} value={item.subject}>
      {item.subject}
    </option>
  );
  const reviewSubject = (subject?: string) =>
    subject &&
    (daily && openSubject ? (
      <button
        type="button"
        className="block min-h-11 font-bold underline text-violet-800"
        aria-label={"Open " + subject + " deck"}
        onClick={() => openSubject(subject)}
      >
        {subject}
      </button>
    ) : (
      <small className="block">{subject}</small>
    ));
  const score = batch.length - missed.length;
  const solved =
    total - batch.length + index + Number(pick !== undefined) - missed.length;
  const card = batch[index];
  function answer(choice: string | null) {
    if (!card || pick !== undefined) return;
    select(choice);
    if (choice !== card.answer)
      addMiss((previous) => [
        ...previous,
        { ...card, correct: false, selected: choice },
      ]);
  }
  return (
    <section
      className="retryPanel"
      aria-label="Answer practice"
      onKeyDown={(e) => {
        if (!card || pick !== undefined) return;
        const i = answerKey(e, card.choices.length);
        if (i !== undefined) answer(card.choices[i]);
      }}
    >
      <small>
        {daily
          ? "Daily warm-up · No timer or rating change"
          : "Untimed practice · No Elo change"}
      </small>
      <div className="mt-2 text-sm font-semibold">
        Pass {attempt} · {solved} of {total} solved
        <progress
          className="block w-full"
          aria-label="Questions solved across practice passes"
          value={solved}
          max={total}
        />
      </div>
      {card ? (
        <>
          <h3
            tabIndex={-1}
            key={index}
            ref={focusQuestion}
            aria-describedby={pick === undefined ? "practiceKeys" : undefined}
          >
            Practice {index + 1} of {batch.length} ·{" "}
            {card.subject && card.subject + " · "}
            {card.prompt}
          </h3>
          {pick === undefined && (
            <small id="practiceKeys" className="liveKeys">
              {answerHelp}
            </small>
          )}
          {card.choices.map((choice, i) => (
            <button
              key={choice}
              className="choice"
              disabled={pick !== undefined}
              aria-pressed={pick === choice}
              aria-label={choice}
              aria-keyshortcuts={
                pick === undefined ? "ABCD"[i] + " " + (i + 1) : undefined
              }
              aria-description={
                pick === undefined
                  ? "Press " + "ABCD"[i] + " or " + (i + 1)
                  : choice === card.answer
                    ? "Correct answer"
                    : choice === pick
                      ? "Your answer was incorrect"
                      : undefined
              }
              data-letter={"ABCD"[i]}
              data-correct={pick !== undefined && choice === card.answer}
              data-wrong={pick === choice && choice !== card.answer}
              onClick={() => answer(choice)}
            >
              {choice}
            </button>
          ))}
          {pick === undefined && (
            <button
              className="block min-h-11 underline"
              onClick={() => answer(null)}
            >
              Show answer and retry later
            </button>
          )}
          <div role="status" aria-atomic="true">
            {pick !== undefined && (
              <>
                {pick === null && (
                  <span className="block">Saved for retry</span>
                )}
                {pick !== null && pick !== card.answer && (
                  <span className="block">
                    You chose {"ABCD"[card.choices.indexOf(pick)]} · {pick}
                  </span>
                )}
                <strong>
                  {pick === card.answer
                    ? "Correct"
                    : "Correct answer · " +
                      answerText(card.prompt, card.answer)}
                </strong>
                <span className="block">
                  {pairFeedback(card.prompt, card.answer, pick)}
                </span>
                <p>{card.why}</p>
              </>
            )}
          </div>
          {pick !== undefined && (
            <button
              className="primary"
              autoFocus
              onClick={() => {
                move((i) => i + 1);
                select(undefined);
              }}
            >
              {index + 1 === batch.length
                ? "Finish practice"
                : "Next practice question"}
            </button>
          )}
        </>
      ) : (
        <>
          <h3 tabIndex={-1} ref={focusQuestion}>
            Practice complete · {score} of {batch.length} correct
          </h3>
          {attempt > 1 && (
            <p className="my-2">
              First pass · {total - firstMisses.length} of {total} correct.{" "}
              {firstMisses.length - missed.length} of {firstMisses.length}{" "}
              solved on retries.
            </p>
          )}
          {missed.length > 0 ? (
            <>
              <details className="my-4">
                <summary className="cursor-pointer font-bold py-3">
                  Review this pass’s mistakes ({missed.length})
                </summary>
                {missed.map((item) => (
                  <div
                    className="answer-review border-t border-gray-200 py-4 space-y-2"
                    key={item.number}
                  >
                    {reviewSubject(item.subject)}
                    <AnswerReview item={item} practice />
                  </div>
                ))}
              </details>
              <button
                className="primary"
                onClick={() => {
                  if (attempt === 1)
                    rememberFirstMisses(missed.map((item) => item.number));
                  setAttempt((n) => n + 1);
                  setBatch(practiceCards(missed));
                  addMiss([]);
                  move(0);
                  select(undefined);
                }}
              >
                Retry remaining ({missed.length})
              </button>
            </>
          ) : (
            <p>All questions answered correctly.</p>
          )}
        </>
      )}
      {solvedSubjects.length > 0 && (
        <details className="my-4">
          <summary className="cursor-pointer font-bold py-3">
            Review solved questions ({solvedSubjects.length})
          </summary>
          {solvedSubjects.map((item) => (
            <div
              className="answer-review border-t border-gray-200 py-4 space-y-2"
              key={item.number}
            >
              {reviewSubject(item.subject)}
              {firstMisses.includes(item.number) && (
                <small className="block font-bold">Solved on retry</small>
              )}
              <AnswerReview
                item={{ ...item, correct: true, selected: item.answer }}
              />
            </div>
          ))}
        </details>
      )}
      {!card && daily && openSubject && items.every((item) => item.subject) && (
        <select
          aria-label="Explore a warm-up subject"
          className="w-full min-h-11 rounded-lg border p-2 my-3"
          value=""
          onChange={(e) => openSubject(e.target.value)}
        >
          <option disabled value="">
            Explore a warm-up subject…
          </option>
          {missed.length ? (
            <>
              <optgroup label="Still to practice">
                {missed.map(subjectOption)}
              </optgroup>
              {solvedSubjects.length > 0 && (
                <optgroup label="Solved">
                  {solvedSubjects.map(subjectOption)}
                </optgroup>
              )}
            </>
          ) : (
            items.map(subjectOption)
          )}
        </select>
      )}
      {challenge &&
        (!card || (!index && pick === undefined && attempt === 1)) && (
          <button className="block min-h-11" onClick={challenge}>
            Daily challenge · Friends leaderboard
          </button>
        )}
      {backToCards && (
        <button className="block min-h-11" onClick={backToCards}>
          Back to flashcards
        </button>
      )}
      <button className="min-h-11" onClick={close}>
        {daily ? "Back to play" : "Back to results"}
      </button>
    </section>
  );
}
function focusQuestion(node: HTMLElement | null) {
  node?.focus();
}

export function Flashcards({
  items,
  close,
}: {
  items: ReviewItem[];
  close: () => void;
}) {
  const [queue, setQueue] = useState(items);
  const [shown, reveal] = useState(false);
  const [turn, advance] = useState(0);
  const [difficult, flag] = useState<number[]>([]);
  function hideAnswer() {
    reveal(false);
    advance(turn + 1);
  }
  const [history, remember] = useState<
    { queue: ReviewItem[]; difficult: number[]; again: boolean }[]
  >([]);
  const [undone, setUndone] = useState<boolean[]>([]);
  const previous = history.at(-1);
  function undoCard() {
    if (!previous) return;
    setUndone([previous.again, ...undone]);
    setQueue(previous.queue);
    flag(previous.difficult);
    remember((past) => past.slice(0, -1));
    reveal(true);
    advance(turn + 1);
  }
  const [quiz, beginQuiz] = useState<ReviewItem[]>();
  const flagged = items.filter((item) => difficult.includes(item.number));
  const check = flagged.length ? flagged : items;
  if (quiz)
    return (
      <Retry
        items={quiz}
        close={close}
        backToCards={() => beginQuiz(undefined)}
      />
    );
  const card = queue[0];
  // Some prompts refer directly to the choices and cannot stand alone.
  const needsChoices =
    !!card &&
    (/^Find the mismatched pair: /i.test(card.prompt) ||
      /\b(?:of the following|of these|which option|which choice)\b/i.test(
        card.prompt,
      ));
  function mark(again: boolean, redo = false) {
    setUndone(redo ? undone.slice(1) : []);
    // Repeated cards can cycle indefinitely. Retain the last 20 decisions.
    remember((past) => [...past.slice(-19), { queue, difficult, again }]);
    if (again && !difficult.includes(card.number))
      flag([...difficult, card.number]);
    setQueue(again ? [...queue.slice(1), card] : queue.slice(1));
    reveal(false);
    advance(turn + 1);
  }
  return (
    <section
      className="retryPanel flashStudy"
      aria-label="Flashcards"
      onKeyDown={(e) => {
        if (
          !e.defaultPrevented &&
          !e.nativeEvent.isComposing &&
          !e.altKey &&
          e.ctrlKey !== e.metaKey
        ) {
          const key = e.key.toLowerCase();
          if (key === "z" && !e.shiftKey && previous) {
            e.preventDefault();
            if (!e.repeat) undoCard();
          } else if (
            undone.length &&
            ((key === "z" && e.shiftKey) ||
              (key === "y" && e.ctrlKey && !e.shiftKey))
          ) {
            e.preventDefault();
            if (!e.repeat) mark(undone[0], true);
          }
          return;
        }
        if (
          !card ||
          e.defaultPrevented ||
          e.ctrlKey ||
          e.altKey ||
          e.metaKey ||
          e.shiftKey ||
          e.nativeEvent.isComposing ||
          (e.target as Element).closest("button, summary")
        )
          return;
        if (e.key === " ") {
          e.preventDefault();
          if (!e.repeat) {
            if (shown) hideAnswer();
            else reveal(true);
          }
        } else if (shown && (e.key === "1" || e.key === "2")) {
          e.preventDefault();
          if (!e.repeat) mark(e.key === "1");
        }
      }}
    >
      <small>Self-check · No Elo change</small>
      <progress
        aria-label="Cards learned"
        value={items.length - queue.length}
        max={items.length}
      />
      {card ? (
        <div key={turn}>
          <small>
            <span>
              {items.length - queue.length} of {items.length} learned
            </span>
            <span className="hidden sm:block">
              {shown ? "1 to repeat · 2 to mark learned" : "Space to reveal"}
            </span>
          </small>
          <h3 tabIndex={-1} ref={focusQuestion}>
            {card.prompt}
          </h3>
          {!shown && card.choices?.length > 1 && (
            <details className="cardHint" open={needsChoices}>
              <summary>
                {needsChoices ? "Answer choices" : "Show choices"}
              </summary>
              <ol>
                {card.choices.map((choice, i) => (
                  <li key={i}>{choice}</li>
                ))}
              </ol>
            </details>
          )}
          {shown ? (
            <>
              <section className="cardAnswer" tabIndex={-1} ref={focusQuestion}>
                <strong>{answerText(card.prompt, card.answer)}</strong>
                {card.why && <p>{card.why}</p>}
              </section>
              <div className="cardActions">
                <button aria-keyshortcuts="1" onClick={() => mark(true)}>
                  Study again
                </button>
                <button
                  aria-keyshortcuts="2"
                  className="primary"
                  onClick={() => mark(false)}
                >
                  Got it
                </button>
              </div>
              <button
                type="button"
                aria-keyshortcuts="Space"
                onClick={hideAnswer}
              >
                Hide answer
              </button>
            </>
          ) : (
            <button
              aria-keyshortcuts="Space"
              className="primary"
              onClick={() => reveal(true)}
            >
              Show answer
            </button>
          )}
        </div>
      ) : (
        <>
          <h3 tabIndex={-1} ref={focusQuestion}>
            All {items.length} {items.length === 1 ? "card" : "cards"} learned
          </h3>
          {check.every((item) => item.choices?.length) && (
            <>
              <p>
                {flagged.length
                  ? "Test yourself on the cards you marked “Study again”."
                  : "Check your recall with a quick practice quiz."}
              </p>
              <button className="primary" onClick={() => beginQuiz(check)}>
                {flagged.length ? "Quiz repeated cards" : "Quiz these cards"} (
                {check.length})
              </button>
              {flagged.length > 0 &&
                flagged.length < items.length &&
                items.every((item) => item.choices?.length) && (
                  <button
                    className="studyCards"
                    onClick={() => beginQuiz(items)}
                  >
                    Quiz all studied cards ({items.length})
                  </button>
                )}
            </>
          )}
          <button
            className="studyCards"
            onClick={() => {
              setQueue(items);
              flag([]);
              remember([]);
              setUndone([]);
              reveal(false);
              advance(turn + 1);
            }}
          >
            Restart flashcards ({items.length})
          </button>
        </>
      )}
      <div className="cardFooter">
        <button onClick={close}>Back to results</button>
        {previous && (
          <button
            onClick={undoCard}
            aria-keyshortcuts="Control+Z Meta+Z"
            title="Undo last card (Ctrl+Z or ⌘Z)"
          >
            Undo last card ({history.length})
          </button>
        )}
        {undone.length > 0 && (
          <button
            onClick={() => mark(undone[0], true)}
            aria-keyshortcuts="Control+Y Control+Shift+Z Meta+Shift+Z"
          >
            Redo ({undone.length})
          </button>
        )}
      </div>
    </section>
  );
}

function RoundRecap({
  marked,
  toggle,
  items,
  score,
}: {
  items: ReviewItem[];
  score: number;
  marked: number[];
  toggle: (number: number) => void;
}) {
  const [expanded, expand] = useState<number>();
  const detail = items.find((item) => item.number === expanded);
  const missed = items.filter(
    (item) => !item.correct && item.number !== expanded,
  );
  const nextMiss =
    missed.find((item) => item.number > (expanded ?? 0)) ?? missed[0];
  const focusQuestionLink =
    duelTurningPoint(items) ?? knockoutReviewFocus(items);
  const strip = useRef<HTMLOListElement>(null);
  function openQuestion(index: number) {
    strip.current?.querySelectorAll("button")[index]?.focus();
    expand(items[index].number);
  }
  function closeDetail() {
    strip.current
      ?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')
      ?.focus();
    expand(undefined);
  }
  return (
    <section
      className="roundRecap"
      aria-label="Your round"
      onKeyDown={(e) => {
        if (
          detail &&
          e.key === "Escape" &&
          !e.defaultPrevented &&
          !e.altKey &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.shiftKey
        ) {
          e.preventDefault();
          e.stopPropagation();
          closeDetail();
        }
      }}
    >
      <strong>
        {score} of {items.length} correct
      </strong>
      <small className="block recapSummary">{roundSummary(items)}</small>
      <ol ref={strip} aria-label="Answers in order">
        {items.map((item, index) => {
          const outcome = item.correct
            ? "Correct"
            : item.selected === null
              ? "Timed out"
              : "Missed";
          return (
            <li
              key={item.number}
              data-result={outcome}
              aria-label={"Question " + item.number + " · " + outcome}
            >
              <button
                type="button"
                aria-label={"Review question " + item.number + " · " + outcome}
                aria-description={
                  marked.includes(item.number)
                    ? "Selected for study"
                    : undefined
                }
                aria-expanded={item.number === expanded}
                aria-controls="recapDetail"
                aria-keyshortcuts="ArrowLeft ArrowRight Home End B M"
                onKeyDown={(e) => {
                  if (
                    e.defaultPrevented ||
                    e.nativeEvent.isComposing ||
                    e.altKey ||
                    e.ctrlKey ||
                    e.metaKey ||
                    e.shiftKey
                  )
                    return;
                  if (e.key.toLowerCase() === "b") {
                    e.preventDefault();
                    if (!e.repeat) toggle(item.number);
                    return;
                  }
                  if (e.key.toLowerCase() === "m") {
                    e.preventDefault();
                    if (e.repeat) return;
                    const target =
                      items.slice(index + 1).find((q) => !q.correct) ??
                      items.find((q) => !q.correct);
                    if (target) openQuestion(items.indexOf(target));
                    return;
                  }
                  if (e.key === "Home" || e.key === "End") {
                    e.preventDefault();
                    openQuestion(e.key === "Home" ? 0 : items.length - 1);
                    return;
                  }
                  const next =
                    e.key === "ArrowRight"
                      ? index + 1
                      : e.key === "ArrowLeft"
                        ? index - 1
                        : undefined;
                  if (next === undefined || !items[next]) return;
                  e.preventDefault();
                  openQuestion(next);
                }}
                onClick={() =>
                  expand(item.number === expanded ? undefined : item.number)
                }
              >
                {marked.includes(item.number) && (
                  <Bookmark
                    aria-hidden="true"
                    className="studyBookmark"
                    size={12}
                    fill="currentColor"
                  />
                )}
                <span aria-hidden="true">
                  {item.number}{" "}
                  {item.correct ? "✓" : item.selected === null ? "–" : "×"}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {items.some((item) => item.selected === null) && (
        <small>– Time expired</small>
      )}
      {focusQuestionLink && (
        <button
          className="studyCards"
          type="button"
          aria-controls="recapDetail"
          onClick={() => openQuestion(focusQuestionLink.index)}
        >
          Review Q{items[focusQuestionLink.index].number} &middot;{" "}
          {focusQuestionLink.label}
        </button>
      )}
      <div id="recapDetail" aria-live="polite">
        {detail ? (
          <div className="recapDetail">
            <strong>
              {detail.number}. {detail.prompt}
            </strong>
            {!detail.correct && (
              <p>
                {detail.selected === null
                  ? "Time expired"
                  : "Your answer · " + detail.selected}
              </p>
            )}
            <p>
              <b>Correct answer · {answerText(detail.prompt, detail.answer)}</b>
            </p>
            {pairFeedback(detail.prompt, detail.answer, detail.selected)}
            <GroupResult {...detail} />
            <p>{detail.why}</p>
            <ReviewChoices item={detail} />
            <button
              type="button"
              className="studyCards"
              aria-pressed={marked.includes(detail.number)}
              onClick={() => toggle(detail.number)}
            >
              {marked.includes(detail.number)
                ? "Remove from study selection"
                : "Add to study selection"}
            </button>
            {nextMiss && (
              <button
                type="button"
                className="studyCards mt-2"
                onClick={() => openQuestion(items.indexOf(nextMiss))}
              >
                Next missed question · Q{nextMiss.number}
                {nextMiss.selected === null && " · Timed out"}
              </button>
            )}
            <button
              type="button"
              className="studyCards mt-2"
              onClick={closeDetail}
            >
              Close explanation
            </button>
          </div>
        ) : (
          <>
            <small>
              Select a question to see its explanation.{" "}
              <span className="recapKeys">
                Use ← and → to move and B to bookmark.
                {nextMiss && " Press M for the next miss."}
              </span>
            </small>
            {nextMiss && (
              <button
                type="button"
                className="studyCards mt-2 recapFirstMiss"
                onClick={() => openQuestion(items.indexOf(nextMiss))}
              >
                Review first miss · Q{nextMiss.number}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
