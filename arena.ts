import { updateSubject } from "./subjectRatings";
import { minimumLobbyTime, searchStatus } from "./liveTiming";
import { ensureInvitations } from "./social";
import type { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { elo, selectRound, shuffleChoices, shuffle, type Card } from "./game";
import { z } from "zod";

// Both history queries use a for the room and r for the player's rating.
const playerPlace =
  "(SELECT json_extract(value,'$.place') FROM json_each(a.state,'$.players') WHERE json_extract(value,'$.name')=r.player)";
export const finishColumns = `${playerPlace} AS place,
  json_array_length(a.state,'$.players') AS entrants,
  EXISTS(SELECT 1 FROM json_each(a.state,'$.players') other
    WHERE json_extract(other.value,'$.name')<>r.player
    AND json_extract(other.value,'$.place')=${playerPlace}) AS tied`;

type Player = {
  name: string;
  lives: number;
  score: number;
  out?: number;
  pick?: number;
  picks?: Record<number, number>;
  readyUntil?: number;
  delta?: number;
  streak?: number;
  place?: number;
};
type Room = {
  duel?: boolean;
  casual?: boolean;
  queueUntil?: number;
  skipSearch?: { name: string; until: number }[];
  rematch?: string;
  abandoned?: boolean;
  code: string;
  title: string;
  deck: string;
  level: string;
  players: Player[];
  cards: Card[];
  index: number;
  phase: "waiting" | "question" | "review" | "finished";
  until: number;
};
export const request = z.object({
  action: z.enum([
    "create",
    "random",
    "pauseSearch",
    "resumeSearch",
    "join",
    "view",
    "start",
    "answer",
    "leave",
    "ready",
    "unready",
    "remove",
    "rematch",
  ]),
  duel: z.boolean().optional(),
  casual: z.boolean().optional(),
  target: z.string().optional(),
  code: z.string().optional(),
  deck: z.string().optional(),
  level: z.enum(["Mixed", "Easy", "Medium", "Hard"]).default("Mixed"),
  index: z.number().int().optional(),
  choice: z.number().int().min(0).max(3).optional(),
});
type Input = z.infer<typeof request>;
// Older competitive Knockout rooms omit both optional mode flags.
export const randomRoomQuery = `SELECT state FROM rooms
  WHERE active=0 AND json_extract(state,'$.phase')='waiting'
  AND json_extract(state,'$.deck')=? AND json_extract(state,'$.level')=?
  AND coalesce(json_extract(state,'$.duel'),0)=?
  AND coalesce(json_extract(state,'$.casual'),0)=?
  AND json_extract(state,'$.queueUntil')>? AND json_extract(state,'$.until')>?`;

export function arena(
  db: DatabaseSync,
  orderChoices: (indices: number[]) => number[] = shuffle,
) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY, state TEXT, active INTEGER)",
  );
  // Keep completed games out of the scheduler and waiting-room indexes.
  db.exec(`
    CREATE TABLE IF NOT EXISTS subject_ratings(player TEXT,deck TEXT,rating INTEGER,games INTEGER,PRIMARY KEY(player,deck));
    CREATE INDEX IF NOT EXISTS rooms_random ON rooms(
      json_extract(state,'$.deck'), json_extract(state,'$.level'),
      coalesce(json_extract(state,'$.duel'),0), coalesce(json_extract(state,'$.casual'),0),
      json_extract(state,'$.queueUntil')
    ) WHERE active=0 AND json_extract(state,'$.phase')='waiting' AND json_extract(state,'$.queueUntil') IS NOT NULL;
    CREATE INDEX IF NOT EXISTS rooms_due ON rooms(json_extract(state,'$.until')) WHERE active=1;
    CREATE INDEX IF NOT EXISTS rooms_waiting ON rooms(json_extract(state,'$.until')) WHERE json_extract(state,'$.phase')='waiting';
  `);
  const randomRooms = db.prepare(randomRoomQuery);
  const dueRooms = db.prepare(
    "SELECT state FROM rooms WHERE active=1 AND json_extract(state,'$.until')<=?",
  );
  ensureInvitations(db);
  function joinLobby(room: Room, player: Player) {
    room.players.push(player);
    save(room);
    // A used invite must not reappear if the player leaves or is removed.
    db.prepare("DELETE FROM invitations WHERE room=? AND recipient=?").run(
      room.code,
      player.name,
    );
  }
  function current(name: string, now = Date.now()) {
    if (!name) return undefined;
    return db
      .prepare(
        `SELECT code,json_extract(state,'$.title') AS title,json_extract(state,'$.duel') AS duel,active,
        json_extract(state,'$.level') AS level, json_extract(state,'$.casual') AS casual
      FROM rooms WHERE (active=1 OR (json_extract(state,'$.phase')='waiting' AND json_extract(state,'$.until')>?))
      AND EXISTS(SELECT 1 FROM json_each(state,'$.players') WHERE json_extract(value,'$.name')=?)
      ORDER BY active DESC,rowid DESC LIMIT 1`,
      )
      .get(now, name);
  }
  const save = (r: Room) =>
    db
      .prepare("INSERT OR REPLACE INTO rooms VALUES(?,?,?)")
      .run(
        r.code,
        JSON.stringify(r),
        Number(r.phase === "question" || r.phase === "review"),
      );
  function noSubmissions(r: Room) {
    return r.players.every((p) =>
      Object.values(p.picks ?? {}).every((choice) => choice < 0),
    );
  }
  function finalQuestion(r: Room) {
    return r.index === 6 || r.players.filter((p) => p.lives).length < 2;
  }
  function finish(r: Room, now: number) {
    r.phase = "finished";
    if (noSubmissions(r)) {
      r.abandoned = true;
      for (const player of r.players) player.delta = 0;
      return;
    }
    const users = r.players.map(
      (p) =>
        db
          .prepare("SELECT rating,games FROM users WHERE name=?")
          .get(p.name) as { rating: number; games: number },
    );
    const rank = (p: Player) => (p.out ?? 8) * 10 + p.score;
    if (!r.casual)
      updateSubject(
        db,
        r.deck,
        r.players.map((p) => ({ name: p.name, score: rank(p) })),
      );
    r.players.forEach((p, i) => {
      const u = users[i],
        count = users.length - 1;
      const rivals = r.players.filter((q) => q !== p);
      p.place = 1 + rivals.filter((q) => rank(q) > rank(p)).length;
      // Sum integers first so halfway values cannot drift below the rounding boundary.
      let totalChange = 0,
        totalRating = 0;
      users.forEach((v, j) => {
        if (i !== j) {
          totalRating += v.rating;
          totalChange += elo(
            u.rating,
            v.rating,
            u.games,
            (Math.sign(rank(p) - rank(r.players[j])) + 1) / 2,
          );
        }
      });
      if (r.casual) return;
      p.delta = Math.round(totalChange / count);
      db.prepare("INSERT INTO ratings VALUES(?,?,?,?,?,?)").run(
        p.name,
        r.code,
        u.rating,
        u.rating + p.delta,
        Math.round(totalRating / count),
        now,
      );
      const updated = db
        .prepare(
          "UPDATE users SET rating=rating+?,games=games+1,streak=CASE WHEN ? THEN streak+1 ELSE 0 END WHERE name=? RETURNING streak",
        )
        .get(
          p.delta,
          Number(p.place === 1 && rivals.every((q) => rank(q) < rank(p))),
          p.name,
        );
      p.streak = Number(updated!.streak);
    });
  }
  function ask(r: Room, time: number) {
    r.phase = "question";
    r.until = time + 15000;
    r.index++;
    for (const p of r.players) {
      delete p.pick;
      if (p.lives)
        db.prepare("INSERT OR REPLACE INTO exposure VALUES(?,?,?)").run(
          p.name,
          r.deck,
          r.cards[r.index].prompt,
        );
    }
  }
  function questionStats(r: Room, index: number) {
    if (r.duel) return;
    const picks = r.players
      .map((p) => p.picks?.[index])
      .filter((choice) => choice !== undefined);
    if (!picks.length) return;
    return {
      total: picks.length,
      correct: picks.filter((choice) => choice === r.cards[index].answer)
        .length,
      timedOut: picks.filter((choice) => choice === -1).length,
    };
  }
  function advance(r: Room, now: number) {
    while (r.phase === "question" || r.phase === "review") {
      const alive = r.players.filter((p) => p.lives);
      if (r.phase === "question") {
        if (now < r.until && alive.some((p) => p.pick === undefined)) break;
        for (const p of alive) {
          (p.picks ??= {})[r.index] = p.pick ?? -1;
          if (p.pick === r.cards[r.index].answer) p.score++;
          else if (!r.duel && --p.lives === 0) p.out = r.index + 1;
        }
        r.phase = "review";
        r.until = Math.min(now, r.until) + 4500;
      } else {
        if (now < r.until) break;
        if (finalQuestion(r)) finish(r, now);
        else ask(r, r.until);
      }
      save(r);
    }
  }
  function transaction<T>(fn: () => T) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const value = fn();
      db.exec("COMMIT");
      return value;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function tick(now = Date.now()) {
    for (const row of dueRooms.all(now)) {
      const r: Room = JSON.parse(String(row.state));
      transaction(() => advance(r, now));
    }
  }
  function play(
    name: string,
    b: Input,
    now = Date.now(),
    otherIdentity?: string,
  ) {
    return transaction(() => {
      const player = { name, lives: 3, score: 0 };
      // The server supplies the other authenticated identity on this browser.
      const occupied = (room: Room) =>
        !!otherIdentity && room.players.some((p) => p.name === otherIdentity);
      const duplicate = "This browser already has a player in that room.";
      if (b.action === "create" || b.action === "random") {
        if (current(name, now))
          return {
            error: "You already have a live room. Return home to resume it.",
          };
        const d = db
          .prepare("SELECT title,cards FROM decks WHERE owner IS NULL AND id=?")
          .get(b.deck ?? "");
        if (!d) return { error: "Choose a shared subject." };
        const cards = (JSON.parse(String(d.cards)) as Card[]).filter(
          (c) => b.level === "Mixed" || c.level === b.level,
        );
        if (cards.length < 7) return { error: "Choose another difficulty." };
        if (b.action === "random") {
          const candidates = randomRooms.all(
            b.deck!,
            b.level,
            Number(!!b.duel),
            Number(!!b.casual),
            now,
            now + minimumLobbyTime,
          );
          const options = candidates
            .map((row) => JSON.parse(String(row.state)) as Room)
            .filter(
              (r) =>
                !occupied(r) &&
                !r.skipSearch?.some(
                  (entry) => entry.name === name && entry.until > now,
                ) &&
                r.players.length < (r.duel ? 2 : 16),
            );
          if (options.length) {
            // Never delay a match for Elo. When several competitive rooms
            // are already available, prefer the closest average rating.
            // At equal Elo distance (or in casual play), give a lone host
            // a second player first. Earlier lobby deadlines break ties.
            const candidates = shuffle(options).sort(
              (a, b) =>
                Number(b.players.length === 1) -
                  Number(a.players.length === 1) || a.until - b.until,
            );
            let match = candidates[0];
            if (!b.casual && candidates.length > 1) {
              const ratings = new Map(
                db
                  .prepare(
                    "SELECT name,rating FROM users WHERE name IN (SELECT value FROM json_each(?))",
                  )
                  .all(
                    JSON.stringify([
                      name,
                      ...candidates.flatMap((room) =>
                        room.players.map((p) => p.name),
                      ),
                    ]),
                  )
                  .map((row) => [String(row.name), Number(row.rating)]),
              );
              const target = ratings.get(name) ?? 1000;
              // An even average can hide a room of very mismatched opponents.
              // Compare individual distances only when the average gaps tie.
              const fit = (room: Room) => {
                let sum = 0,
                  distance = 0;
                for (const player of room.players) {
                  const difference =
                    (ratings.get(player.name) ?? 1000) - target;
                  sum += difference;
                  distance += Math.abs(difference);
                }
                return {
                  room,
                  gap: Math.abs(sum) / room.players.length,
                  distance: distance / room.players.length,
                };
              };
              match = candidates
                .map(fit)
                .reduce((best, next) =>
                  next.gap < best.gap ||
                  (next.gap === best.gap && next.distance < best.distance)
                    ? next
                    : best,
                ).room;
            }
            joinLobby(match, player);
            return { code: match.code };
          }
        }
        const code = randomBytes(5).toString("hex").toUpperCase();
        save({
          code,
          title: String(d.title),
          deck: b.deck!,
          duel: b.duel,
          casual: b.casual,
          queueUntil: b.action === "random" ? now + 12000 : undefined,
          level: b.level,
          players: [player],
          cards: [],
          index: -1,
          phase: "waiting",
          until: now + 1800000,
        });
        return { code };
      }
      const row = db
        .prepare("SELECT state FROM rooms WHERE code=?")
        .get(b.code ?? "");
      if (!row) return { error: "Room not found." };
      const r: Room = JSON.parse(String(row.state));
      advance(r, now);
      if (b.action === "rematch") {
        if (r.phase !== "finished" || !r.players.some((p) => p.name === name))
          return {
            error: "Only players from a finished game can request a rematch.",
          };
        const prior =
          r.rematch &&
          db.prepare("SELECT state FROM rooms WHERE code=?").get(r.rematch);
        let next: Room | undefined = prior
          ? JSON.parse(String(prior.state))
          : undefined;
        if (next && next.phase !== "waiting")
          return { error: "That rematch has already started." };
        if (next && now >= next.until) next = undefined;
        if (next?.players.some((p) => p.name === name))
          return { nextRoom: next.code };
        if (current(name, now))
          return { error: "Finish or leave your other live room first." };
        if (!next) {
          if (r.players[0].name !== name)
            return {
              error:
                "The host hasn’t opened a rematch yet. Try again once they do.",
            };
          next = {
            code: randomBytes(5).toString("hex").toUpperCase(),
            deck: r.deck,
            duel: r.duel,
            casual: r.casual,
            title: r.title,
            level: r.level,
            players: [],
            cards: [],
            phase: "waiting",
            index: -1,
            until: now + 1800000,
          };
          // latest() uses the row id assigned at finish. Linking an older
          // result to a rematch must not move it above newer results.
          db.prepare(
            "UPDATE rooms SET state=json_set(state,'$.rematch',?) WHERE code=?",
          ).run(next.code, r.code);
        }
        if (occupied(next)) return { error: duplicate };
        if (next.players.length >= (next.duel ? 2 : 16))
          return { error: "The rematch is full." };
        joinLobby(next, player);
        return { nextRoom: next.code };
      }
      const waiting = r.phase === "waiting";
      if (waiting && now >= r.until) return { error: "Lobby expired." };
      let me = r.players.find((p) => p.name === name);
      if (!me) {
        if (!waiting || r.players.length >= (r.duel ? 2 : 16))
          return { error: "Room full or already started." };
        if (b.action === "view")
          return {
            invite: true,
            ...searchStatus(r.queueUntil, r.until, now),
            occupancy: r.players.length,
            deadline: r.until,
            remaining: r.until - now,
            title: r.title,
            level: r.level,
            host: r.players[0].name,
            duel: r.duel,
            casual: r.casual,
          };
        if (b.action === "join" && occupied(r)) return { error: duplicate };
        if (b.action !== "join") return { error: "Join the room first." };
        if (current(name, now))
          return {
            error:
              "Finish or leave your other live room first. You can resume it from home.",
          };
        me = player;
        joinLobby(r, me);
      }
      if (b.action === "pauseSearch" || b.action === "resumeSearch") {
        if (!waiting || me !== r.players[0] || r.queueUntil === undefined)
          return {
            error: "Only the host of a random lobby can change matchmaking.",
          };
        // Zero retains the random lobby identity without renewing the search on view.
        r.queueUntil = b.action === "pauseSearch" ? 0 : now + 12000;
        save(r);
      }
      // Avoid immediately matching someone back into the same lobby.
      // A deliberate invitation or code join still works.
      function skipNextSearch(playerName: string) {
        if (r.queueUntil === undefined) return;
        r.skipSearch = (r.skipSearch ?? []).filter(
          (entry) => entry.until > now && entry.name !== playerName,
        );
        r.skipSearch.push({ name: playerName, until: now + 60000 });
      }
      if (b.action === "leave" && waiting) {
        skipNextSearch(name);
        if (me === r.players[0]) {
          db.prepare("DELETE FROM invitations WHERE room=?").run(r.code);
          // The departing host's heartbeat says nothing about the successor.
          // Wait for their first view before offering this lobby to strangers.
          if (r.queueUntil) r.queueUntil = -1;
        }
        r.players = r.players.filter((p) => p !== me);
        if (r.players.length) save(r);
        else db.prepare("DELETE FROM rooms WHERE code=?").run(r.code);
        return { left: true };
      }
      if (
        waiting &&
        me === r.players[0] &&
        r.queueUntil &&
        r.queueUntil - now < 7000 &&
        b.action === "view"
      ) {
        r.queueUntil = now + 12000;
        save(r);
      }
      const ready = (p: Player) => (p.readyUntil ?? 0) > now;
      if (waiting && me !== r.players[0]) {
        if (b.action === "unready") {
          delete me.readyUntil;
          save(r);
        }
        if (
          b.action === "ready" ||
          (b.action === "view" && ready(me) && me.readyUntil! - now < 6000)
        ) {
          me.readyUntil = now + 10000;
          save(r);
        }
      }
      if (b.action === "remove") {
        const guest = r.players.find((p) => p.name === b.target);
        if (
          !waiting ||
          me !== r.players[0] ||
          !guest ||
          guest === me ||
          ready(guest)
        )
          return {
            error: "Only the host can remove an unready guest before play.",
          };
        skipNextSearch(guest.name);
        r.players = r.players.filter((p) => p !== guest);
        save(r);
      }
      if (b.action === "start" && waiting) {
        if (me !== r.players[0] || r.players.length < 2)
          return {
            error: "Only the host can start with at least two players.",
          };
        if (!r.players.slice(1).every(ready))
          return { error: "Wait for every guest to confirm they are ready." };
        // Only draw once the final roster is known. Prefer questions nobody
        // has seen, then minimize repeat viewers and break ties by recency.
        const deck = db
          .prepare("SELECT cards FROM decks WHERE owner IS NULL AND id=?")
          .get(r.deck);
        if (!deck) return { error: "Deck unavailable." };
        const pool = (JSON.parse(String(deck.cards)) as Card[]).filter(
          (card) => r.level === "Mixed" || card.level === r.level,
        );
        if (pool.length < 7) return { error: "Choose another difficulty." };
        const repeats = db
          .prepare(
            `SELECT question FROM exposure
          WHERE deck=? AND player IN (SELECT value FROM json_each(?))
          GROUP BY question ORDER BY COUNT(DISTINCT player), MAX(rowid)`,
          )
          .all(r.deck, JSON.stringify(r.players.map((p) => p.name)));
        const seen = new Map(
          repeats.map((row, i) => [String(row.question), i + 1]),
        );
        r.cards = selectRound(
          pool.map((card) => ({
            card,
            difficulty: 1000,
            seen: seen.get(card.prompt) ?? 0,
          })),
          1000,
        ).map((card) => shuffleChoices(card, orderChoices));
        // No new guest can accept an invitation after the roster locks.
        db.prepare("DELETE FROM invitations WHERE room=?").run(r.code);
        delete r.skipSearch;
        ask(r, now);
        save(r);
      }
      if (
        b.action === "answer" &&
        r.phase === "question" &&
        me.lives &&
        me.pick === undefined &&
        b.index === r.index &&
        b.choice !== undefined &&
        b.choice < r.cards[r.index].choices.length
      ) {
        me.pick = b.choice;
        save(r);
        advance(r, now);
      }
      const card = r.cards[r.index],
        review = r.phase === "review",
        done = r.phase === "finished";
      const rival = r.duel ? r.players.find((p) => p.name !== name) : undefined;
      function rivalScored(index: number) {
        const pick = rival?.picks?.[index];
        return pick === undefined ? undefined : pick === r.cards[index].answer;
      }
      return {
        rivalScored: review ? rivalScored(r.index) : undefined,
        questionStats: review ? questionStats(r, r.index) : undefined,
        title: r.title,
        level: r.level,
        phase: r.phase,
        duel: r.duel,
        casual: r.casual,
        ...searchStatus(r.queueUntil, r.until, now),
        abandoned: review && finalQuestion(r) ? noSubmissions(r) : r.abandoned,
        rating:
          done && !r.abandoned && !r.casual
            ? db
                .prepare(
                  "SELECT before,after,rival_rating AS average FROM ratings WHERE player=? AND match_id=?",
                )
                .get(name, r.code)
            : undefined,
        index: r.index,
        remaining: r.until - now,
        host: r.players[0].name,
        streak: me.streak,
        players: r.players.map(({ pick, picks, readyUntil, streak, ...p }) => ({
          ready: (readyUntil ?? 0) > now,
          readyExpired:
            waiting &&
            p.name !== r.players[0].name &&
            readyUntil !== undefined &&
            readyUntil <= now,
          ...p,
          locked: pick !== undefined,
        })),
        pick: me.pick,
        ...(done && me.picks
          ? {
              review: Object.entries(me.picks).map(([key, choice]) => {
                const i = Number(key),
                  c = r.cards[i];
                return {
                  number: i + 1,
                  rivalScored: rivalScored(i),
                  questionStats: questionStats(r, i),
                  choices: c.choices,
                  prompt: c.prompt,
                  selected: c.choices[choice] ?? null,
                  answer: c.choices[c.answer],
                  correct: choice === c.answer,
                  why: c.why,
                };
              }),
            }
          : {}),
        ...(card && !done && (me.lives || (review && me.out === r.index + 1))
          ? {
              prompt: card.prompt,
              choices: card.choices,
              ...(review ? { answer: card.answer, why: card.why } : {}),
            }
          : {}),
      };
    });
  }
  function latest(name: string) {
    if (!name) return undefined;
    return db
      .prepare(
        `SELECT code,json_extract(state,'$.title') AS title,
      json_extract(state,'$.duel') AS duel,json_extract(state,'$.casual') AS casual
      FROM rooms WHERE active=0 AND json_extract(state,'$.phase')='finished'
      AND NOT coalesce(json_extract(state,'$.abandoned'),0)
      AND EXISTS(SELECT 1 FROM json_each(state,'$.players') WHERE json_extract(value,'$.name')=?)
      ORDER BY rowid DESC LIMIT 1`,
      )
      .get(name);
  }
  function recentRatings(
    name: string,
    reviewPin?: (code: string) => string | undefined,
  ) {
    if (!name) return [];
    return db
      .prepare(
        `SELECT ${finishColumns}, a.code AS internalCode, json_extract(a.state,'$.title') AS title,
      json_extract(a.state,'$.duel') AS duel, json_extract(a.state,'$.level') AS level,
      r.rival_rating AS rivalRating, r.before, r.after, r.finished
      FROM ratings r JOIN rooms a ON a.code=r.match_id
      WHERE r.player=? ORDER BY r.rowid DESC LIMIT 5`,
      )
      .all(name)
      .map(({ internalCode, ...row }) => {
        const pin = reviewPin?.(String(internalCode));
        return pin ? { ...row, reviewPin: pin } : row;
      });
  }
  return { tick, play, current, latest, recentRatings };
}
