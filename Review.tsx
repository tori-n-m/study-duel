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
  const [score, update] = useState(0);
  const card = items[index];
  return (
    <section className="retryPanel" aria-label="Answer practice">
      <small>Untimed practice · No Elo change</small>
      {card ? (
        <>
          <h3 tabIndex={-1} key={index} ref={focusQuestion}>
            Practice {index + 1} of {items.length} · {card.prompt}
          </h3>
          {card.choices.map((choice) => (
            <button
              key={choice}
              className="choice"
              disabled={pick !== undefined}
              aria-pressed={pick === choice}
              onClick={() => {
                select(choice);
                if (choice === card.answer) update((s) => s + 1);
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
              {index + 1 === items.length
                ? "Finish practice"
                : "Next practice question"}
            </button>
          )}
        </>
      ) : (
        <h3 tabIndex={-1} ref={focusQuestion}>
          Practice complete · {score} of {items.length} correct
        </h3>
      )}
      <button onClick={close}>Back to results</button>
    </section>
  );
}
function focusQuestion(node: HTMLHeadingElement | null) {
  node?.focus();
}
