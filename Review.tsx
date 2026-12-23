import { useState } from "react";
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
  const [practice, start] = useState(false);
  if (practice)
    return <Retry items={count ? missed : items} close={() => start(false)} />;
  return (
    <>
      {items.length > 0 && items.every((item) => item.choices?.length) && (
        <button className="primary retryStart" onClick={() => start(true)}>
          {count ? "Retry missed questions (" + count + ")" : "Practice again"}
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

function Retry({ items, close }: { items: ReviewItem[]; close: () => void }) {
  const [index, move] = useState(0);
  const [pick, select] = useState<string>();
  const [batch, setBatch] = useState(items);
  const [missed, addMiss] = useState<ReviewItem[]>([]);
  const score = batch.length - missed.length;
  const card = batch[index];
  return (
    <section className="retryPanel" aria-label="Answer practice">
      <small>Untimed practice · No Elo change</small>
      {card ? (
        <>
          <h3 tabIndex={-1} key={index} ref={focusQuestion}>
            Practice {index + 1} of {batch.length} · {card.prompt}
          </h3>
          {card.choices.map((choice) => (
            <button
              key={choice}
              className="choice"
              disabled={pick !== undefined}
              aria-pressed={pick === choice}
              onClick={() => {
                select(choice);
                if (choice !== card.answer)
                  addMiss((previous) => [...previous, card]);
              }}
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
                setBatch(missed);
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
function focusQuestion(node: HTMLHeadingElement | null) {
  node?.focus();
}
