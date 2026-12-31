const tiers = ["Bronze", "Silver", "Gold", "Platinum", "Diamond", "Master"];
export const divisionRanges = tiers.map((title, index) => ({
  title,
  min: index === 0 ? null : 800 + index * 200,
  max: index === tiers.length - 1 ? null : 999 + index * 200,
}));
export function division(rating: number, games: number) {
  if (!games)
    return {
      title: "Unranked",
      hint: "Finish a competitive game to earn your first division.",
    };
  const index = Math.max(
    0,
    Math.min(tiers.length - 1, Math.floor((rating - 800) / 200)),
  );
  const next = tiers[index + 1];
  const target = 1000 + index * 200;
  return {
    title: tiers[index],
    hint: next
      ? target - rating + " Elo to " + next
      : "Highest division reached",
    progress: next ? Math.max(0, 200 + rating - target) : 200,
  };
}
export function careerMilestones(games: number) {
  return [
    { at: 1, name: "First match" },
    { at: 10, name: "Regular" },
    { at: 50, name: "Veteran" },
    { at: 100, name: "Centurion" },
  ].map((m) => ({ ...m, earned: games >= m.at }));
}
