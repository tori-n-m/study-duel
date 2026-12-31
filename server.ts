import { verifyRestore } from "./snapshot";
import { deckVersion, communityLibrary, publishedDeck } from "./community";
import { classGroups } from "./classGroups";
import { dailyChallenge } from "./dailyChallenge";
import { seasons, friendSeason } from "./seasons";
import { updateSubject } from "./subjectRatings";
import { avatarNames } from "./preferences";
import { dailyWarmup } from "./warmup";
import { deckStandings } from "./standings";
import {
  checkJoin,
  JoinConnectionError,
  configured,
  configureJoin,
  forgetJoin,
} from "./fixedTunnel";
import { friends } from "./social";
import { phoneRooms } from "./phones";
import { arena, finishColumns, request as arenaRequest } from "./arena";
import { buildBank, counts } from "./curriculum/index";
import { sharedSchema } from "./game";
import { courses, courseCards } from "./courses";
import { initializeAnalytics, recordVisit } from "./analytics";
import mammoth from "mammoth";
import { ImportError } from "./game";
import { execFileSync } from "node:child_process";
import express from "express";
import { rateLimit } from "express-rate-limit";
import { DatabaseSync } from "node:sqlite";
import {
  createHash,
  randomUUID as id,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, isAbsolute, dirname, resolve } from "node:path";
import { z } from "zod";
import {
  deck,
  elo,
  hit,
  selectRound,
  shuffleChoices,
  glossary,
  type Card,
} from "./game";
import { starters } from "./starter";
import { generate } from "./generate";
const hosted = process.argv.includes("--hosted");
const publicOrigin = hosted ? (process.env.PUBLIC_ORIGIN ?? "") : "";
if (hosted) {
  if (
    !process.argv.includes("--production") ||
    !publicOrigin.startsWith("https://") ||
    new URL(publicOrigin).origin !== publicOrigin
  )
    throw Error("Set PUBLIC_ORIGIN to a canonical HTTPS origin.");
  const file = process.env.DUEL_DB;
  if (
    !file ||
    !isAbsolute(file) ||
    resolve(file) === resolve(homedir(), ".study-duel", "game.sqlite") ||
    resolve(file).startsWith(resolve("dist"))
  )
    throw Error(
      "Set DUEL_DB to a separate absolute database path outside dist.",
    );
  if (process.env.DUEL_REQUIRE_RESTORE === "1") verifyRestore(file);
  mkdirSync(dirname(file), { recursive: true });
}
if (!hosted && existsSync(".env")) process.loadEnvFile();
const dir = join(homedir(), ".study-duel");
if (!hosted) mkdirSync(dir, { recursive: true });
// Only the local interactive server should access the per-user credential.
if (
  process.platform === "win32" &&
  !process.env.DUEL_DB &&
  !process.env.GEMINI_API_KEY &&
  existsSync(join(dir, "gemini.xml"))
) {
  try {
    process.env.GEMINI_API_KEY = execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        String.raw`[Console]::Write([Net.NetworkCredential]::new('',(Import-Clixml -LiteralPath (Join-Path $HOME '.study-duel/gemini.xml'))).Password)`,
      ],
      {
        encoding: "utf8",
        windowsHide: true,
        timeout: 5000,
        stdio: ["ignore", "pipe", "ignore"],
      },
    ).trim();
  } catch {
    console.warn("Local Gemini credential unavailable. Using glossary mode.");
  }
}
const db = new DatabaseSync(process.env.DUEL_DB || join(dir, "game.sqlite"));
db.exec(`CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY,salt TEXT,hash BLOB,rating INTEGER DEFAULT 1000,games INTEGER DEFAULT 0,streak INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS player_preferences(player TEXT PRIMARY KEY,avatar TEXT,subject TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,name TEXT,expires INTEGER);
CREATE TABLE IF NOT EXISTS decks(id TEXT PRIMARY KEY,owner TEXT,title TEXT,subject TEXT,cards TEXT);
CREATE TABLE IF NOT EXISTS shares(deck TEXT PRIMARY KEY,token TEXT UNIQUE NOT NULL);
CREATE TRIGGER IF NOT EXISTS revoke_on_edit AFTER UPDATE OF title,cards ON decks BEGIN DELETE FROM shares WHERE deck=OLD.id; END;
CREATE TABLE IF NOT EXISTS question_stats(deck TEXT, fingerprint TEXT, attempts INTEGER, correct INTEGER, difficulty INTEGER, PRIMARY KEY(deck,fingerprint));
CREATE TABLE IF NOT EXISTS ratings(player TEXT, match_id TEXT, before INTEGER, after INTEGER, rival_rating INTEGER, finished INTEGER, PRIMARY KEY(player,match_id));
CREATE INDEX IF NOT EXISTS ratings_season ON ratings(player,finished);
CREATE TABLE IF NOT EXISTS standings(deck TEXT,player TEXT,wins INTEGER,draws INTEGER,played INTEGER,correct INTEGER,PRIMARY KEY(deck,player));
CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY,host TEXT,guest TEXT,title TEXT,state TEXT);`);
initializeAnalytics(db);
const run = (sql: string, ...args: (string | number | Buffer | null)[]) =>
  db.prepare(sql).run(...args);
