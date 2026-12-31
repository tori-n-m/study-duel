import { updateSubject } from "./subjectRatings";
import { it, expect } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { arena, request, randomRoomQuery } from "./arena";
function setup(size = 7) {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE users(name TEXT,rating INTEGER,games INTEGER,streak INTEGER);
 INSERT INTO users VALUES('a',1000,0,0),('b',1000,0,0),('c',1000,0,0);
 CREATE TABLE exposure(player,deck,question);
 CREATE TABLE decks(id,title,cards,owner);
 CREATE TABLE ratings(player,match_id,before,after,rival_rating,finished,PRIMARY KEY(player,match_id));`);
  db.prepare("INSERT INTO decks VALUES('x','Test',?,NULL)").run(
    JSON.stringify(
      Array.from({ length: size }, (_, i) => ({
        prompt: "Q" + i,
        answer: 0,
        choices: ["a", "b", "c", "d"],
        level: "Easy",
      })),
    ),
  );
  const game = arena(db, (indices) => indices);
  const { code } = game.play(
    "a",
    request.parse({ action: "create", deck: "x" }),
    0,
  );
  const act = (name: string, action: string, time = 0, index = 0, choice = 0) =>
    game.play(name, request.parse({ action, code, index, choice }), time);
  act("b", "join");
  act("b", "ready");
  return { act, db, game };
}
it("locks one answer, hides keys, eliminates after three misses and settles just once", () => {
  const { act, db, game } = setup();
  expect(act("b", "start")).toHaveProperty("error");
  expect(act("a", "start")).not.toHaveProperty("answer");
  expect(act("c", "join")).toHaveProperty("error");
  for (let i = 0; i < 3; i++) {
    const t = i * 5000 + 1;
    expect(act("a", "answer", t, i)).not.toHaveProperty("answer");
    expect(act("a", "answer", t, i, 1)).toHaveProperty("pick", 0);
    expect(act("b", "answer", t, i, 1)).toHaveProperty("answer", 0);
  }
  game.tick(15000);
  expect(act("b", "view", 16000)).toMatchObject({
    phase: "finished",
    players: [{ delta: 16 }, { lives: 0, delta: -16 }],
  });
  db.exec("UPDATE users SET streak=8 WHERE name='a'");
  const replay = act("a", "view", 17000);
  expect(replay).toMatchObject({ streak: 1 });
  expect(act("b", "view", 17000)).toMatchObject({ streak: 0 });
  if ("players" in replay)
    for (const player of replay.players ?? [])
      expect(player).not.toHaveProperty("streak");
  arena(db).tick(999999);
  expect(db.prepare("SELECT * FROM ratings").all()).toHaveLength(2);
  expect(
    db.prepare("SELECT * FROM subject_ratings ORDER BY player").all(),
  ).toEqual([
    { player: "a", deck: "x", rating: 1016, games: 1 },
    { player: "b", deck: "x", rating: 984, games: 1 },
  ]);
});
it("handles timeouts and server recovery without a client", () => {
  const { act, db } = setup();
  act("a", "start");
  db.exec("UPDATE users SET rating=1400,streak=5 WHERE name='a'");
  arena(db).tick(90000);
  expect(
    db.prepare("SELECT rating,streak,games FROM users WHERE name='a'").get(),
  ).toMatchObject({ rating: 1400, streak: 5, games: 0 });
  expect(db.prepare("SELECT * FROM ratings").all()).toHaveLength(0);
  expect(act("b", "view", 91000)).toHaveProperty("abandoned", true);
  expect(act("a", "view", 91000)).toMatchObject({
    phase: "finished",
    players: [
      { lives: 0, delta: 0 },
      { lives: 0, delta: 0 },
    ],
  });
});
it("plays seven questions and removes eliminated players from play", () => {
  const { act, game } = setup();
  act("c", "join");
  act("c", "ready");
  act("a", "start");
  for (let i = 0; i < 7; i++) {
    const t = i * 5000 + 1;
    act("a", "answer", t, i);
    act("b", "answer", t, i, i === 6 ? 1 : 0);
    const c = act("c", "answer", t, i, 1);
    if (i > 2) expect(c).not.toHaveProperty("prompt");
  }
  game.tick(36000);
  const out = act("c", "view", 37000);
  expect(out).toHaveProperty("review.length", 3);
  expect(out).toHaveProperty("review.2.questionStats", {
    total: 3,
    correct: 2,
    timedOut: 0,
  });
  expect(act("a", "view", 37000)).toHaveProperty("review.3.questionStats", {
    total: 2,
    correct: 2,
    timedOut: 0,
  });
  expect(out).not.toHaveProperty("players.0.picks");
  expect(act("a", "view", 37000)).toHaveProperty("review.length", 7);
  expect(act("a", "view", 37000)).toMatchObject({
    phase: "finished",
    players: [
      { score: 7, place: 1 },
      { score: 6, place: 2 },
      { out: 3, place: 3 },
    ],
  });
});

it("only resumes a member's unexpired lobby or active game and prevents overlapping rooms", () => {
  const { game, act } = setup();
  const create = request.parse({ action: "create", deck: "x" });
  expect(game.current("c", 1)).toBeUndefined();
  expect(game.current("a", 1)).toMatchObject({ title: "Test", active: 0 });
  expect(game.play("a", create, 1)).toHaveProperty("error");
  const other = game.play("c", create, 1);
  expect(
    game.play("b", request.parse({ action: "join", code: other.code }), 2),
  ).toHaveProperty("error");
  act("a", "start", 3);
  expect(game.current("b", 4)).toMatchObject({ active: 1 });
  game.tick(100000);
  expect(game.current("a", 100001)).toBeUndefined();
  expect(game.current("c", 1800002)).toBeUndefined();
});

it("blocks starts until each guest confirms and expires unattended confirmations", () => {
  const { act } = setup();
  act("b", "unready", 1);
  expect(act("a", "start", 2)).toHaveProperty("error");
  expect(act("a", "view", 2)).toMatchObject({
    players: [{}, { ready: false, readyExpired: false }],
  });
  act("b", "ready", 3);
  expect(act("a", "view", 10003)).toMatchObject({
    players: [{}, { ready: false, readyExpired: true }],
  });
  expect(act("b", "view", 10004)).toMatchObject({
    players: [{}, { ready: false, readyExpired: true }],
  });
  expect(act("a", "start", 11000)).toHaveProperty("error");
  expect(act("b", "ready", 11001)).toMatchObject({
    players: [{}, { ready: true, readyExpired: false }],
  });
  act("b", "view", 17000);
  expect(act("a", "start", 23000)).toMatchObject({ phase: "question" });
});
it("only lets the host remove unready guests before play", () => {
  const { game, act } = setup();
  const code = game.current("a", 0)?.code;
  const remove = request.parse({ action: "remove", target: "b", code });
  expect(game.play("a", remove, 1)).toHaveProperty("error");
  act("b", "unready", 2);
  act("c", "join", 3);
  expect(game.play("c", remove, 4)).toHaveProperty("error");
  game.play("a", remove, 5);
  expect(game.current("b", 6)).toBeUndefined();
  act("b", "join", 7);
  act("b", "ready", 8);
  act("c", "ready", 8);
  act("a", "start", 9);
  expect(game.play("a", remove, 12000)).toHaveProperty("error");
});

it("settles a full 16-player lobby once and keeps each rating breakdown private", () => {
  const { act, db, game } = setup();
  const extra = Array.from({ length: 14 }, (_, i) => "guest" + i);
  for (const name of extra) {
    db.prepare("INSERT INTO users VALUES(?,1000,0,0)").run(name);
    act(name, "join");
    act(name, "ready");
  }
  expect(act("c", "join")).toHaveProperty("error");
  act("a", "start");
  for (let i = 0; i < 3; i++) {
    const t = 1 + i * 5000;
    act("a", "answer", t, i, 0);
    for (const name of ["b", ...extra]) act(name, "answer", t, i, 1);
  }
  game.tick(16000);
  const winner = act("a", "view", 17000);
  expect(winner).toMatchObject({
    rating: { before: 1000, after: 1016, average: 1000 },
  });
  expect(winner).not.toHaveProperty("players.1.rating");
  expect(act(extra[0], "view", 18000)).toMatchObject({
    rating: { before: 1000, after: 999, average: 1000 },
  });
  expect(
    db.prepare("SELECT COUNT(*) AS n FROM users WHERE games=1").get()?.n,
  ).toBe(16);
  expect(db.prepare("SELECT COUNT(*) AS n FROM ratings").get()?.n).toBe(16);
});

it("draws a shared round at start using the final roster's exposure", () => {
  const { act, db } = setup(10);
  db.exec(
    "INSERT INTO exposure VALUES('a','x','Q0'),('b','x','Q1'),('b','x','Q2'),('c','x','Q3')",
  );
  act("a", "start");
  const drawn = JSON.parse(
    String(db.prepare("SELECT state FROM rooms").get()?.state),
  ).cards.map((c: { prompt: string }) => c.prompt);
  expect(drawn.sort()).toEqual(["Q3", "Q4", "Q5", "Q6", "Q7", "Q8", "Q9"]);
});
it("keeps rematches opt-in, idempotent and separate from the earlier result", () => {
  const { act, game, db } = setup();
  expect(act("a", "rematch")).toHaveProperty("error");
  act("a", "start");
  act("a", "answer", 1);
  game.tick(100000);
  const previous = act("a", "view", 100001);
  expect(act("c", "rematch", 100002)).toHaveProperty("error");
  expect(act("b", "rematch", 100002)).toHaveProperty("error");
  const { nextRoom } = act("a", "rematch", 100003);
  expect.assert(nextRoom);
  expect(act("a", "rematch", 100004)).toMatchObject({ nextRoom });
  expect(game.current("b", 100005)).toBeUndefined();
  const invite = db.prepare("INSERT INTO invitations VALUES('a',?,?)");
  invite.run("b", nextRoom);
  invite.run("c", nextRoom);
  expect(act("b", "rematch", 100006)).toMatchObject({ nextRoom });
  expect(
    db.prepare("SELECT recipient FROM invitations WHERE room=?").all(nextRoom),
  ).toEqual([{ recipient: "c" }]);
  const start = request.parse({ action: "start", code: nextRoom });
  expect(game.play("a", start, 100007)).toHaveProperty("error");
  const pending = () =>
    db.prepare("SELECT recipient FROM invitations WHERE room=?").all(nextRoom);
  expect(pending()).toHaveLength(1);
  game.play("b", request.parse({ action: "ready", code: nextRoom }), 100008);
  expect(game.play("a", start, 100009)).toMatchObject({
    index: 0,
    players: [
      { lives: 3, score: 0 },
      { lives: 3, score: 0 },
    ],
  });
  expect(pending()).toHaveLength(0);
  expect(act("a", "view", 100001)).toEqual(previous);
  expect(db.prepare("SELECT * FROM ratings").all()).toHaveLength(2);
  expect(act("b", "rematch", 100010)).toHaveProperty("error");
});
import { friends } from "./social";
it.each([true, false])(
  "protects casual ratings and separates random queues, duel=%s",
  (duel) => {
    const { db, game, act } = setup();
    act("a", "leave");
    act("b", "leave");
    const random = request.parse({
      action: "random",
      casual: true,
      duel,
      deck: "x",
    });
    const { code } = game.play("a", random, 1);
    expect(game.play("c", { ...random, casual: false }, 2).code).not.toBe(code);
    expect(game.play("b", random, 3).code).toBe(code);
    const play = (
      name: string,
      action: string,
      now: number,
      index = 0,
      choice = 0,
    ) => game.play(name, request.parse({ code, action, index, choice }), now);
    play("b", "ready", 4);
    play("a", "start", 5);
    const n = duel ? 7 : 3;
    for (let i = 0; i < n; i++) {
      expect(play("a", "answer", 10 + 5000 * i, i)).toHaveProperty(
        "rivalScored",
        undefined,
      );
      expect(play("b", "answer", 10 + 5000 * i, i, 1)).toHaveProperty(
        "rivalScored",
        duel ? true : undefined,
      );
    }
    expect(game.latest("a")).toBeUndefined();
    game.tick(50000);
    expect(db.prepare("SELECT * FROM subject_ratings").all()).toHaveLength(0);
    expect(game.latest("a")).toMatchObject({
      code,
      casual: 1,
      duel: Number(duel),
    });
    expect(play("a", "view", 50000)).toHaveProperty(
      "review.0.rivalScored",
      duel ? false : undefined,
    );
    expect(game.latest("b")?.code).toBe(code);
    expect(game.latest("c")).toBeUndefined();
    expect(play("a", "view", 50001)).toMatchObject({
      phase: "finished",
      casual: true,
      players: [
        { score: n, place: 1 },
        { score: 0, place: 2 },
      ],
    });
    expect(db.prepare("SELECT * FROM ratings").all()).toHaveLength(0);
    expect(
      db
        .prepare(
          "SELECT * FROM users WHERE games<>0 OR rating<>1000 OR streak<>0",
        )
        .all(),
    ).toHaveLength(0);
  },
);
it("requires friendship acceptance, rejects third duel players and honors removal", () => {
  const { game, db, act } = setup();
  act("a", "leave");
  act("b", "leave");
  const social = friends(db);
  const target = social("b", { action: "list" }).code;
  const room = game.play(
    "a",
    request.parse({ action: "create", duel: true, deck: "x" }),
  ).code;
  social("a", { action: "request", target });
  const invite = { action: "invite", room, target: "b" };
  expect(social("a", invite).error).toBeTruthy();
  social("b", { action: "accept", target: "a" });
  expect(social("a", invite).sent).toEqual(["b"]);
  const withdraw = { ...invite, action: "withdraw" };
  social("c", withdraw);
  expect(social("b", { action: "list" }).invites).toHaveLength(1);
  expect(social("a", withdraw).sent).toEqual([]);
  expect(social("b", { action: "list" }).invites).toHaveLength(0);
  social("a", invite);
  game.play("c", request.parse({ action: "join", code: room }));
  expect(social("b", { action: "list" }).invites).toHaveLength(0);
  game.play("c", request.parse({ action: "leave", code: room }));
  expect(social("b", { action: "list" }).invites).toMatchObject([
    {
      room,
      duel: 1,
      occupancy: 1,
      deadline: expect.any(Number),
      remaining: expect.any(Number),
    },
  ]);
  expect(social("c", { action: "list" }).invites).toHaveLength(0);
  game.play("b", request.parse({ action: "join", code: room }));
  expect(social("a", { action: "list", room }).sent).toEqual([]);
  game.play("b", request.parse({ action: "leave", code: room }));
  expect(social("b", { action: "list" }).invites).toHaveLength(0);
  expect(social("a", invite).sent).toEqual(["b"]);
  social("b", { action: "remove", target: "a" });
  expect(social("b", { action: "accept", target: "a" }).error).toBeTruthy();
  expect(social("b", { action: "list" }).invites).toHaveLength(0);
  const join = request.parse({ action: "join", code: room });
  game.play("b", join);
  expect(game.play("c", join).error).toBeTruthy();
});
it.each([true, false])(
  "pauses random admission while preserving invites, duel=%s",
  (duel) => {
    const { act, game } = setup();
    expect(act("a", "resumeSearch")).toHaveProperty("error");
    act("a", "leave");
    act("b", "leave");
    const queue = request.parse({
      action: "random",
      deck: "x",
      duel,
      casual: true,
    });
    const { code } = game.play("a", queue, 1);
    const play = (name: string, action: string, time: number) =>
      game.play(name, request.parse({ action, code }), time);
    expect(play("a", "pauseSearch", 2)).toMatchObject({ searchPaused: true });
    expect(play("a", "view", 15000)).toMatchObject({ searchPaused: true });
    expect(play("b", "view", 15000)).toMatchObject({
      invite: true,
      searchPaused: true,
      searchIdle: false,
    });
    const other = game.play("b", queue, 15001).code;
    expect(other).not.toBe(code);
    game.play("b", request.parse({ action: "leave", code: other }), 15002);
    expect(play("c", "join", 15003)).toMatchObject({ searchPaused: true });
    expect(play("c", "resumeSearch", 15004)).toHaveProperty("error");
    play("c", "leave", 15005);
    expect(play("a", "resumeSearch", 15006)).toMatchObject({
      searchPaused: false,
      casual: true,
    });
    expect(game.play("b", queue, 15007).code).toBe(code);
  },
);

it("persists randomized live choices and scores the remapped answer after reconnect", () => {
  const { db, game } = setup();
  const code = game.current("a", 1)!.code;
  const session = arena(db, (indices) => indices.reverse());
  const first = session.play("a", request.parse({ action: "start", code }), 2);
  const choices = ["d", "c", "b", "a"];
  expect(first).toMatchObject({ choices });
  expect(first).not.toHaveProperty("answer");
  const resumed = arena(db);
  expect(
    resumed.play("b", request.parse({ action: "view", code }), 3),
  ).toMatchObject({ choices });
  resumed.play(
    "a",
    request.parse({ action: "answer", index: 0, choice: 3, code }),
    4,
  );
  const reveal = resumed.play(
    "b",
    request.parse({ action: "answer", index: 0, choice: 0, code }),
    5,
  );
  expect(reveal).toMatchObject({
    answer: 3,
    players: [{ score: 1 }, { score: 0 }],
  });
  const original = JSON.parse(
    String(db.prepare("SELECT cards FROM decks WHERE id='x'").get()?.cards),
  );
  expect(original[0].choices).toEqual(["a", "b", "c", "d"]);
});
it("counts a shared first as a draw against each tied player and settles once", () => {
  const { act, db, game } = setup();
  act("c", "join");
  act("c", "ready");
  act("a", "start");
  for (let i = 0; i < 3; i++) {
    const now = 5000 * i + 1;
    for (const name of ["a", "b", "c"]) act(name, "answer", now, i, 1);
  }
  game.tick(17000);
  const state = act("a", "view", 18000);
  expect(state).toMatchObject({
    phase: "finished",
    players: Array.from({ length: 3 }, () => ({ place: 1, delta: 0 })),
  });
  game.tick(19000);
  expect(game.recentRatings("b")[0]).toMatchObject({
    place: 1,
    entrants: 3,
    tied: 1,
  });
  expect(db.prepare("SELECT COUNT(*) AS total FROM ratings").get()?.total).toBe(
    3,
  );
  expect(
    db
      .prepare(
        "SELECT * FROM users WHERE games<>1 OR rating<>1000 OR streak<>0",
      )
      .all(),
  ).toEqual([]);
});
it.each([true, false])(
  "prefers closer competitive opponents across available rooms, duel=%s",
  (duel) => {
    const { db, game, act } = setup();
    act("a", "leave");
    act("b", "leave");
    db.exec(
      "UPDATE users SET rating=CASE name WHEN 'a' THEN 900 WHEN 'b' THEN 1550 ELSE 1500 END",
    );
    const queue = request.parse({
      action: "random",
      deck: "x",
      duel,
      casual: false,
    });
    const first = game.play("a", queue, 1).code;
    game.play("a", request.parse({ action: "pauseSearch", code: first }), 2);
    const second = game.play("b", queue, 3).code;
    expect(second).not.toBe(first);
    game.play("a", request.parse({ action: "resumeSearch", code: first }), 4);
    expect(game.play("c", queue, 5).code).toBe(second);
    game.play("c", request.parse({ action: "leave", code: second }), 6);
    db.exec("UPDATE users SET rating=910 WHERE name='c'");
    expect(game.play("c", queue, 7).code).toBe(first);
    expect(db.prepare("SELECT * FROM ratings").all()).toHaveLength(0);
  },
);
it.each(["leave", "remove"])(
  "avoids an immediate random rematch after %s but keeps invitations available",
  (action) => {
    const { game, act } = setup();
    act("a", "leave");
    act("b", "leave");
    const queue = request.parse({
      action: "random",
      deck: "x",
      duel: true,
      casual: true,
    });
    const code = game.play("a", queue, 1).code;
    expect(game.play("b", queue, 2).code).toBe(code);
    const response = game.play(
      action === "leave" ? "b" : "a",
      request.parse({ action, code, target: "b" }),
      3,
    );
    expect(response).not.toHaveProperty("error");
    const other = game.play("b", queue, 4).code;
    expect(other).not.toBe(code);
    game.play("b", request.parse({ action: "leave", code: other }), 5);
    expect(
      game.play("b", request.parse({ action: "join", code }), 6),
    ).toMatchObject({ host: "a" });
    game.play("b", request.parse({ action: "leave", code }), 7);
    const view = game.play("a", request.parse({ action: "view", code }), 61000);
    expect(view).not.toHaveProperty("skipSearch");
    expect(game.play("b", queue, 61001).code).toBe(code);
  },
);

it("distinguishes an idle random host from a deliberate search pause", () => {
  const { game, act } = setup();
  act("a", "leave");
  act("b", "leave");
  const queue = request.parse({ action: "random", deck: "x" });
  const { code } = game.play("a", queue, 1);
  game.play("b", queue, 2);
  const view = (name: string, now: number) =>
    game.play(name, request.parse({ code, action: "view" }), now);
  expect(view("c", 3)).toMatchObject({ invite: true, random: true });
  expect(view("b", 12500)).toMatchObject({
    searchIdle: true,
    searchPaused: false,
  });
  expect(view("a", 13000)).toMatchObject({
    searchIdle: false,
    searchPaused: false,
  });
  expect(view("b", 13001)).toMatchObject({ searchIdle: false });
  game.play("a", request.parse({ code, action: "pauseSearch" }), 13002);
  expect(view("b", 30000)).toMatchObject({
    searchIdle: false,
    searchPaused: true,
  });
});

it("shows only the signed-in player's live Elo history, newest five first", () => {
  const { act, db, game } = setup();
  act("a", "start");
  for (let i = 0; i < 3; i++) {
    act("a", "answer", i * 5000 + 1, i, 0);
    act("b", "answer", i * 5000 + 1, i, 1);
  }
  game.tick(16000);
  expect(game.recentRatings("c")).toEqual([]);
  expect(game.recentRatings("a")).toEqual([
    {
      place: 1,
      entrants: 2,
      tied: 0,
      title: "Test",
      duel: null,
      level: "Mixed",
      rivalRating: 1000,
      before: 1000,
      after: 1016,
      finished: 16000,
    },
  ]);
  expect(game.recentRatings("b")[0].after).toBe(984);
  for (let i = 1; i <= 6; i++) {
    db.prepare("INSERT INTO rooms SELECT ?,state,0 FROM rooms LIMIT 1").run(
      "extra" + i,
    );
    db.prepare("INSERT INTO ratings VALUES('a',?,1000,1010,1000,?)").run(
      "extra" + i,
      16000 + i,
    );
  }
  const reviews = game.recentRatings("a", (code) =>
    code === "extra6" ? "123456" : undefined,
  );
  expect(reviews[0]).toMatchObject({ reviewPin: "123456" });
  expect(reviews[1]).not.toHaveProperty("reviewPin");
  expect(JSON.stringify(reviews)).not.toContain("extra");
  expect(game.recentRatings("a").map((row) => row.finished)).toEqual([
    16006, 16005, 16004, 16003, 16002,
  ]);
});

it("does not let a stale cancel remove an accepted friendship", () => {
  const { db } = setup();
  const social = friends(db);
  const target = social("b", { action: "list" }).code;
  social("a", { action: "request", target });
  expect(
    social("a", { action: "cancelRequest", target: "b" }).people,
  ).toHaveLength(0);
  social("a", { action: "request", target });
  social("b", { action: "accept", target: "a" });
  expect(
    social("a", { action: "cancelRequest", target: "b" }).error,
  ).toBeTruthy();
  expect(social("b", { action: "list" }).people).toMatchObject([
    { name: "a", accepted: 1 },
  ]);
});

it.each(["b", "g"])(
  "rounds a 15.5 Elo gain once regardless of roster order (lower rating at %s)",
  (lower) => {
    const { act, db, game } = setup();
    for (const name of ["c", "d", "e", "f", "g"]) {
      if (name !== "c")
        db.prepare("INSERT INTO users VALUES(?,1000,0,0)").run(name);
      act(name, "join");
      act(name, "ready");
    }
    db.prepare("UPDATE users SET rating=934 WHERE name=?").run(lower);
    act("a", "start");
    for (let i = 0; i < 3; i++) {
      for (const name of "abcdefg")
        act(name, "answer", i * 5000 + 1, i, name === "a" ? 0 : 1);
    }
    game.tick(15000);
    // Five wins worth 16 and one worth 13 give 93 / 6 = 15.5.
    expect(
      db
        .prepare("SELECT after,rival_rating FROM ratings WHERE player='a'")
        .get(),
    ).toMatchObject({ after: 1016, rival_rating: 989 });
  },
);

it("preserves a reversed friend request when either player acts on an old list", () => {
  const { db } = setup();
  const social = friends(db);
  const a = social("a", { action: "list" }).code;
  const b = social("b", { action: "list" }).code;
  social("a", { action: "request", target: b });
  social("b", { action: "accept", target: "a" });
  social("a", { action: "remove", target: "b" });
  social("b", { action: "request", target: a });
  expect(social("b", { action: "remove", target: "a" }).error).toBeTruthy();
  expect(
    social("a", { action: "cancelRequest", target: "b" }).error,
  ).toBeTruthy();
  expect(
    social("b", { action: "declineRequest", target: "a" }).error,
  ).toBeTruthy();
  expect(social("a", { action: "list" }).people).toMatchObject([
    { name: "b", incoming: 1, accepted: 0 },
  ]);
  expect(social("a", { action: "declineRequest", target: "b" }).people).toEqual(
    [],
  );
});

it.each([true, false])(
  "waits for the new host before filling a random lobby (paused=%s)",
  (paused) => {
    const { act, game } = setup();
    act("a", "leave");
    act("b", "leave");
    const queue = request.parse({ action: "random", deck: "x" });
    const { code } = game.play("a", queue, 1);
    const play = (name: string, action: string, time: number) =>
      game.play(name, request.parse({ action, code }), time);
    expect(game.play("b", queue, 2).code).toBe(code);
    if (paused) play("a", "pauseSearch", 3);
    play("a", "leave", 4);
    const other = game.play("c", queue, 5).code;
    expect(other).toBeTruthy();
    expect(other).not.toBe(code);
    game.play("c", request.parse({ action: "leave", code: other }), 6);
    expect(play("b", "view", 7)).toMatchObject({
      host: "b",
      searchPaused: paused,
      searchIdle: false,
    });
    if (paused) play("b", "resumeSearch", 8);
    expect(game.play("c", queue, 9).code).toBe(code);
  },
);

it("reports matchmaking changes on pending friend invitations", () => {
  const { game, db, act } = setup();
  act("a", "leave");
  act("b", "leave");
  const social = friends(db);
  social("a", {
    action: "request",
    target: social("b", { action: "list" }).code,
  });
  social("b", { action: "accept", target: "a" });
  const { code } = game.play(
    "a",
    request.parse({ action: "random", deck: "x" }),
    Date.now() - 20000,
  );
  social("a", { action: "invite", target: "b", room: code });
  const status = () =>
    social("b", { action: "list" }).invites?.[0]?.matchmaking;
  expect(status()).toBe("idle");
  game.play("a", request.parse({ action: "view", code }));
  expect(status()).toBe("active");
  game.play("a", request.parse({ action: "pauseSearch", code }));
  expect(status()).toBe("paused");
});

it.each([true, false])(
  "distinguishes an unanswered final review from a scored draw, duel=%s",
  (duel) => {
    for (const submitted of [false, true]) {
      const { act, game, db } = setup();
      act("a", "leave");
      act("b", "leave");
      const { code } = game.play(
        "a",
        request.parse({ action: "create", duel, deck: "x" }),
        0,
      );
      const play = (name: string, action: string, now: number) =>
        game.play(
          name,
          request.parse({ action, code, index: 0, choice: 1 }),
          now,
        );
      play("b", "join", 0);
      play("b", "ready", 0);
      play("a", "start", 0);
      if (submitted) play("a", "answer", 1);
      expect(play("a", "view", 15000)).toMatchObject({
        phase: "review",
        abandoned: undefined,
      });
      const last = (duel ? 6 : 2) * 19500 + 15000;
      expect(play("b", "view", last)).toMatchObject({
        phase: "review",
        abandoned: !submitted,
      });
      expect(db.prepare("SELECT * FROM ratings").all()).toHaveLength(0);
      game.tick(last + 4500);
      expect(db.prepare("SELECT * FROM ratings").all()).toHaveLength(
        submitted ? 2 : 0,
      );
    }
  },
);

it("stops assigning random guests in the last 30 seconds but honors explicit joins", () => {
  const { act, game } = setup();
  act("a", "leave");
  act("b", "leave");
  const queue = request.parse({ action: "random", deck: "x" });
  const { code } = game.play("a", queue, 0);
  const view = request.parse({ action: "view", code });
  expect(game.play("a", view, 1769999)).toMatchObject({ searchClosed: false });
  expect(game.play("a", view, 1770000)).toMatchObject({ searchClosed: true });
  expect(game.play("b", queue, 1770001).code).not.toBe(code);
  expect(
    game.play("c", request.parse({ action: "join", code }), 1770002),
  ).toMatchObject({ host: "a", searchClosed: true });
});

it.each([true, false])(
  "pairs lone hosts first, then favors the oldest equally suitable lobby (casual=%s)",
  (casual) => {
    const { game, act, db } = setup();
    act("a", "leave");
    act("b", "leave");
    db.exec("INSERT INTO users VALUES('d',1000,0,0),('e',1000,0,0)");
    const queue = request.parse({ action: "random", deck: "x", casual });
    const first = game.play("a", queue, 1).code;
    game.play("a", request.parse({ action: "pauseSearch", code: first }), 2);
    const second = game.play("b", queue, 3).code;
    expect(second).not.toBe(first);
    game.play("a", request.parse({ action: "resumeSearch", code: first }), 4);
    expect(game.play("c", queue, 5).code).toBe(first);
    expect(game.play("d", queue, 6).code).toBe(second);
    expect(game.play("e", queue, 7).code).toBe(first);
  },
);

it.each([false, true])(
  "uses individual rating gaps to break average ties only in competitive Knockout (casual=%s)",
  (casual) => {
    const { game, act, db } = setup();
    act("a", "leave");
    act("b", "leave");
    db.exec(
      "UPDATE users SET rating=600 WHERE name='a'; UPDATE users SET rating=1400 WHERE name='b'; INSERT INTO users VALUES('d',1000,0,0),('e',1000,0,0)",
    );
    const queue = request.parse({ action: "random", deck: "x", casual });
    const first = game.play("a", queue, 1).code;
    game.play("b", queue, 2);
    game.play("a", request.parse({ action: "pauseSearch", code: first }), 3);
    const second = game.play("c", queue, 4).code;
    game.play("d", queue, 5);
    game.play("a", request.parse({ action: "resumeSearch", code: first }), 6);
    expect(game.play("e", queue, 7).code).toBe(casual ? first : second);
  },
);

it("keeps the latest result for both players when an older game gets a rematch", () => {
  const { game, act } = setup();
  act("a", "start");
  act("a", "answer", 1);
  game.tick(100000);
  const { code } = game.play(
    "a",
    request.parse({ action: "create", deck: "x", casual: true }),
    100001,
  );
  const play = (name: string, action: string, time: number) =>
    game.play(name, request.parse({ code, action, index: 0, choice: 0 }), time);
  play("b", "join", 100002);
  play("b", "ready", 100003);
  play("a", "start", 100004);
  play("b", "answer", 100005);
  game.tick(200000);
  expect(game.latest("a")).toMatchObject({ code, casual: 1 });
  const { nextRoom } = act("a", "rematch", 200001);
  expect(nextRoom).toBeTruthy();
  expect(act("b", "rematch", 200002)).toMatchObject({ nextRoom });
  for (const name of ["a", "b"]) {
    expect(game.latest(name)).toMatchObject({ code, casual: 1 });
    expect(game.current(name, 200003)).toMatchObject({ code: nextRoom });
  }
});

it("hides expired lobby invitations from both sides", () => {
  const { db, game } = setup();
  const social = friends(db);
  const room = game.current("a", 1)!.code;
  db.prepare("INSERT INTO invitations VALUES('a','c',?)").run(room!);
  expect(social("a", { action: "list", room }).sent).toEqual([]);
  expect(social("c", { action: "list" }).invites).toEqual([]);
});

it("resolves repeated friend codes without duplicating or auto-accepting requests", () => {
  const { db } = setup();
  const social = friends(db);
  const requestFrom = (name: string, peer: string) =>
    social(name, {
      action: "request",
      target: social(peer, { action: "list" }).code,
    });
  requestFrom("a", "b");
  expect(requestFrom("a", "b").existing).toEqual({ name: "b", status: "sent" });
  expect(requestFrom("b", "a")).toMatchObject({
    existing: { name: "a", status: "incoming" },
    people: [{ accepted: 0 }],
  });
  social("b", { action: "accept", target: "a" });
  expect(requestFrom("a", "b")).toMatchObject({
    existing: { name: "b", status: "friends" },
    people: [{ accepted: 1 }],
  });
});

it("counts timeouts and excludes prior eliminations in Knockout reveals", () => {
  const { act } = setup();
  act("c", "join");
  act("c", "ready");
  act("a", "start");
  for (let i = 0; i < 3; i++) {
    const t = i * 5000 + 1;
    act("a", "answer", t, i);
    act("b", "answer", t, i, 1);
    expect(act("c", "answer", t, i)).toMatchObject({
      questionStats: { total: 3, correct: 2, timedOut: 0 },
    });
  }
  expect(act("a", "answer", 15001, 3)).toHaveProperty(
    "questionStats",
    undefined,
  );
  const spectator = act("b", "view", 30001);
  expect(spectator).toMatchObject({
    questionStats: { total: 2, correct: 1, timedOut: 1 },
  });
  expect(spectator).not.toHaveProperty("prompt");
});

it("advances only due games at the exact deadline and excludes completed history from timer lookups", () => {
  const { game, db, act } = setup();
  act("a", "start", 1);
  const insert = db.prepare("INSERT INTO rooms VALUES(?,?,?)");
  for (let i = 0; i < 500; i++)
    insert.run("old" + i, JSON.stringify({ phase: "finished", until: 0 }), 0);
  const query =
    "SELECT state FROM rooms WHERE active=1 AND json_extract(state,'$.until')<=?";
  expect(
    db
      .prepare("EXPLAIN QUERY PLAN " + query)
      .all(15001)
      .some((row) => String(row.detail).includes("rooms_due")),
  ).toBe(true);
  const phase = () =>
    db
      .prepare(
        "SELECT json_extract(state,'$.phase') as phase FROM rooms WHERE active=1",
      )
      .get()?.phase;
  game.tick(15000);
  expect(phase()).toBe("question");
  game.tick(15001);
  expect(phase()).toBe("review");
  game.tick(19501);
  expect(phase()).toBe("question");
  expect(
    db.prepare("SELECT count(*) AS total FROM rooms WHERE active=0").get()
      ?.total,
  ).toBe(500);
});

it("indexes open searches by subject, difficulty and mode and matches omitted flags to false", () => {
  const { game, db, act } = setup();
  act("a", "leave");
  act("b", "leave");
  const search = request.parse({ action: "random", deck: "x" });
  const host = game.play("a", search, 1).code;
  expect(game.play("b", { ...search, duel: true }, 2).code).not.toBe(host);
  expect(game.play("c", { ...search, level: "Hard" }, 3).code).not.toBe(host);
  expect(
    db
      .prepare("EXPLAIN QUERY PLAN " + randomRoomQuery)
      .all("x", "Mixed", 0, 0, 4, 30004)
      .some((row) => String(row.detail).includes("rooms_random")),
  ).toBe(true);
  expect(
    game.play("d", { ...search, duel: false, casual: false }, 4).code,
  ).toBe(host);
});

it("refreshes existing friend lists and invitations on a read-only connection", () => {
  const { db } = setup();
  const social = friends(db);
  const code = social("a", { action: "list" }).code;
  expect(code).toMatch(/^[A-F0-9]{10}$/);
  social("b", { action: "request", target: code });
  db.exec("PRAGMA query_only=ON");
  expect(social("a", { action: "list" })).toMatchObject({
    code,
    people: [{ name: "b", incoming: 1, accepted: 0 }],
    invites: [],
  });
  db.close();
});

it("tracks subject Elo independently, including ties, reversed seat order and rollback", () => {
  const { db } = setup();
  const field = [
    { name: "a", score: 4 },
    { name: "b", score: 4 },
    { name: "c", score: 1 },
  ];
  const results = (deck: string) =>
    db
      .prepare(
        "SELECT player,rating,games FROM subject_ratings WHERE deck=? ORDER BY player",
      )
      .all(deck);
  updateSubject(db, "Physics", field);
  updateSubject(db, "Chemistry", [...field].reverse());
  expect(results("Physics")).toEqual([
    { player: "a", rating: 1008, games: 1 },
    { player: "b", rating: 1008, games: 1 },
    { player: "c", rating: 984, games: 1 },
  ]);
  expect(results("Chemistry")).toEqual(results("Physics"));
  db.exec("BEGIN");
  updateSubject(db, "Physics", field);
  expect(results("Chemistry")).not.toEqual(results("Physics"));
  db.exec("ROLLBACK");
  expect(results("Chemistry")).toEqual(results("Physics"));
  expect(
    db
      .prepare("SELECT rating FROM users")
      .all()
      .every((row) => row.rating === 1000),
  ).toBe(true);
  db.close();
});
