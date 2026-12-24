import { useRef, useState } from "react";
import { Trophy, X, ChevronDown } from "lucide-react";
type Report = {
  user: { name: string; rating: number; games: number; streak: number };
  history: {
    title: string;
    before: number;
    after: number;
    place?: number;
    entrants?: number;
    roomCode?: string;
    duel?: number;
    rivalRating: number;
    rival: string;
    score: number;
    opponent: number;
    finished: number;
  }[];
};
export function RatingHistory({
  rating,
  refresh,
}: {
  rating: number;
  refresh: () => Promise<Report>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [report, set] = useState<Report>();
  const [error, fail] = useState(false);
  const request = useRef(0);
  async function load() {
    const id = ++request.current;
    set(undefined);
    fail(false);
    try {
      const next = await refresh();
      if (id === request.current) set(next);
    } catch {
      if (id === request.current) fail(true);
    }
  }
  return (
    <>
      <button
        className="rankButton"
        aria-label={"Rating history, " + rating + " Elo"}
        onClick={() => {
          dialog.current?.showModal();
          void load();
        }}
      >
        <Trophy size={18} />
        {rating} Elo
        <ChevronDown size={15} />
      </button>
      <dialog ref={dialog} aria-labelledby="ranktitle" className="ratings">
        <div className="rankHeader">
          <button
            aria-label="Close rating history"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
          <small>Competitive games</small>
          <h2 id="ranktitle">Rating history</h2>
          {report && (
            <div className="rankNumbers">
              <div>
                <strong>{report.user.rating}</strong>Elo
              </div>
              <div>
                <strong>{report.user.games}</strong>Games
              </div>
              <div>
                <strong>{report.user.streak}</strong>Win streak
              </div>
            </div>
          )}
        </div>
        <div className="rankBody">
          {error ? (
            <p role="alert">
              Could not load your rating.{" "}
              <button className="underline font-bold" onClick={load}>
                Retry
              </button>
            </p>
          ) : !report ? (
            <p role="status">Loading…</p>
          ) : (
            <>
              <p>
                Start at 1,000 Elo. Beating a higher-rated player earns more
                points. A draw can move your rating too. Casual games and solo
                practice never change Elo.
              </p>
              {report.history.length === 0 ? (
                <b>
                  {report.user.games
                    ? "Your next ranked result will appear here."
                    : "Complete a competitive game to see your first result."}
                </b>
              ) : (
                <>
                  <small>Latest results · up to 20</small>
                  {report.history.map((row, i) => {
                    const diff = row.after - row.before;
                    return (
                      <div className="rankEntry" key={i}>
                        <div>
                          <strong>{row.title}</strong>
                          <div>
                            {row.place ? (
                              `${row.duel ? "Live duel" : "Knockout"} #${row.place} of ${row.entrants}`
                            ) : (
                              <>
                                {row.score}–{row.opponent} vs {row.rival} (
                                {row.rivalRating})
                              </>
                            )}
                          </div>
                          <time dateTime={new Date(row.finished).toISOString()}>
                            {new Date(row.finished).toLocaleString(undefined, {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </time>
                          {row.roomCode && (
                            <a
                              className="block underline font-bold"
                              href={
                                "/?room=" + encodeURIComponent(row.roomCode)
                              }
                            >
                              Review {row.duel ? "duel" : "Knockout"}
                            </a>
                          )}
                        </div>
                        <div>
                          <b
                            className={
                              diff > 0
                                ? "text-green-800"
                                : diff < 0
                                  ? "text-red-800"
                                  : ""
                            }
                          >
                            {diff > 0 ? "+" : ""}
                            {diff} Elo
                          </b>
                          <div>
                            {row.before} → {row.after}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