const get = (sql: string, ...args: (string | number)[]) =>
  db.prepare(sql).get(...args) as any;
// Merge by prompt so saved choice order, question ratings and active matches remain intact.
const easyCards: { subject: string; cards: Card[] }[] = [],
  mediumCards: typeof easyCards = [];
const sizes = new Map<string, Record<string, number>>();
for (const [subject, title, source] of [...starters, ...courses]) {
  const saved = get(
    "SELECT cards FROM decks WHERE id=? AND owner IS NULL",
    subject,
  );
  const prior = new Map<string, Card>(
    (saved ? JSON.parse(saved.cards) : []).map((c: Card) => [c.prompt, c]),
  );
  const base = starters.some(([id]) => id === subject)
    ? glossary(source)
    : courseCards(source);
  const cards = buildBank(subject, base).map((card) => {
    const old = prior.get(card.prompt);
    if (
      old &&
      old.choices[old.answer] === card.choices[card.answer] &&
      (!card.family?.startsWith("fixed:") ||
        card.choices.every((choice) => old.choices.includes(choice)))
    )
      return { ...card, choices: old.choices, answer: old.answer };
    return card;
  });
  const encoded = JSON.stringify(cards);
  if (encoded !== saved?.cards)
    run(
      "INSERT INTO decks VALUES(?,NULL,?,?,?) ON CONFLICT(id) DO UPDATE SET cards=excluded.cards WHERE decks.owner IS NULL",
      subject,
      title,
      subject,
      encoded,
    );
  mediumCards.push({
    subject,
    cards: cards.filter((c) => c.level === "Medium"),
  });
  easyCards.push({ subject, cards: cards.filter((c) => c.level === "Easy") });
  sizes.set(subject, counts(cards));
}
db.exec(
  "CREATE TABLE IF NOT EXISTS exposure(player TEXT, deck TEXT, question TEXT, PRIMARY KEY(player,deck,question))",
);
function baseline(card: Card) {
  return card.level === "Easy" ? 850 : card.level === "Hard" ? 1150 : 1000;
}
function fingerprint(card: Card) {
  return createHash("sha256")
    .update(JSON.stringify([card.prompt, card.choices, card.answer]))
    .digest("hex");
}
const app = express();
const live = arena(db);
const enablePhones = phoneRooms(db, live);
const onlinePhones = phoneRooms(db, live, true, publicOrigin);
if (hosted) {
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.get("/healthz", (_, res) => {
    db.prepare("SELECT 1").get();
    res.json({ ok: true });
  });
  app.use((req, res, next) => {
    if (
      req.headers.host !== new URL(publicOrigin).host ||
      req.get("x-forwarded-proto") !== "https" ||
      (req.method === "POST" && req.headers.origin !== publicOrigin)
    )
      return res.sendStatus(403);
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      "Cache-Control": "no-store",
    });
    next();
  });
  app.get("/join", (_, res) => res.sendFile("index.html", { root: "dist" }));
  app.post("/api/phone", onlinePhones.app);
}

