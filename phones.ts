import express from "express";
import { rateLimit } from "express-rate-limit";
import { networkInterfaces } from "node:os";
import { randomBytes, randomInt, createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { Server } from "node:http";
import { arena, request } from "./arena";
import QRCode from "qrcode";

export function phoneRooms(db: DatabaseSync, live: ReturnType<typeof arena>) {
  const testing =
    process.env.NODE_ENV === "test" && process.env.DUEL_DB === ":memory:";
  const port = testing ? 5300 : 5175;
  const links = new Map<string, { code: string; expires: number }>();
  let server: Server | undefined,
    origin = "",
    prefix = "";
  db.exec(
    "CREATE TABLE IF NOT EXISTS phone_players(token TEXT PRIMARY KEY,name TEXT UNIQUE,expires INTEGER)",
  );
  const digest = (key: string) =>
    createHash("sha256").update(key).digest("hex");
  function pinFor(code: string, deadline: number) {
    let pin = [...links].find(([, v]) => v.code === code)?.[0];
    if (!pin) {
      do {
        pin = String(randomInt(100000, 1000000));
      } while (links.has(pin));
      links.set(pin, { code, expires: deadline + 900000 });
    }
    return pin;
  }
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    if (
      req.headers.host !== origin.slice(7) ||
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
  app.post(
    "/api/phone",
    rateLimit({ windowMs: 60000, limit: 180 }),
    express.json({ limit: "2kb" }),
    rateLimit({
      windowMs: 60000,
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
      if (b.action === "profile") {
        if (!name) return res.json({});
        const active = live.current(name);
        const last = db
          .prepare(
            "SELECT match_id FROM ratings WHERE player=? ORDER BY rowid DESC LIMIT 1",
          )
          .get(name);
        const recent =
          last &&
          [...links].find(
            ([, link]) =>
              link.code === last.match_id && link.expires > Date.now(),
          )?.[0];
        const resume =
          active &&
          [...links].find(
            ([, link]) =>
              link.code === active.code && link.expires > Date.now(),
          )?.[0];
        return res.json({
          name,
          rating: db.prepare("SELECT rating FROM users WHERE name=?").get(name)
            ?.rating,
          resume,
          recent,
          title: active?.title,
        });
      }
      const pin = String(b.code ?? "");
      const room = links.get(pin);
      if (!room || room.expires < Date.now())
        return fail("Check the six-digit code. This game may have closed.");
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
      const result = live.play(name, parsed.data);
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
        links.delete(pin);
      else if (state.phase === "finished")
        l.expires = Math.min(l.expires, Date.now() + 600000);
    }
    if (server?.listening && !links.size) {
      server.close();
      server = undefined;
    }
  }, 10000).unref();
  return async function enable(name: string, code: string, lookupOnly = false) {
    const row = db
      .prepare(
        "SELECT json_extract(state,'$.until') AS deadline FROM rooms WHERE code=? AND json_extract(state,'$.phase')='waiting' AND json_extract(state,'$.players[0].name')=?",
      )
      .get(code, name);
    if (!row || Number(row.deadline) <= Date.now()) throw Error("Host only");
    if (lookupOnly && ![...links.values()].some((link) => link.code === code))
      return null;
    if (!server) {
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
      const address = testing ? "127.0.0.1" : iface?.address;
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
    }
    const pin = pinFor(code, Number(row.deadline));
    const url = origin + "/join";
    return {
      url,
      pin,
      qr: await QRCode.toDataURL(url + "?pin=" + pin, {
        width: 600,
        margin: 3,
      }),
    };
  };
}
