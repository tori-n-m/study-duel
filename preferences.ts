export const avatarNames = [
  "Knight",
  "Rocket",
  "Bird",
  "Cat",
  "Planet",
  "Bolt",
] as const;
export type Preferences = {
  avatar: (typeof avatarNames)[number];
  subject: string;
};
export type SubjectRating = { deck: string; rating: number; games: number };