app.use(
  "/api",
  rateLimit({
    windowMs: 60000,
    skip: (req) => req.path === "/arena",
    limit:
      process.env.DUEL_DB === ":memory:" && process.env.NODE_ENV === "test"
        ? 600
        : 180,
  }),
  express.json({ limit: hosted ? "512kb" : "7mb" }),
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      !req.is("application/json") ||
      req.headers["sec-fetch-site"] === "cross-site"
    )
      return res.sendStatus(403);
    next();
  },
);
app.use("/api/arena", rateLimit({ windowMs: 60000, limit: 1500 }));
app.use(
  "/api/auth",
  rateLimit({
    windowMs: 60000,
    limit:
      process.env.DUEL_DB === ":memory:" && process.env.NODE_ENV === "test"
        ? 30
        : 12,
  }),
);
app.use("/api/draft", rateLimit({ windowMs: 60000, limit: 6 }));
type Round = {
  picks?: number[];
  score: number;
  index: number;
  until: number;
  feedback?: { answer: number; why: string; correct: boolean; choice: number };
  delta?: number;
  streak?: number;
};
type Match = {
  sourceKeys?: string[];
  deckId?: string;
  level?: string;
  cards: Card[];
  ranked: boolean;
  untimed?: boolean;
  rounds: Record<string, Round>;
};
const fresh = (): Round => ({ score: 0, index: 0, until: 0 });
const profile = (name: string) =>
  get("SELECT name,rating,games,streak FROM users WHERE name=?", name);
const social = friends(db);
const community = communityLibrary(db);
const classes = classGroups(db, new Set(sizes.keys()));
const challenge = dailyChallenge(db, mediumCards);
// Count a player once across modes. A lobby seat alone is not participation.
db.exec(`CREATE TEMP VIEW completed_deck_players AS
SELECT deck, count(*) AS players FROM (
  SELECT json_extract(m.state,'$.deckId') AS deck,r.key AS player
  FROM matches m,json_each(m.state,'$.rounds') r
  WHERE json_extract(r.value,'$.index')=7
  -- Older rounds predate saved choices. Keep their existing participation.
  AND (json_extract(r.value,'$.picks') IS NULL OR
       EXISTS(SELECT 1 FROM json_each(r.value,'$.picks') pick WHERE pick.value>=0))
  UNION
  SELECT json_extract(a.state,'$.deck'),json_extract(p.value,'$.name')
  FROM rooms a,json_each(a.state,'$.players') p
  WHERE json_extract(a.state,'$.phase')='finished'
  AND EXISTS(SELECT 1 FROM json_each(p.value,'$.picks') pick WHERE pick.value>=0)
) GROUP BY deck`);

