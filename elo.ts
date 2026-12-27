export const initialGames = 30;
export function elo(r: number, other: number, games: number, result: number) {
  return Math.round(
    (games < initialGames ? 32 : 16) *
      (result - 1 / (1 + 10 ** ((other - r) / 400))),
  );
}
