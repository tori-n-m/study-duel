import { Trophy } from "lucide-react";
import { division, divisionRanges, careerMilestones } from "./divisions";
export function Division({ rating, games }: { rating: number; games: number }) {
  const rank = division(rating, games);
  const badges = careerMilestones(games);
  const next = badges.find((badge) => !badge.earned);
  return (
    <section className="division" aria-label="Competitive division">
      <strong>
        <Trophy size={18} aria-hidden />
        {rank.title}
      </strong>
      <div>{rank.hint}</div>
      {rank.progress !== undefined && (
        <progress
          max={200}
          value={rank.progress}
          aria-label="Division progress"
          aria-valuetext={rank.hint}
        />
      )}
      <details>
        <summary>
          Career badges ({badges.filter((b) => b.earned).length}/{badges.length}
          ) · Divisions
        </summary>
        {next ? (
          <div className="my-3">
            Next badge · {next.name} · {games} of {next.at} competitive{" "}
            {next.at === 1 ? "game" : "games"}
            <progress
              aria-label={"Progress toward " + next.name}
              aria-valuetext={games + " of " + next.at + " completed"}
              value={games}
              max={next.at}
            />
          </div>
        ) : (
          <p className="my-3 font-bold">All career badges earned!</p>
        )}
        {badges.map((b) => (
          <div key={b.at} className="badgeRow">
            <strong>{b.name}</strong>
            {b.earned ? "Earned" : b.at - games + " to go"} · {b.at}{" "}
            {b.at === 1 ? "game" : "games"}
          </div>
        ))}
        <div>
          Badges count completed competitive games. Your division follows your
          current Elo.
        </div>
        <h3 className="mt-3 font-bold">Division requirements</h3>
        <div role="list" aria-label="Divisions">
          {divisionRanges.map(({ title, min, max }) => (
            <div
              role="listitem"
              key={title}
              className="badgeRow"
              aria-current={rank.title === title ? "step" : undefined}
            >
              <strong>
                {title}
                {rank.title === title && " · You"}
              </strong>
              {min === null
                ? "Up to " + max
                : max === null
                  ? min + "+"
                  : min + "–" + max}{" "}
              Elo
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
