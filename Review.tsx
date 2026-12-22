import { useState } from "react";
export type ReviewItem = {
  number: number;
  prompt: string;
  selected: string | null;
  answer: string;
  correct: boolean;
  why: string;
};
export function Review({ items }: { items: ReviewItem[] }) {
  const [misses, filter] = useState(false);
  const count = items.filter((item) => !item.correct).length;
  return (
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
  );
}
