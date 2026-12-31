import { searchStatus } from "./liveTiming";
import { configured, fixedTunnel } from "./fixedTunnel";
import { friends } from "./social";
import { openTunnel } from "./tunnel";
import express from "express";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { networkInterfaces } from "node:os";
import { randomBytes, randomInt, createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { Server } from "node:http";
import { arena, request } from "./arena";
import QRCode from "qrcode";

export function phoneRooms(
  db: DatabaseSync,
  live: ReturnType<typeof arena>,
  online = false,
  hostedOrigin = "",
) {
  const testing =
    process.env.NODE_ENV === "test" && process.env.DUEL_DB === ":memory:";
  const port = online ? (testing ? 5301 : 0) : testing ? 5300 : 5175;
  let owner = "";
  let fixed = !!hostedOrigin;
  let closeAt = Infinity;
  let tunnel: Awaited<ReturnType<typeof openTunnel>> | undefined;
  let opening: Promise<void> | undefined;
  function shutdown() {
    const old = tunnel;
    tunnel = undefined;
    server?.close();
    server = undefined;
    owner = "";
    fixed = false;
    closeAt = Infinity;
    origin = "";
    links.clear();
    pinsByRoom.clear();
    old?.stop();
  }
  const links = new Map<string, { code: string; expires: number }>();
  const pinsByRoom = new Map<string, string>();
  function rememberPin(pin: string, code: string, expires: number) {
    links.set(pin, { code, expires });
    pinsByRoom.set(code, pin);
  }
  function availablePin(code: string) {
    const pin = pinsByRoom.get(code);
    return pin && (links.get(pin)?.expires ?? 0) > Date.now() ? pin : undefined;
  }
  let server: Server | undefined,
    origin = hostedOrigin,
    prefix = "";
  db.exec(
    "CREATE TABLE IF NOT EXISTS phone_players(token TEXT PRIMARY KEY,name TEXT UNIQUE,expires INTEGER)",
  );
  if (hostedOrigin) {
    db.exec(
      "CREATE TABLE IF NOT EXISTS join_pins(pin TEXT PRIMARY KEY,code TEXT UNIQUE,expires INTEGER)",
    );
    for (const row of db
      .prepare("SELECT pin,code,expires FROM join_pins WHERE expires>?")
      .all(Date.now()))
      rememberPin(String(row.pin), String(row.code), Number(row.expires));
    db.prepare("DELETE FROM join_pins WHERE expires<=?").run(Date.now());
  }
  function removePin(pin: string) {
    if (hostedOrigin) db.prepare("DELETE FROM join_pins WHERE pin=?").run(pin);
    const link = links.get(pin);
    if (link) pinsByRoom.delete(link.code);
    links.delete(pin);
  }
  const digest = (key: string) =>
    createHash("sha256").update(key).digest("hex");
  function pinFor(code: string, deadline: number) {
    let pin = pinsByRoom.get(code);
    if (!pin) {
      do {
        pin = String(randomInt(100000, 1000000));
      } while (links.has(pin));
      if (hostedOrigin)
        db.prepare("INSERT INTO join_pins VALUES(?,?,?)").run(
          pin,
          code,
          deadline + 900000,
        );
      rememberPin(pin, code, deadline + 900000);
    }
    return pin;
  }
  // A PIN already identifies one indexed room. Check its roster directly
  // so periodic previews don't scan unrelated games or match history.
  const previewRoom = db.prepare(`
    SELECT json_extract(state,'$.title') AS title,
      json_extract(state,'$.level') AS level,
      json_extract(state,'$.casual') AS casual,
      json_extract(state,'$.duel') AS duel,
      json_extract(state,'$.queueUntil') AS queueUntil,
      json_array_length(state,'$.players') AS occupancy,
      json_extract(state,'$.until') AS deadline, active,
      EXISTS(SELECT 1 FROM json_each(state,'$.players') p WHERE json_extract(p.value,'$.name')=?) AS hasAccount,
      EXISTS(SELECT 1 FROM json_each(state,'$.players') p WHERE json_extract(p.value,'$.name')=?) AS hasGuest
    FROM rooms WHERE code=? AND (active=1 OR
      (json_extract(state,'$.phase')='waiting' AND json_extract(state,'$.until')>?))`);
  const social = friends(db);
  const app = express();
  app.disable("x-powered-by");
  if (hostedOrigin) app.set("trust proxy", 1);
  app.use((req, res, next) => {
    if (
      !origin ||
      req.headers.host !== new URL(origin).host ||
      !req.socket.remoteAddress?.startsWith(prefix)
    )
      return res.sendStatus(403);
    res.set({
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      "Cache-Control": "no-store",
    });
    next();
  });
  app.get("/", (_, res) => res.redirect("/join"));
  app.get("/join", (_, res) => res.sendFile("index.html", { root: "dist" }));
  app.use("/assets", express.static("dist/assets"));
  const client =
    online && !testing && !hostedOrigin
      ? {
          keyGenerator: (req: express.Request) =>
            ipKeyGenerator(
              (fixed
                ? req.get("x-forwarded-for")?.split(",").at(-1)?.trim()
                : req.get("cf-connecting-ip")) || "127.0.0.1",
            ),
        }
      : {};
  app.post(
    "/api/phone",
    rateLimit({ ...client, windowMs: 60000, limit: 180 }),
    express.json({ limit: "2kb" }),
    rateLimit({
      windowMs: 60000,
      ...client,
      limit: 12,
      skipSuccessfulRequests: true,
      standardHeaders: false,
      legacyHeaders: false,
    }),
    (req, res) => {
      const fail = (error: string) => res.status(400).json({ error });
      if (req.headers.origin !== origin || !req.is("application/json"))
        return res.sendStatus(403);
      const b = req.body ?? {};
      const token =
        req.headers.cookie?.match(/(?:^|; )phone=([a-f0-9]{64})/)?.[1] ?? "";
      let name = db
        .prepare("SELECT name FROM phone_players WHERE token=? AND expires>?")
        .get(digest(token), Date.now())?.name as string | undefined;
      // The cookie identifies the player. A stale tab must not act for a
      // different player after another tab changes the shared session.
      if (b.expectedName !== undefined && b.expectedName !== (name ?? null))
        return fail(
          "Player session changed. Reload this page before continuing.",
        );
      if (b.action === "profile") {
        if (!name) return res.json({});
        const active = live.current(name);
        const last = live.latest(name);
        const recent = last && availablePin(String(last.code));
        const resume = active && availablePin(String(active.code));
        return res.json({
          name,
          ...db
            .prepare("SELECT rating, games, streak FROM users WHERE name=?")
            .get(name),
          resume,
          recent,
          history: live.recentRatings(name, availablePin),
          decks: db
            .prepare(
              "SELECT id,title FROM decks WHERE owner IS NULL ORDER BY title",
            )
            .all(),
          title: active?.title,
          duel: active?.duel,
          casual: active?.casual,
          level: active?.level,
          active: active?.active,
        });
      }
      if (name && b.action === "friends") {
        const room = links.get(String(b.room))?.code;
        const result = social(name, {
          action: b.operation,
          target: b.target,
          room,
        });
        if (result.error) return fail(result.error);
        return res.json({
          ...result,
          invites: result.invites?.map((invite) => ({
            ...invite,
            room: pinFor(String(invite.room), Number(invite.deadline)),
          })),
        });
      }
      const accountToken =
        hostedOrigin && req.headers.cookie?.match(/(?:^|; )duel=([\w-]+)/)?.[1];
      const account = accountToken
        ? (db
            .prepare("SELECT name FROM sessions WHERE token=? AND expires>?")
            .get(accountToken, Date.now())?.name as string | undefined)
        : undefined;
      if (name && b.action === "random") {
        const result = live.play(
          name,
          request.parse({ ...b, action: "random" }),
          Date.now(),
          account,
        );
        if (!result.code) return fail(result.error ?? "Could not match.");
        return res.json({ code: pinFor(result.code, Date.now() + 1800000) });
      }
      const pin = String(b.code ?? "");
      const room = links.get(pin);
      if (!room || room.expires < Date.now())
        return fail("Check the six-digit code. This game may have closed.");
      // A hosted browser can have both a guest cookie and an account session.
      // Keep the room identifier private until the account actually joins.
      if (b.action === "joinAccount" || b.action === "resumeAccount") {
        if (!account || account !== b.account)
          return fail("Account changed. Refresh before joining.");
        if (b.action === "resumeAccount")
          return res.json({
            room: live.current(account)?.code === room.code ? room.code : null,
          });
        if (name && live.current(name)?.code === room.code)
          return fail("You already joined this game as a guest.");
        const result = live.play(
          account,
          request.parse({ action: "join", code: room.code }),
        );
        if (result.error) return fail(result.error);
        return res.json({ room: room.code });
      }
      if (b.action === "preview") {
        // Only current members may recover an active room from a PIN.
        const now = Date.now();
        const lobby = previewRoom.get(
          account ?? null,
          name ?? null,
          room.code,
          now,
        );
        if (!lobby || (lobby.active && !lobby.hasAccount && !lobby.hasGuest))
          return fail("Lobby unavailable.");
        return res.json({
          account,
          accountRoom: lobby.hasAccount ? room.code : undefined,
          guestMember: lobby.hasGuest ? name : undefined,
          active: !!lobby.active,
          title: lobby.title,
          level: lobby.level,
          casual: !!lobby.casual,
          duel: !!lobby.duel,
          ...searchStatus(
            lobby.queueUntil == null ? null : Number(lobby.queueUntil),
            Number(lobby.deadline),
            now,
          ),
          occupancy: lobby.occupancy,
          deadline: lobby.active ? undefined : lobby.deadline,
          remaining: lobby.active
            ? undefined
            : Math.max(0, Number(lobby.deadline) - now),
          capacity: lobby.duel ? 2 : 16,
        });
      }
      if (
        b.action === "enter" &&
        account &&
        live.current(account)?.code === room.code &&
        (!name || live.current(name)?.code !== room.code)
      )
        return fail(
          "You already joined with your account. Resume from account home.",
        );
      if (b.action === "enter" && !name) {
        const nick = String(b.nickname ?? "").trim();
        if (!/^[a-zA-Z0-9_]{2,14}$/.test(nick))
          return fail("Use 2–14 letters, numbers or underscores.");
        const key = randomBytes(32).toString("hex");
        name = nick + "#" + randomBytes(3).toString("hex");
        const result = live.play(
          name,
          request.parse({ action: "join", code: room.code }),
        );
        if ("error" in result) return fail(result.error!);
        db.prepare("INSERT INTO users(name) VALUES(?)").run(name);
        db.prepare("INSERT INTO phone_players VALUES(?,?,?)").run(
          digest(key),
          name,
          Date.now() + 90 * 86400000,
        );
        res.cookie("phone", key, {
          httpOnly: true,
          secure: online && !testing,
          sameSite: "strict",
          maxAge: 90 * 86400000,
        });
      }
      if (!name) return fail("Enter your nickname to join.");
      if (b.action === "enter" || b.action === "resume") {
        const status = live.play(
          name,
          request.parse({
            action: b.action === "enter" ? "join" : "view",
            code: room.code,
          }),
        );
        if ("error" in status) return fail(status.error!);
        if ("invite" in status) return fail("Join the room first.");
        return res.json({
          name,
          rating: db.prepare("SELECT rating FROM users WHERE name=?").get(name)
            ?.rating,
        });
      }
      const parsed = request.safeParse({ ...b, code: room.code });
      if (
        !parsed.success ||
        parsed.data.action === "create" ||
        parsed.data.action === "join"
      )
        return fail("Invalid phone action.");
      const result = live.play(name, parsed.data, Date.now(), account);
      if ("error" in result) return fail(result.error!);
      if ("nextRoom" in result && result.nextRoom) {
        const deadline = db
          .prepare(
            "SELECT json_extract(state,'$.until') AS deadline FROM rooms WHERE code=?",
          )
          .get(result.nextRoom);
        return res.json({
          nextRoom: pinFor(result.nextRoom, Number(deadline?.deadline)),
        });
      }
      return res.json(result);
    },
  );
  app.use(((err, req, res, next) =>
    res.status(400).json({
      error: "Unable to process this request.",
    })) as express.ErrorRequestHandler);
  setInterval(() => {
    let playing = false;
    for (const [pin, l] of links) {
      const state = db
        .prepare(
          "SELECT json_extract(state,'$.phase') AS phase,json_extract(state,'$.until') AS deadline FROM rooms WHERE code=?",
        )
        .get(l.code);
      if (
        !state ||
        Date.now() > l.expires ||
        (state.phase === "waiting" && Number(state.deadline) <= Date.now())
      )
        removePin(pin);
      else if (state.phase === "question" || state.phase === "review")
        playing = true;
      else if (state.phase === "finished" && l.expires > Date.now() + 600000) {
        l.expires = Date.now() + 600000;
        if (hostedOrigin)
          db.prepare("UPDATE join_pins SET expires=? WHERE pin=?").run(
            l.expires,
            pin,
          );
      }
    }
    if (playing && Date.now() >= closeAt) closeAt = Date.now() + 60000;
    if (
      server?.listening &&
      !opening &&
      ((!links.size && !online) || Date.now() > closeAt)
    ) {
      shutdown();
    }
  }, 10000).unref();
  async function enable(
    name: string,
    code: string,
    lookupOnly = false,
    disable = false,
    preferTemporary = false,
  ) {
    const row = db
      .prepare(
        "SELECT json_extract(state,'$.until') AS deadline FROM rooms WHERE code=? AND json_extract(state,'$.phase')='waiting' AND json_extract(state,'$.players[0].name')=?",
      )
      .get(code, name);
    if (!row || Number(row.deadline) <= Date.now()) throw Error("Host only");
    if (disable) {
      const joined = db
        .prepare(
          "SELECT 1 FROM rooms r,json_each(r.state,'$.players') p WHERE r.code=? AND instr(json_extract(p.value,'$.name'),'#')>0",
        )
        .get(code);
      if (joined) throw Error("Guest still connected");
      const pin = pinsByRoom.get(code);
      if (pin) removePin(pin);
      if (!hostedOrigin && !links.size && !opening) shutdown();
      return null;
    }
    if (lookupOnly && !availablePin(code)) return null;
    if (!hostedOrigin && !server && !opening) {
      owner = name;
      opening = (async () => {
        const iface = Object.entries(networkInterfaces())
          .filter(([k]) => !/virtual|vpn|wsl|vEthernet/i.test(k))
          .flatMap(([, list]) => list ?? [])
          .find(
            (i) =>
              i.family === "IPv4" &&
              !i.internal &&
              /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address) &&
              i.netmask === "255.255.255.0",
          );
        const address = testing || online ? "127.0.0.1" : iface?.address;
        if (!address) throw Error("No local network");
        prefix = address.slice(0, address.lastIndexOf(".") + 1);
        origin = "http://" + address + ":" + port;
        await new Promise<void>((resolve, reject) => {
          server = app.listen(port, address, () => resolve());
          server.once("error", (e) => {
            server = undefined;
            reject(e);
          });
        });
        if (online && !testing) {
          const bound = (server as Server | undefined)?.address();
          if (!bound || typeof bound === "string") throw Error("No phone port");
          fixed = configured() && !preferTemporary;
          let connection: Awaited<ReturnType<typeof openTunnel>> | undefined;
          connection = await (fixed ? fixedTunnel : openTunnel)(
            bound.port,
            () => {
              if (connection && tunnel === connection) shutdown();
            },
          );
          tunnel = connection;
          origin = connection.origin;
          closeAt = Date.now() + 2 * 60 * 60 * 1000;
          // New public hostnames may take time to resolve. Only advertise
          // the join page once an HTTPS request reaches this instance.
          let reachable = false;
          for (
            let attempt = 0;
            attempt < 12 && tunnel === connection;
            attempt++
          ) {
            await new Promise((resolve) =>
              setTimeout(resolve, fixed ? 1000 : attempt === 0 ? 6000 : 5000),
            );
            try {
              const probe = await fetch(connection.origin + "/join", {
                redirect: "error",
                headers: fixed
                  ? { "ngrok-skip-browser-warning": "Study Duel" }
                  : {},
                signal: AbortSignal.timeout(4500),
              });
              if (
                probe.ok &&
                (await probe.text()).includes("<title>Study Duel</title>")
              ) {
                reachable = true;
                break;
              }
            } catch {}
          }
          if (!reachable || tunnel !== connection)
            throw Error("Join address unavailable");
        }
      })()
        .catch((err) => {
          shutdown();
          throw err;
        })
        .finally(() => {
          opening = undefined;
        });
    }
    await opening;
    if (
      !db
        .prepare(
          "SELECT 1 FROM rooms WHERE code=? AND json_extract(state,'$.phase')='waiting' AND json_extract(state,'$.players[0].name')=?",
        )
        .get(code, name)
    )
      throw Error("Lobby closed");
    const pin = pinFor(code, Number(row.deadline));
    const url = origin + "/join";
    return {
      url,
      fixed,
      pin,
      qr: await QRCode.toDataURL(url + "?pin=" + pin, {
        width: 600,
        margin: 3,
      }),
    };
  }
  return Object.assign(enable, {
    app,
    guestIdentity(cookie: string | undefined) {
      const token = cookie?.match(/(?:^|; )phone=([a-f0-9]{64})/)?.[1];
      return token
        ? (db
            .prepare(
              "SELECT name FROM phone_players WHERE token=? AND expires>?",
            )
            .get(digest(token), Date.now())?.name as string | undefined)
        : undefined;
    },
    running: () => Boolean(server || opening),
    status(name: string) {
      if (!name || name !== owner || !online || !server?.listening || opening)
        return undefined;
      return { url: origin + "/join", fixed };
    },
    stop(name: string) {
      if (!name || name !== owner || !online || opening) return false;
      for (const link of links.values()) {
        if (
          db
            .prepare("SELECT 1 FROM rooms WHERE code=? AND active=1")
            .get(link.code)
        )
          return false;
      }
      shutdown();
      return true;
    },
  });
}
