import { seasonProgress, nextSeason, qualifyingGames } from "./seasons";
import { Division } from "./Division";
import { careerMilestones, division } from "./divisions";
import { elo, initialGames } from "./elo";
import { useEffect, useRef, useState } from "react";
import { Trophy, X, ChevronDown } from "lucide-react";
export function useHistorySubject(
  rows: { title: string }[],
  label = "Filter results by subject",
  matching?: { title: string }[],
) {
  const [selected, choose] = useState("");
  const titles = [...new Set(rows.map((row) => row.title))].sort((a, b) =>
    a.localeCompare(b),
  );
  const subject =
    titles.length > 1 && titles.includes(selected) ? selected : "";
  const subjectSelect = useRef<HTMLSelectElement>(null);
  const picker = titles.length > 1 && (
    <select
      ref={subjectSelect}
      aria-label={label}
      className="w-full min-w-0 rounded-lg border p-3 mb-2 font-bold"
      value={subject}
      onChange={(e) => choose(e.target.value)}
    >
      <option value="">
        All subjects{matching && " (" + matching.length + ")"}
      </option>
      {titles.map((title) => (
        <option key={title} value={title}>
          {title}
          {matching &&
            " (" + matching.filter((row) => row.title === title).length + ")"}
        </option>
      ))}
    </select>
  );
  const clearFilters = (
    resetFormat: () => void,
    activeFormat?: React.RefObject<HTMLElement | null>,
  ) =>
    (subject || activeFormat) && (
      <button
        type="button"
        className="block py-3 font-bold underline"
        onClick={() => {
          choose("");
          resetFormat();
          (subject ? subjectSelect : activeFormat)?.current?.focus();
        }}
      >
        Clear history filters
      </button>
    );
  return { subject, picker, clearFilters, reset: () => choose("") };
}
type Report = {
  friendSeason?: { name: string; best: number; place: number }[];
  seasons?: {
    start: number;
    games: number;
    change: number;
    peak: number | null;
  }[];
  user: { name: string; rating: number; games: number; streak: number };
  history: {
    title: string;
    before: number;
    after: number;
    place?: number;
    tied?: number;
    entrants?: number;
    roomCode?: string;
    matchId?: string;
    duel?: number;
    level?: string;
    rivalRating: number;
    rival: string;
    score: number;
    opponent: number;
    finished: number;
  }[];
};
export function CompetitiveRecord({
  games,
}: {
  games: {
    place?: number;
    tied?: number;
    duel?: number;
    score?: number;
    opponent?: number;
  }[];
}) {
  let wins = 0,
    draws = 0,
    losses = 0;
  for (const game of games) {
    let outcome: number;
    if (game.place && game.duel)
      outcome = game.tied ? 0 : game.place === 1 ? 1 : -1;
    else if (!game.place && game.score != null && game.opponent != null)
      outcome = game.score - game.opponent;
    else continue;
    if (outcome > 0) wins++;
    else if (outcome < 0) losses++;
    else draws++;
  }
  const knockout = games.filter((g) => !g.duel && g.place);
  const first = knockout.filter((g) => g.place === 1);
  const shared = first.filter((g) => g.tied).length;
  return (
    <>
      {wins + draws + losses > 0 && (
        <span className="block">
          Duels · {wins} {wins === 1 ? "win" : "wins"} · {draws}{" "}
          {draws === 1 ? "draw" : "draws"} · {losses}{" "}
          {losses === 1 ? "loss" : "losses"}
        </span>
      )}
      {knockout.length > 0 && (
        <span className="block">
          Knockout · First place in {first.length} of {knockout.length}
          {shared > 0 && " (" + shared + " shared)"}
          {!first.length &&
            " · Best #" + Math.min(...knockout.map((g) => g.place!))}
        </span>
      )}
    </>
  );
}
export function MatchContext({
  game,
}: {
  game: { level?: string; duel?: number; rivalRating?: number };
}) {
  const { level, duel, rivalRating } = game;
  const opponent =
    rivalRating == null
      ? ""
      : (duel ? "Opponent" : "Opponent average") + " · " + rivalRating + " Elo";
  if (!level && !opponent) return null;
  return (
    <small className="block">
      {[level, opponent].filter(Boolean).join(" · ")}
    </small>
  );
}
export function DuelEstimate({
  user,
}: {
  user: Pick<Report["user"], "rating" | "games">;
}) {
  const [offset, setOffset] = useState(0);
  const [projected, showProjected] = useState(false);
  const opponent = user.rating + offset;
  const remaining = Math.max(0, initialGames - user.games);
  const points = (result: number) => {
    const delta = elo(user.rating, opponent, user.games, result);
    return (delta > 0 ? "+" : "") + delta;
  };
  return (
    <details className="mb-4">
      <summary className="cursor-pointer font-bold py-2">
        Preview your next duel’s Elo
      </summary>
      <label>
        Example opponent
        <select
          className="block w-full rounded-lg border p-3 my-2"
          value={offset}
          onChange={(e) => setOffset(Number(e.target.value))}
        >
          {[-200, 0, 200].map((n) => (
            <option key={n} value={n}>
              {user.rating + n} Elo ·{" "}
              {n === 0 ? "Equal rating" : n > 0 ? "200 higher" : "200 lower"}
            </option>
          ))}
        </select>
      </label>
      <div aria-live="polite" aria-atomic="true" className="font-bold">
        {projected ? (
          ["Win", "Draw", "Loss"].map((label, i) => {
            const result = 1 - i / 2;
            const after =
              user.rating + elo(user.rating, opponent, user.games, result);
            return (
              <div key={label}>
                {label} · {after} Elo ({points(result)}) ·{" "}
                {division(after, user.games + 1).title}
              </div>
            );
          })
        ) : (
          <p>
            Win {points(1)} · Draw {points(0.5)} · Loss {points(0)} Elo
          </p>
        )}
      </div>
      <label className="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          checked={projected}
          onChange={(e) => showProjected(e.target.checked)}
        />
        Show projected ratings and divisions
      </label>
      <p>
        {remaining
          ? "Your rating adjusts faster for " +
            remaining +
            " more competitive " +
            (remaining === 1 ? "game." : "games.")
          : "After " +
            initialGames +
            " competitive games, your rating adjusts more gradually."}{" "}
        Knockout averages the changes against all opponents.
      </p>
    </details>
  );
}
export function RatingHistory({
  rating,
  review,
  refresh,
}: {
  rating: number;
  review: (id: string) => void;
  refresh: () => Promise<Report>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [report, set] = useState<Report>();
  const [error, fail] = useState(false);
  const formatSelect = useRef<HTMLSelectElement>(null);
  const [format, chooseFormat] = useState("All formats");
  const history = report?.history ?? [];
  const currentMonth = report?.seasons?.[0];
  const rollover = currentMonth && nextSeason(currentMonth.start);
  const category = (row: Report["history"][number]) =>
    !row.place ? "On-demand duels" : row.duel ? "Live duels" : "Knockout";
  const formats = [...new Set(history.map(category))];
  const inFormat = history.filter(
    (row) => format === "All formats" || category(row) === format,
  );
  const { subject, picker, reset, clearFilters } = useHistorySubject(
    history,
    undefined,
    inFormat,
  );
  const inSubject = history.filter((row) => !subject || row.title === subject);
  const shown = inFormat.filter((row) => !subject || row.title === subject);
  const change = shown.reduce((sum, row) => sum + row.after - row.before, 0);
  const request = useRef(0);
  useEffect(() => {
    if (!error) return;
    const failedRequest = request.current;
    const reconnect = () => {
      if (
        dialog.current?.open &&
        !document.hidden &&
        navigator.onLine &&
        request.current === failedRequest
      )
        void load();
    };
    window.addEventListener("online", reconnect);
    document.addEventListener("visibilitychange", reconnect);
    return () => {
      window.removeEventListener("online", reconnect);
      document.removeEventListener("visibilitychange", reconnect);
    };
  }, [error, refresh]);
  async function load() {
    const id = ++request.current;
    chooseFormat("All formats");
    reset();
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
              <Division {...report.user} />
              {report.seasons && (
                <details className="mb-3">
                  <summary className="cursor-pointer font-bold py-3">
                    Monthly seasons
                  </summary>
                  {report.seasons.map((month) => (
                    <div
                      key={month.start}
                      className="rounded-xl bg-slate-50 p-3 mb-2"
                    >
                      <strong>
                        {new Date(month.start).toLocaleDateString(undefined, {
                          month: "long",
                          year: "numeric",
                          timeZone: "UTC",
                        })}
                      </strong>
                      <div>
                        {month.games
                          ? month.games +
                            (month.games === 1 ? " game" : " games") +
                            " · " +
                            (month.change > 0 ? "+" : "") +
                            month.change +
                            " Elo · Peak " +
                            month.peak
                          : "No competitive games"}
                      </div>
                    </div>
                  ))}
                  <div>
                    All competitive games count. Your rating carries over.
                    {rollover && (
                      <div>
                        Next season ·{" "}
                        <time dateTime={rollover.toISOString()}>
                          {rollover.toLocaleString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                            timeZoneName: "short",
                          })}
                        </time>
                      </div>
                    )}
                  </div>
                  {report.friendSeason && (
                    <section aria-label="Friends this month" className="mt-3">
                      <strong>Friends this month</strong>
                      {currentMonth && currentMonth.games < qualifyingGames && (
                        <progress
                          className="block w-full"
                          aria-label="Monthly qualification"
                          max={qualifyingGames}
                          value={currentMonth.games}
                          aria-valuetext={
                            currentMonth.games +
                            " of " +
                            qualifyingGames +
                            " games"
                          }
                        />
                      )}
                      <p>
                        <b>
                          {seasonProgress(
                            report.seasons[0]?.games ?? 0,
                            report.friendSeason,
                            report.user.name,
                          )}
                        </b>{" "}
                        We show the top five and your place. Each player’s best
                        post-game Elo this month determines their rank. Ties
                        share a rank.
                      </p>
                      {report.friendSeason.map((row) => (
                        <div key={row.name} className="subjectStat">
                          <strong>
                            #{row.place} ·{" "}
                            {row.name === report.user.name ? "You" : row.name}
                          </strong>
                          <div>{row.best} Elo</div>
                        </div>
                      ))}
                      {!report.friendSeason.length && (
                        <div>No qualifying scores yet.</div>
                      )}
                    </section>
                  )}
                </details>
              )}
              <DuelEstimate user={report.user} />
              {report.history.length === 0 ? (
                <b>
                  {report.user.games
                    ? "Your next ranked result will appear here."
                    : "Complete a competitive game to see your first result."}
                </b>
              ) : (
                <>
                  {formats.length > 1 && (
                    <select
                      ref={formatSelect}
                      aria-label="Filter competitive results"
                      className="w-full rounded-lg border p-3 mb-2 font-bold"
                      value={format}
                      onChange={(e) => chooseFormat(e.target.value)}
                    >
                      {["All formats", ...formats].map((label) => (
                        <option key={label} value={label}>
                          {label} (
                          {
                            inSubject.filter(
                              (row) =>
                                label === "All formats" ||
                                category(row) === label,
                            ).length
                          }
                          )
                        </option>
                      ))}
                    </select>
                  )}
                  {picker}
                  {clearFilters(
                    () => chooseFormat("All formats"),
                    format !== "All formats" ? formatSelect : undefined,
                  )}
                  <small role="status">
                    {!shown.length && "No games match both filters. "}
                    {shown.length} of the last {history.length}{" "}
                    {history.length === 1 ? "game" : "games"} ·{" "}
                    {change > 0 ? "+" : ""}
                    {change} Elo
                    <CompetitiveRecord games={shown} />
                  </small>
                  {shown.map((row, i) => {
                    const diff = row.after - row.before;
                    // Filters hide games without changing their career position.
                    const games = report.user.games - history.indexOf(row);
                    const badge = careerMilestones(games).find(
                      (b) => b.at === games,
                    );
                    const from = division(row.before, games - 1).title;
                    const to = division(row.after, games).title;
                    return (
                      <div className="rankEntry" key={i}>
                        <div>
                          <strong>{row.title}</strong>
                          {games > 0 && from !== to && (
                            <small className="block font-bold">
                              {games === 1
                                ? "First division · " + to
                                : from + " → " + to}
                            </small>
                          )}
                          {badge && (
                            <small className="block font-bold">
                              Badge earned · {badge.name}
                            </small>
                          )}
                          <div>
                            {row.place ? (
                              `${row.duel ? "Live duel" : "Knockout"} ${row.tied ? "tied for " : ""}#${row.place} of ${row.entrants}`
                            ) : (
                              <>
                                {row.score}–{row.opponent} vs {row.rival} (
                                {row.rivalRating})
                              </>
                            )}
                          </div>
                          {row.place ? (
                            <MatchContext game={row} />
                          ) : (
                            row.level && (
                              <small className="block">{row.level}</small>
                            )
                          )}
                          <time dateTime={new Date(row.finished).toISOString()}>
                            {new Date(row.finished).toLocaleString(undefined, {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </time>
                          {row.matchId && !row.place && !row.roomCode && (
                            <button
                              type="button"
                              className="block underline font-bold min-h-11 text-left"
                              aria-label={
                                "Review duel on " +
                                row.title +
                                " against " +
                                row.rival
                              }
                              onClick={() => review(row.matchId!)}
                            >
                              Review duel
                            </button>
                          )}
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
