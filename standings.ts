// Rank ties before applying the display cutoff. Only the signed-in player
// can see their own record outside the first ten rows.
export function deckStandings(friendsOnly = false) {
  return `WITH scores AS (
  SELECT player,wins,draws,played,correct,3*wins+draws AS points,
         correct*1.0/played AS accuracy
  FROM standings WHERE deck=? ${friendsOnly ? "AND (player=? OR player IN (SELECT recipient FROM friendships WHERE sender=? AND accepted=1 UNION SELECT sender FROM friendships WHERE recipient=? AND accepted=1))" : ""}
), ranked AS (
  SELECT *, rank() OVER (ORDER BY points DESC, accuracy DESC) AS place,
    row_number() OVER (ORDER BY points DESC, accuracy DESC, player) AS position
  FROM scores
)
SELECT player,wins,draws,played,correct,points,place
FROM ranked WHERE position<=10 OR player=? ORDER BY position`;
}
