import { snapshot } from "./snapshot.ts";
import { spawn } from "node:child_process";
import { request } from "node:http";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const dir = mkdtempSync(join(tmpdir(), "study-duel-smoke-"));
const origin = "https://study.example";
let child;
const source = join(dir, "test.sqlite");
async function start(database = source) {
  child = spawn(
    process.execPath,
    ["--import", "tsx", "server.ts", "--production", "--hosted"],
    {
      env: {
        ...process.env,
        DUEL_CONTAINER: "0",
        DUEL_REQUIRE_RESTORE: database === source ? "0" : "1",
        PUBLIC_ORIGIN: origin,
        DUEL_DB: database,
        PORT: "5398",
      },
      stdio: ["ignore", "pipe", "inherit"],
      windowsHide: true,
    },
  );
  let ready = false;
  child.stdout.on("data", (d) => {
    if (d.toString().includes("Study Duel ready")) ready = true;
  });
  for (let i = 0; i < 150 && !ready && child.exitCode === null; i++)
    await delay(100);
  assert.ok(ready, "Hosted server failed to start");
}
async function stop() {
  if (child && child.exitCode === null && !child.signalCode) {
    const exit = once(child, "exit");
    child.kill();
    await exit;
  }
}
function send(path, body, cookie = "", headers = {}, status = 200) {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: "127.0.0.1",
        port: 5398,
        path,
        method: body ? "POST" : "GET",
        headers: {
          host: "study.example",
          origin,
          cookie,
          "x-forwarded-proto": "https",
          "content-type": "application/json",
          ...headers,
        },
        timeout: 5000,
      },
      (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (s) => (text += s));
        res.on("end", () => {
          try {
            assert.equal(
              res.statusCode,
              status,
              path + " " + text.slice(0, 90),
            );
            const session = res.headers["set-cookie"]?.[0];
            if (session) assert.match(session, /; Secure/i);
            resolve({
              data: res.headers["content-type"]?.includes("application/json")
                ? JSON.parse(text)
                : text,
              cookie: session?.split(";")[0],
            });
          } catch (err) {
            reject(err);
          }
        });
      },
    );
    req.on("timeout", () => req.destroy(Error("timeout")));
    req.on("error", reject);
    req.end(body ? JSON.stringify(body) : undefined);
  });
}
try {
  await start();
  await send("/healthz");
  for (const page of ["/", "/join"])
    assert.match((await send(page)).data, /<title>Study Duel/);
  await send("/api/home", {}, "", { origin: "https://other.example" }, 403);
  await send("/api/home", {}, "", { "x-forwarded-proto": "http" }, 403);
  const warmup = (await send("/api/warmup", {})).data;
  assert.equal(warmup.length, 7);
  assert.ok(warmup.every((card) => card.choices.includes(card.answer)));
  const { cookie } = await send("/api/auth", {
    name: "smokeuser",
    password: "synthetic-only",
    register: true,
  });
  assert.ok(cookie);
  const user = (op, body = {}) =>
    send("/api/" + op, body, cookie).then((r) => r.data);
  assert.equal((await user("home")).hosted, true);
  const dailyView = { action: "view", expectedName: "smokeuser" };
  await send("/api/challenge", dailyView, "", {}, 400);
  const dailyFirst = await user("challenge", dailyView);
  assert.equal(dailyFirst.index, 0);
  assert.equal(dailyFirst.answer, undefined);
  await user("challenge", {
    ...dailyView,
    day: dailyFirst.day,
    index: 0,
    choice: 1,
    action: "answer",
  });
  const preference = { avatar: "Rocket", subject: "Biology" };
  const payload = { ...preference, expectedName: "smokeuser" };
  await send("/api/preferences", payload, "", {}, 400);
  for (const invalid of [
    { expectedName: "other" },
    { avatar: "unknown" },
    { subject: "private deck" },
  ]) {
    await send("/api/preferences", { ...payload, ...invalid }, cookie, {}, 400);
  }
  assert.deepEqual(await user("preferences", payload), preference);
  assert.equal((await send("/api/home", {})).data.preferences, undefined);
  await send("/api/joinSettings", { action: "status" }, cookie, {}, 404);
  await send("/api/enablePhones", { online: false }, cookie, {}, 400);
  await send("/api/enablePhones", { online: "yes" }, cookie, {}, 400);
  await send("/api/draft", { ai: true }, cookie, {}, 400);
  const { code } = await user("arena", {
    action: "create",
    deck: "Calculus",
    duel: true,
    casual: true,
  });
  const lookup = () =>
    user("enablePhones", { code, online: true, lookupOnly: true });
  assert.equal(await lookup(), null);
  const firstPin = (await user("enablePhones", { code, online: true })).pin;
  assert.equal((await lookup()).pin, firstPin);
  await user("enablePhones", { code, online: true, disable: true });
  assert.equal(await lookup(), null);
  await send("/api/phone", { action: "preview", code: firstPin }, "", {}, 400);
  const { pin, url } = await user("enablePhones", { code, online: true });
  assert.equal(url, origin + "/join");
  assert.match(pin, /^\d{6}$/);
  const { cookie: rival } = await send("/api/auth", {
    name: "smokerival",
    password: "synthetic-only",
    register: true,
  });
  const preview = { action: "preview", code: pin };
  assert.equal((await send("/api/phone", preview)).data.account, undefined);
  assert.equal(
    (await send("/api/phone", preview, rival)).data.account,
    "smokerival",
  );
  const joinAccount = {
    action: "joinAccount",
    code: pin,
    account: "smokerival",
  };
  const resumeAccount = { ...joinAccount, action: "resumeAccount" };
  assert.equal(
    (await send("/api/phone", resumeAccount, rival)).data.room,
    null,
  );
  await send("/api/phone", joinAccount, cookie, {}, 400);
  await send("/api/phone", joinAccount, "", {}, 400);
  assert.equal((await send("/api/phone", joinAccount, rival)).data.room, code);
  assert.equal(
    (await send("/api/phone", resumeAccount, rival)).data.room,
    code,
  );
  assert.equal(
    (await send("/api/phone", preview, rival)).data.accountRoom,
    code,
  );
  await send("/api/arena", { action: "leave", code }, rival);
  await send(
    "/api/phone",
    { action: "enter", nickname: "Duplicate", code: pin },
    cookie,
    {},
    400,
  );
  const { cookie: guest } = await send("/api/phone", {
    action: "enter",
    nickname: "Guest",
    code: pin,
  });
  assert.ok(guest);
  const shared = rival + "; " + guest;
  await send("/api/phone", { action: "leave", code: pin }, guest);
  const random = {
    action: "random",
    deck: "Calculus",
    duel: true,
    casual: false,
  };
  const queued = (await send("/api/phone", random, shared)).data.code;
  const accountLobby = (await send("/api/arena", random, shared)).data.code;
  assert.equal(
    (await send("/api/phone", { action: "preview", code: queued }, shared)).data
      .occupancy,
    1,
  );
  await send("/api/arena", { action: "leave", code: accountLobby }, shared);
  await send("/api/phone", { action: "leave", code: queued }, shared);
  const second = (await send("/api/arena", random, shared)).data.code;
  const guestLobby = (await send("/api/phone", random, shared)).data.code;
  assert.equal(
    (await send("/api/arena", { action: "view", code: second }, shared)).data
      .players.length,
    1,
  );
  await send("/api/arena", { action: "leave", code: second }, shared);
  await send("/api/phone", { action: "leave", code: guestLobby }, shared);
  await send("/api/phone", { action: "enter", code: pin }, guest);
  await send("/api/arena", { action: "join", code }, shared, {}, 400);
  // Restore a real snapshot into a separate server. A later source write
  // must not leak into the restored database.
  const restored = await snapshot(source, join(dir, "backups"));
  assert.notEqual(restored, source);
  const changed = await user("preferences", {
    ...payload,
    subject: "Chemistry",
  });
  assert.equal(changed.subject, "Chemistry");
  await stop();
  await start(restored);
  const resumed = await user("challenge", dailyView);
  // A UTC rollover opens a fresh challenge, even during a cutover.
  assert.ok([dailyFirst.day, dailyFirst.day + 1].includes(resumed.day));
  assert.equal(resumed.index, resumed.day === dailyFirst.day ? 1 : 0);
  assert.deepEqual((await user("home")).preferences, preference);
  assert.equal((await user("home")).room.code, code);
  assert.equal((await lookup()).pin, pin);
  const phone = (action) =>
    send("/api/phone", { action, code: pin }, guest).then((r) => r.data);
  assert.equal((await phone("profile")).resume, pin);
  const waitingGuest = (await send("/api/phone", preview, shared)).data;
  assert.equal(waitingGuest.guestMember, (await phone("profile")).name);
  assert.equal(waitingGuest.accountRoom, undefined);
  assert.equal(waitingGuest.active, false);
  assert.equal(waitingGuest.occupancy, 2);
  assert.ok(waitingGuest.remaining > 0);
  for (const field of ["hasGuest", "hasAccount", "players", "code"])
    assert.equal(waitingGuest[field], undefined);
  await phone("ready");
  const room = await user("arena", { action: "start", code });
  assert.equal(room.phase, "question");
  const active = (await send("/api/phone", preview, cookie)).data;
  assert.equal(active.accountRoom, code);
  assert.equal(active.active, true);
  assert.equal(active.remaining, undefined);
  assert.equal(active.prompt, undefined);
  const guestPreview = (await send("/api/phone", preview, guest)).data;
  assert.equal(guestPreview.guestMember, (await phone("profile")).name);
  assert.equal(guestPreview.active, true);
  for (const key of [
    "accountRoom",
    "prompt",
    "choices",
    "answer",
    "deadline",
    "remaining",
  ])
    assert.equal(guestPreview[key], undefined);
  assert.equal(
    (await send("/api/phone", preview, shared)).data.accountRoom,
    undefined,
  );
  await send("/api/phone", preview, rival, {}, 400);
  await send("/api/phone", preview, "", {}, 400);
  assert.equal((await phone("view")).prompt, room.prompt);
  console.log(
    "Hosted smoke passed including backup restore, session recovery and phone duel.",
  );
} finally {
  await stop();
  rmSync(dir, { recursive: true, force: true });
}