setInterval(() => live.tick(), 500).unref();
app.post("/api/:op", async (req, res) => {
  const b = req.body,
    op = req.params.op;
  const fail = (error: string) => res.status(400).json({ error });
  const token = req.headers.cookie?.match(/(?:^|; )duel=([\w-]+)/)?.[1] || "";
  const name: string =
    get(
      "SELECT name FROM sessions WHERE token=? AND expires>?",
      token,
      Date.now(),
    )?.name || "";
  if (
    hosted &&
    ![
      "auth",
      "home",
      "warmup",
      "challenge",
      "preferences",
      "logout",
      "friends",
      "classes",
      "community",
      "arena",
      "enablePhones",
      "ratings",
      "share",
      "revoke",
      "previewShare",
      "copyShare",
      "board",
      "draft",
      "questions",
      "edit",
      "update",
      "save",
      "start",
      "join",
      "view",
      "answer",
      "next",
    ].includes(op)
  )
    return res.sendStatus(404);

  if (hosted && op === "draft" && (b.ai || b.mime === "docx"))
    return fail("Hosted imports support plain text, CSV and TSV.");
  if (op === "hostingStatus")
    return res.json({
      active: onlinePhones.running() || enablePhones.running(),
    });
  if (op === "auth") {
    const n = z
      .string()
      .regex(/^[a-zA-Z0-9_]{3,20}$/)
      .parse(b.name)
      .toLowerCase();
    const pw = z.string().min(8).max(128).parse(b.password);
    const u = get("SELECT * FROM users WHERE name=?", n);
    const salt = u?.salt || id(),
      hash = scryptSync(pw, salt, 64);
    if (b.register) {
      if (u) return fail("Name in use.");
      run("INSERT INTO users(name,salt,hash) VALUES(?,?,?)", n, salt, hash);
    } else if (!u || !timingSafeEqual(hash, u.hash))
      return fail("Check your name and password.");
    const key = id();
    run("INSERT INTO sessions VALUES(?,?,?)", key, n, Date.now() + 604800000);
    return res
      .cookie("duel", key, {
        httpOnly: true,
        secure: hosted,
        sameSite: "lax",
        maxAge: 604800000,
      })
      .json({});
  }
  if (b?.expectedName !== undefined && b.expectedName !== name)
    return fail("Player session changed. Reload this page before continuing.");
  if (op === "warmup") return res.json(dailyWarmup(easyCards, Date.now()));
  if (op === "logout") {
    run("DELETE FROM sessions WHERE token=?", token);
    return res.clearCookie("duel").json({});
  }
  if (name && (op === "home" || op === "answer")) recordVisit(db, name);
  if (op === "home")
    return res.json({
      user: profile(name),
      preferences: name
        ? get(
            "SELECT avatar,subject FROM player_preferences WHERE player=?",
            name,
          )
        : undefined,
      subjectRatings: name
        ? db
            .prepare(
              "SELECT deck,rating,games FROM subject_ratings WHERE player=? ORDER BY games DESC,deck",
            )
            .all(name)
        : undefined,
      room: live.current(name),
      latest: live.latest(name),
      hosting: onlinePhones.status(name),
      hosted,
      ai: !hosted && !!process.env.GEMINI_API_KEY,
      decks: db
        .prepare(
          "SELECT id,title,subject,json_array_length(cards) AS count, CASE WHEN owner IS NULL THEN coalesce((SELECT players FROM completed_deck_players WHERE deck=decks.id),0) END AS players,(SELECT token FROM shares WHERE deck=decks.id) AS share FROM decks WHERE owner IS NULL OR owner=? ORDER BY rowid DESC",
        )
        .all(name)
        .map((d) => ({ ...d, levels: sizes.get(String(d.id)) })),
      matches: db
        .prepare(
          `SELECT m.id,m.title,m.host,m.guest,
json_extract(m.state,'$.ranked') AS ranked,
json_extract(m.state,'$.untimed') AS untimed,
json_extract(m.state,'$.level') AS level,
json_type(r.value,'$.feedback') IS 'object' AS reviewing,
json_extract(r.value,'$.index') AS progress,
json_extract(r.value,'$.score') AS score,
json_extract(r.value,'$.delta') AS delta
FROM matches m, json_each(m.state,'$.rounds') r
WHERE (m.host=? OR m.guest=?) AND r.key=? ORDER BY m.rowid DESC LIMIT 30`,
        )
        .all(name, name, name),
    });
  if (!name) return fail("Sign in first.");
  if (op === "challenge") {
    if (b.expectedName !== name)
      return fail("Reload your profile before playing.");
    const result = challenge(name, b, Date.now());
    return "error" in result ? fail(result.error!) : res.json(result);
  }
  if (op === "preferences") {
    if (b.expectedName !== name)
      return fail("Reload your profile before saving.");
    const parsed = z
      .object({ avatar: z.enum(avatarNames), subject: z.string().max(80) })
      .safeParse(b);
    if (
      !parsed.success ||
      (parsed.data.subject && !sizes.has(parsed.data.subject))
    )
      return fail("Choose an available avatar and subject.");
    const { avatar, subject } = parsed.data;
    run(
      "INSERT INTO player_preferences VALUES(?,?,?) ON CONFLICT(player) DO UPDATE SET avatar=excluded.avatar,subject=excluded.subject",
      name,
      avatar,
      subject,
    );
    return res.json({ avatar, subject });
  }
  if (op === "community") {
    if (b.expectedName !== name)
      return fail("Reload your profile before continuing.");
    const result = community(name, b);
    return result.error ? fail(result.error) : res.json(result);
  }
  if (op === "classes") {
    if (b.expectedName !== name)
      return fail("Reload your profile before continuing.");
    const result = classes(name, b);
    return result.error ? fail(result.error) : res.json(result);
  }
  if (op === "friends") {
    const result = social(name, b);
    return result.error ? fail(result.error) : res.json(result);
  }
  if (op === "joinSettings") {
    if (
      req.headers.origin !== "http://" + req.headers.host ||
      !/^(127\.0\.0\.1|localhost):[0-9]+$/.test(req.headers.host ?? "")
    )
      return fail("Use the local host page.");
    if (b.action === "check") {
      await checkJoin();
      return res.json({ ok: true });
    }
    if (b.action === "stop")
      return onlinePhones.stop(name)
        ? res.json({})
        : fail("Finish active games before stopping online hosting.");
    if (b.action === "save") configureJoin(z.string().trim().parse(b.token));
    if (b.action === "forget") forgetJoin();
    return res.json({
      configured: configured(),
      canSave:
        process.platform === "win32" &&
        !process.env.DUEL_DB &&
        !process.env.STUDY_DUEL_NGROK_TOKEN,
    });
  }
  if (op === "enablePhones") {
    if (hosted && (b.online !== true || b.temporary))
      return fail("Use the hosted join page.");
    if (!hosted && req.headers.origin !== "http://" + req.headers.host)
      return fail("Use the local host page.");
    return res.json(
      await (b.online === true ? onlinePhones : enablePhones)(
        name,
        z.string().parse(b.code),
        b.lookupOnly === true,
        b.disable === true,
        b.temporary === true,
      ),
    );
  }
  if (op === "arena") {
    const input = arenaRequest.parse(b);
    const guest =
      hosted && ["join", "random", "rematch"].includes(input.action)
        ? onlinePhones.guestIdentity(req.headers.cookie)
        : undefined;
    const result = live.play(name, input, Date.now(), guest);
    return "error" in result ? fail(result.error!) : res.json(result);
  }
  if (op === "ratings") {
    const history = db
      .prepare(
        `SELECT m.id AS matchId,a.code AS roomCode,json_extract(a.state,'$.duel') AS duel,coalesce(json_extract(m.state,'$.level'),json_extract(a.state,'$.level')) AS level,coalesce(m.title,json_extract(a.state,'$.title')) AS title,
${finishColumns}, r.before, r.after,r.finished,r.rival_rating AS rivalRating,
CASE WHEN m.host=r.player THEN m.guest ELSE m.host END AS rival,
json_extract(m.state,'$.rounds.'||r.player||'.score') AS score,
json_extract(m.state,'$.rounds.'||(CASE WHEN m.host=r.player THEN m.guest ELSE m.host END)||'.score') AS opponent
FROM ratings r LEFT JOIN matches m ON m.id=r.match_id LEFT JOIN rooms a ON a.code=r.match_id WHERE r.player=? ORDER BY r.rowid DESC LIMIT 20`,
      )
      .all(name);
    const seasonTime = Date.now();
    return res.json({
      history,
      user: profile(name),
      seasons: seasons(db, name, seasonTime),
      friendSeason: friendSeason(db, name, seasonTime),
    });
  }
  if (op === "share" || op === "revoke") {
    if (!get("SELECT id FROM decks WHERE id=? AND owner=?", b.id, name))
      return fail("Only the owner can share this deck.");
    if (op === "revoke") {
      run("DELETE FROM shares WHERE deck=?", b.id);
      return res.json({});
    }
    run("INSERT OR IGNORE INTO shares VALUES(?,?)", b.id, id());
    return res.json(get("SELECT token FROM shares WHERE deck=?", b.id));
  }
  if (op === "previewShare" || op === "copyShare") {
    const source =
      typeof b.token === "string" && b.token.startsWith("public-")
        ? publishedDeck(db, b.token.slice(7))
        : typeof b.token === "string" && b.token.startsWith("class-")
          ? get(
              "SELECT d.title,d.cards FROM class_decks c JOIN group_members m ON m.group_id=c.group_id JOIN decks d ON d.id=c.deck WHERE c.access=? AND m.player=?",
              b.token,
              name,
            )
          : get(
              "SELECT title,cards FROM decks JOIN shares ON shares.deck=decks.id WHERE shares.token=?",
              b.token,
            );
    if (!source) return fail("This link has expired or was revoked.");
    // A lost response or a second tab must not duplicate an unchanged copy.
    const existing = get(
      "SELECT id FROM decks WHERE owner=? AND title=? AND cards=? LIMIT 1",
      name,
      source.title,
      source.cards,
    );
    if (op === "previewShare") {
      const cards: Card[] = JSON.parse(source.cards);
      return res.json({
        saved: !!existing,
        savedId: existing?.id,
        title: source.title,
        count: cards.length,
        sample: cards.slice(0, 3).map(({ prompt, choices, answer, why }) => ({
          prompt,
          choices,
          answer,
          why,
        })),
      });
    }
    if (existing) return res.json({ id: existing.id });
    const key = id();
    run(
      "INSERT INTO decks VALUES(?,?,?,?,?)",
      key,
      name,
      source.title,
      "My notes",
      source.cards,
    );
    return res.json({ id: key });
  }
  if (op === "board") {
    if (
      !get(
        "SELECT id FROM decks WHERE id=? AND (owner IS NULL OR owner=?)",
        b.deck,
        name,
      )
    )
      return fail("Deck unavailable.");
    const friendsOnly = b.friendsOnly === true;
    const board = db.prepare(deckStandings(friendsOnly));
    return res.json(
      friendsOnly
        ? board.all(b.deck, name, name, name, name)
        : board.all(b.deck, name),
    );
  }
  if (op === "draft") {
    try {
      if (b.ai) return res.json(await generate(b.text, b.mime, b.data));
      const text =
        b.mime === "docx"
          ? (
              await mammoth.extractRawText({
                buffer: Buffer.from(b.data, "base64"),
              })
            ).value
          : b.text;
      return res.json(glossary(text, b.format));
    } catch (err) {
      if (err instanceof ImportError) return fail(err.message);
      return fail(
        b.ai
          ? "Could not generate a valid deck. Check the model, key and source."
          : "Use 7–50 unique term: definition lines.",
      );
    }
  }
  if (op === "questions") {
    const d = get("SELECT cards FROM decks WHERE id=? AND owner=?", b.id, name);
    if (!d) return fail("Only the owner can see question statistics.");
    const read = db.prepare(
      "SELECT attempts,correct,difficulty FROM question_stats WHERE deck=? AND fingerprint=?",
    );
    return res.json(
      JSON.parse(d.cards).map((card: Card) => ({
        prompt: card.prompt,
        ...(read.get(b.id, fingerprint(card)) ?? {
          attempts: 0,
          correct: 0,
          difficulty: 1000,
        }),
      })),
    );
  }
  if (op === "edit" || op === "update") {
    const d = get(
      "SELECT id,title,cards FROM decks WHERE id=? AND owner=?",
      b.id,
      name,
    );
    if (!d) return fail("Deck unavailable.");
    const version = deckVersion(d.title, d.cards);
    const publication = get(
      "SELECT revision FROM publications WHERE deck=?",
      d.id,
    )?.revision;
    const pins = db
      .prepare(
        "SELECT g.subject FROM class_decks c JOIN study_groups g ON c.group_id=g.id WHERE c.deck=? ORDER BY g.subject",
      )
      .all(d.id)
      .map((row) => row.subject);
    const linked = !!get("SELECT 1 FROM shares WHERE deck=?", d.id);
    if (op === "edit")
      return res.json({
        ...d,
        cards: JSON.parse(d.cards),
        version,
        publication,
        pins,
        linked,
      });
    if (b.version !== version)
      return fail(
        "Another tab saved changes. Reopen this deck before editing again.",
      );
    const cards = deck.safeParse(b.cards);
    if (!cards.success)
      return fail(
        "Check for duplicate prompts, repeated choices, empty fields or fields over 600 characters.",
      );
    const title = z.string().trim().min(1).max(70).parse(b.title);
    const encoded = JSON.stringify(cards.data);
    // Avoid firing the edit triggers when nothing actually changed.
    if (title === d.title && encoded === d.cards) return res.json({});
    if (
      (publication && publication !== b.publication) ||
      (linked && !b.linked) ||
      pins.some(
        (subject) => !Array.isArray(b.pins) || !b.pins.includes(subject),
      )
    )
      return res.status(400).json({
        error:
          "This deck was shared while you were editing. Review sharing before saving.",
        sharingChanged: { linked, pins, publication },
      });
    run(
      "UPDATE decks SET title=?,cards=? WHERE id=? AND owner=?",
      title,
      encoded,
      d.id,
      name,
    );
    return res.json({});
  }
  if (op === "save") {
    const key = id();
    run(
      "INSERT INTO decks VALUES(?,?,?,?,?)",
      key,
      name,
      z.string().trim().min(1).max(70).parse(b.title),
      "My notes",
      JSON.stringify(deck.parse(b.cards)),
    );
    return res.json({ id: key });
  }
  if (op === "start") {
    const d = get(
      "SELECT * FROM decks WHERE id=? AND (owner IS NULL OR owner=?)",
      b.deck,
      name,
    );
    if (!d) return fail("Deck unavailable.");
    const ratings = new Map(
      db
        .prepare(
          "SELECT fingerprint,difficulty FROM question_stats WHERE deck=?",
        )
        .all(d.id)
        .map((row) => [row.fingerprint, Number(row.difficulty)]),
    );
    const recent = new Map(
      db
        .prepare(
          "SELECT question,rowid AS seen FROM exposure WHERE player=? AND deck=?",
        )
        .all(name, d.id)
        .map((r) => [r.question, Number(r.seen)]),
    );
    const level = z
      .enum(["Mixed", "Easy", "Medium", "Hard"])
      .parse(b.level ?? "Mixed");
    const available = sharedSchema
      .parse(JSON.parse(d.cards))
      .filter((card) => level === "Mixed" || card.level === level);
    if (available.length < 7)
      return fail("This level needs at least seven questions.");
    const pool = available.map((card) => ({
      card,
      seen: recent.get(card.prompt) ?? 0,
      difficulty: ratings.get(fingerprint(card)) ?? baseline(card),
    }));
    const selected = selectRound(pool, b.ranked ? 1000 : profile(name).rating);
    const key = id(),
      state: Match = {
        deckId: d.id,
        level,
        sourceKeys: selected.map(fingerprint),
        cards: selected.map((card) => shuffleChoices(card)),
        ranked: !!b.ranked,
        untimed: !b.ranked && b.untimed === true,
        rounds: { [name]: fresh() },
      };
    run(
      "INSERT INTO matches VALUES(?,?,NULL,?,?)",
      key,
      name,
      d.title,
      JSON.stringify(state),
    );
    return res.json({ id: key });
  }
  const m = get("SELECT * FROM matches WHERE id=?", b.id);
  if (!m) return fail("Challenge unavailable.");
  const state: Match = JSON.parse(m.state);
  if (name !== m.host && name !== m.guest) {
    if (!state.ranked || m.guest) return fail("This round is private or full.");
    if (op !== "join")
      return res.json({
        invite: true,
        title: m.title,
        host: m.host,
        level: state.level,
      });
    m.guest = name;
    state.rounds[name] = fresh();
  }
  const r = state.rounds[name],
    q = state.cards[r.index];
  const now = Date.now();
  if (op === "next") {
    if (!r.feedback || b.index !== r.index)
      return fail("This question is no longer awaiting advancement.");
    (r.picks ??= [])[r.index] = r.feedback.choice;
    r.index++;
    r.until = 0;
    delete r.feedback;
  }
  if (op === "answer") {
    if (!q || r.feedback || !r.until || b.index !== r.index)
      return fail("Question already closed.");
    const choice = z.number().int().min(-1).max(3).parse(b.choice);
    const correct = state.untimed
      ? q.answer === choice
      : hit(q.answer, choice, now - r.until + 15000);
    if (correct) r.score++;
    r.feedback = {
      answer: q.answer,
      why: q.why,
      correct,
      choice: !state.untimed && now >= r.until ? -1 : choice,
    };
  }
  const current = state.cards[r.index];
  const firstView = current && !r.until;
  if (firstView) r.until = now + 15000;
  const rival = name === m.host ? m.guest : m.host;
  const other = rival && state.rounds[rival];
  db.exec("BEGIN IMMEDIATE");
  try {
    if (firstView && state.deckId)
      run(
        "INSERT OR REPLACE INTO exposure VALUES(?,?,?)",
        name,
        state.deckId,
        current.prompt,
      );
    // A timeout still costs the point but gives no evidence about which
    // choice the player believed was correct.
    if (
      op === "answer" &&
      state.deckId &&
      r.feedback &&
      r.feedback.choice >= 0
    ) {
      // Pre-shuffle matches already use the deck ordering.
      const key = state.sourceKeys?.[r.index] ?? fingerprint(q);
      const previous = get(
        "SELECT attempts,difficulty FROM question_stats WHERE deck=? AND fingerprint=?",
        state.deckId,
        key,
      );
      const difficulty = previous?.difficulty ?? baseline(q);
      const next =
        difficulty +
        elo(
          difficulty,
          profile(name).rating,
          previous?.attempts ?? 0,
          Number(!r.feedback.correct),
        );
      run(
        `INSERT INTO question_stats VALUES(?,?,1,?,?)
ON CONFLICT(deck,fingerprint) DO UPDATE SET attempts=attempts+1,correct=correct+excluded.correct,difficulty=excluded.difficulty`,
        state.deckId,
        key,
        Number(r.feedback.correct),
        next,
      );
    }
    if (r.index === 7 && other?.index === 7 && r.delta === undefined) {
      const a = profile(name),
        c = profile(rival);
      if (state.ranked && state.deckId && sizes.has(state.deckId))
        updateSubject(db, state.deckId, [
          { name: a.name, score: r.score },
          { name: c.name, score: other.score },
        ]);
      for (const [player, opp, round, opposite] of [
        [a, c, r, other],
        [c, a, other, r],
      ]) {
        const result =
          round.score === opposite.score
            ? 0.5
            : Number(round.score > opposite.score);
        round.streak = result === 1 ? player.streak + 1 : 0;
        if (state.deckId)
          run(
            `INSERT INTO standings VALUES(?,?,?,?,1,?)
ON CONFLICT(deck,player) DO UPDATE SET wins=wins+excluded.wins,draws=draws+excluded.draws,played=played+1,correct=correct+excluded.correct`,
            state.deckId,
            player.name,
            Number(result === 1),
            Number(result === 0.5),
            round.score,
          );
        round.delta = elo(player.rating, opp.rating, player.games, result);
        run(
          "INSERT INTO ratings VALUES(?,?,?,?,?,?)",
          player.name,
          m.id,
          player.rating,
          player.rating + round.delta,
          opp.rating,
          now,
        );
        run(
          "UPDATE users SET rating=rating+?,games=games+1,streak=? WHERE name=?",
          round.delta,
          result === 1 ? player.streak + 1 : 0,
          player.name,
        );
      }
    }
    run(
      "UPDATE matches SET guest=?,state=? WHERE id=?",
      m.guest,
      JSON.stringify(state),
      m.id,
    );
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  const { picks, ...visible } = r;
  const review =
    r.index === 7 && picks
      ? state.cards.flatMap((card, i) => {
          const choice = picks[i];
          if (!Number.isInteger(choice)) return [];
          return [
            {
              number: i + 1,
              choices: card.choices,
              prompt: card.prompt,
              selected: card.choices[choice] ?? null,
              answer: card.choices[card.answer],
              correct: choice === card.answer,
              why: card.why,
            },
          ];
        })
      : undefined;
  return res.json({
    ...visible,
    review,
    title: m.title,
    practiceDeck: !state.ranked && r.index === 7 ? state.deckId : undefined,
    ranked: state.ranked,
    level: state.level,
    questionLevel: current?.level,
    untimed: !!state.untimed,
    rival,
    rating:
      r.delta !== undefined
        ? get(
            "SELECT before,after,rival_rating AS opponent FROM ratings WHERE player=? AND match_id=?",
            name,
            m.id,
          )
        : undefined,
    opponentScore: r.delta !== undefined ? other.score : undefined,
    prompt: current?.prompt,
    choices: current?.choices,
    remaining: r.until - now,
  });
});
app.use(((err, req, res, next) => {
  if (err instanceof JoinConnectionError)
    return void res.status(400).json({ error: err.message });
  res
    .status(400)
    .json({ error: "Invalid request. Check the fields and try again." });
}) as express.ErrorRequestHandler);
if (hosted) {
  app.get("/", (_, res) => res.sendFile("index.html", { root: "dist" }));
  app.use(
    "/assets",
    express.static("dist/assets", { index: false, redirect: false }),
  );
} else if (process.argv.includes("--production"))
  app.use(express.static("dist"));
else
  app.use(
    (
      await (
        await import("vite")
      ).createServer({ server: { middlewareMode: true } })
    ).middlewares,
  );
export { app };
if (!hosted || !process.argv.includes("--embedded"))
  app.listen(
    Number(
      process.env.PORT || (process.argv.includes("--preview") ? 5174 : 5173),
    ),
    hosted && process.env.DUEL_CONTAINER === "1" ? "0.0.0.0" : "127.0.0.1",
    () => console.log("Study Duel ready"),
  );
