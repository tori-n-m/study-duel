import { Trophy } from "lucide-react";
import { division, careerMilestones } from "./divisions";
export function Division({ rating, games }: { rating: number; games: number }) {
  const rank = division(rating, games);
  const badges = careerMilestones(games);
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
        />
      )}
      <details>
        <summary>
          Career badges ({badges.filter((b) => b.earned).length}/{badges.length}
          )
        </summary>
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
      </details>
    </section>
  );
}
