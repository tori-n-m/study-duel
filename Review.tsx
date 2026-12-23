import { useState, useRef, useEffect } from "react";
export type ReviewItem = {
  number: number;
  prompt: string;
  choices: string[];
  selected: string | null;
  answer: string;
  correct: boolean;
  why: string;
};
export function Review({ items }: { items: ReviewItem[] }) {
  const [misses, filter] = useState(false);
  const missed = items.filter((item) => !item.correct);
  const count = missed.length;
  const [practice, start] = useState<"retry" | "cards">();
  const cards = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const returning = useRef<"retry" | "cards" | undefined>(undefined);
  useEffect(() => {
    if (!practice && returning.current) {
      (returning.current === "cards" ? cards : trigger).current?.focus();
      returning.current = undefined;
    }
  }, [practice]);
  if (practice === "cards")
    return (
      <Flashcards
        items={items}
        close={() => {
          returning.current = "cards";
          start(undefined);
        }}
      />
    );
  if (practice)
    return (
      <Retry
        items={count ? missed : items}
        close={() => {
          returning.current = "retry";
          start(undefined);
        }}
      />
    );
  return (
    <>
      {items.length > 0 && items.every((item) => item.choices?.length) && (
        <button
          ref={trigger}
          className="primary retryStart"
          onClick={() => start("retry")}
        >
          {count ? "Retry missed questions (" + count + ")" : "Practice again"}
        </button>
      )}
      {items.length > 0 && (
        <button
          ref={cards}
          className="studyCards"
          onClick={() => start("cards")}
        >
          Study flashcards ({items.length})
        </button>
      )}
      <details className="my-6">
        <summary className="cursor-pointer font-bold">
          Review answers ({items.length})
        </summary>
        <label className="flex gap-2 my-4">
          <input
            type="checkbox"
            checked={misses}
            onChange={(e) => filter(e.target.checked)}
          />
          Missed only ({count})
        </label>
        {misses && !count && <p>Perfect round. Nothing to review!</p>}
        {items
          .filter((item) => !misses || !item.correct)
          .map((item) => (
            <div
              key={item.number}
              className="answer-review border-t border-gray-200 py-4 space-y-2"
            >
              <b>
                {item.number}. {item.prompt}
              </b>
              {!item.correct && (
                <div>
                  {item.selected === null
                    ? "Time expired"
                    : "Your answer · " + item.selected}
                </div>
              )}
              <div className="text-emerald-800 font-bold">
                Correct answer · {item.answer}
              </div>
              <div>{item.why}</div>
            </div>
          ))}
      </details>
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

function Retry({ items, close }: { items: ReviewItem[]; close: () => void }) {
  const [index, move] = useState(0);
  const [pick, select] = useState<string>();
  const [batch, setBatch] = useState(() => practiceCards(items));
  const [missed, addMiss] = useState<ReviewItem[]>([]);
  const score = batch.length - missed.length;
  const card = batch[index];
  function answer(choice: string) {
    if (!card || pick !== undefined) return;
    select(choice);
    if (choice !== card.answer) addMiss((previous) => [...previous, card]);
  }
  return (
    <section
      className="retryPanel"
      aria-label="Answer practice"
      onKeyDown={(e) => {
        if (
          !card ||
          pick !== undefined ||
          e.repeat ||
          e.ctrlKey ||
          e.metaKey ||
          e.altKey ||
          e.shiftKey ||
          e.nativeEvent.isComposing
        )
          return;
        const key = e.key.toLowerCase();
        const i = /^[a-d]$/.test(key)
          ? "abcd".indexOf(key)
          : "1234".indexOf(key);
        if (i < 0 || !card.choices[i]) return;
        e.preventDefault();
        answer(card.choices[i]);
      }}
    >
      <small>Untimed practice · No Elo change</small>
      {card ? (
        <>
          <h3 tabIndex={-1} key={index} ref={focusQuestion}>
            Practice {index + 1} of {batch.length} · {card.prompt}
          </h3>
          <small>Choose with A–D or 1–4</small>
          {card.choices.map((choice, i) => (
            <button
              key={choice}
              className="choice"
              disabled={pick !== undefined}
              aria-pressed={pick === choice}
              aria-label={choice}
              aria-keyshortcuts={"ABCD"[i] + " " + (i + 1)}
              data-letter={"ABCD"[i]}
              data-correct={pick !== undefined && choice === card.answer}
              data-wrong={pick === choice && choice !== card.answer}
              onClick={() => answer(choice)}
            >
              {choice}
            </button>
          ))}
          <div role="status">
            {pick !== undefined && (
              <>
                <strong>
                  {pick === card.answer
                    ? "Correct"
                    : "Correct answer · " + card.answer}
                </strong>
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
          {missed.length > 0 ? (
            <button
              className="primary"
              onClick={() => {
                setBatch(practiceCards(missed));
                addMiss([]);
                move(0);
                select(undefined);
              }}
            >
              Retry remaining ({missed.length})
            </button>
          ) : (
            <p>All questions answered correctly.</p>
          )}
        </>
      )}
      <button onClick={close}>Back to results</button>
    </section>
  );
}
function focusQuestion(node: HTMLElement | null) {
  node?.focus();
}

function Flashcards({
  items,
  close,
}: {
  items: ReviewItem[];
  close: () => void;
}) {
  const [queue, setQueue] = useState(items);
  const [shown, reveal] = useState(false);
  const [turn, advance] = useState(0);
  const [previous, remember] = useState<ReviewItem[]>();
  const card = queue[0];
  function mark(again: boolean) {
    remember(queue);
    setQueue(again ? [...queue.slice(1), card] : queue.slice(1));
    reveal(false);
    advance(turn + 1);
  }
  return (
    <section className="retryPanel flashStudy" aria-label="Flashcards">
      <small>Self-check · No Elo change</small>
      <progress
        aria-label="Cards learned"
        value={items.length - queue.length}
        max={items.length}
      />
      {card ? (
        <div key={turn}>
          <small>
            {items.length - queue.length} of {items.length} learned
          </small>
          <h3 tabIndex={-1} ref={focusQuestion}>
            {card.prompt}
          </h3>
          {!shown && card.choices?.length > 1 && (
            <details className="cardHint">
              <summary>Show choices</summary>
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
                <strong>{card.answer}</strong>
                {card.why && <p>{card.why}</p>}
              </section>
              <div className="cardActions">
                <button onClick={() => mark(true)}>Study again</button>
                <button className="primary" onClick={() => mark(false)}>
                  Got it
                </button>
              </div>
            </>
          ) : (
            <button className="primary" onClick={() => reveal(true)}>
              Show answer
            </button>
          )}
        </div>
      ) : (
        <h3 tabIndex={-1} ref={focusQuestion}>
          All {items.length} {items.length === 1 ? "card" : "cards"} learned
        </h3>
      )}
      <div className="cardFooter">
        <button onClick={close}>Back to results</button>
        {previous && (
          <button
            onClick={() => {
              setQueue(previous);
              remember(undefined);
              reveal(true);
              advance(turn + 1);
            }}
          >
            Undo last card
          </button>
        )}
      </div>
    </section>
  );
}
