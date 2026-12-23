import { Swords } from "lucide-react";
import { Friends } from "./Friends";
import { useState, useEffect } from "react";

import { Arena } from "./ArenaPanel";

async function post(op: string, body: object) {
  const res = await fetch("/api/" + op, {
    signal:
      (op === "arena" || op === "phone") &&
      typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(4500)
        : undefined,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new TypeError("Connection lost. Check your network and try again.");
  });
  if (res.status === 429)
    throw Error("Too many attempts. Try again in a minute.");
  const data = await res.json().catch(() => {
    throw new TypeError(
      "Join page unavailable. Check that the host is still online.",
    );
  });
  if (!res.ok) throw Error(data.error || "Unable to connect.");
  return data;
}
export function PhoneJoin() {
  const [pin, change] = useState(
    () =>
      new URLSearchParams(location.search).get("pin")?.match(/^\d{6}$/)?.[0] ??
      "",
  );
  const [preview, showPreview] = useState<{
    pin: string;
    title: string;
    level: string;
    casual: boolean;
    duel: boolean;
  }>();
  const [profile, remember] = useState<{
    decks?: { id: string; title: string }[];
    name?: string;
    rating?: number;
    duel?: number;
    resume?: string;
    recent?: string;
    title?: string;
  }>({});
  const [player, set] = useState<{ name: string; rating: number }>(),
    [error, warn] = useState(""),
    [queueError, queueWarn] = useState(""),
    [busy, lock] = useState<"join" | "queue">();
  useEffect(() => {
    if (player || busy || pin.length !== 6) return;
    let active = true;
    const timer = setTimeout(() => {
      void post("phone", { action: "preview", code: pin })
        .then((data) => {
          if (active) showPreview({ ...data, pin });
        })
        .catch(() => {
          if (active) showPreview(undefined);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [pin, player, busy]);
  async function enter(action: string, nickname?: string) {
    lock("join");
    warn("");
    try {
      const data = await post("phone", { action, code: pin, nickname });
      history.replaceState(null, "", "/join?pin=" + pin);
      set(data);
    } catch (e) {
      if (action === "enter") warn((e as Error).message);
    } finally {
      lock(undefined);
    }
  }
  useEffect(() => {
    void post("phone", { action: "profile" })
      .then(remember)
      .catch(() =>
        warn("Couldn’t load your profile. Check your connection and reload."),
      );
    if (/^\d{6}$/.test(pin)) void enter("resume");
  }, []);
  return (
    <main className="phonePage">
      <h1 className="phoneTitle">
        <Swords />
        Study Duel
      </h1>
      {player ? (
        <>
          <p className="phoneTitle">{player.name}</p>
          <Arena
            phone
            name={player.name}
            code={pin}
            api={(_, body) => post("phone", body)}
          />
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void enter(
              "enter",
              String(new FormData(e.currentTarget).get("nickname")),
            );
          }}
        >
          <h2>Join a live game</h2>
          <p className="bookmarkTip">
            Use this page for each game.{" "}
            <button
              type="button"
              disabled={!!busy}
              className="underline"
              onClick={(e) => {
                e.preventDefault();
                change("");
                warn("");
                history.replaceState(null, "", "/join");
                document.querySelector<HTMLInputElement>(".joinPin")?.focus();
              }}
            >
              Clear code
            </button>
          </p>
          {profile.name && (
            <p>
              Playing as <strong>{profile.name}</strong> · {profile.rating} Elo
            </p>
          )}
          {profile.recent && (
            <a
              href={"/join?pin=" + profile.recent}
              className="block underline font-bold my-4"
            >
              Review last game
            </a>
          )}
          {profile.resume && (
            <a className="resumeKnockout" href={"/join?pin=" + profile.resume}>
              Resume {profile.duel ? "duel" : "Knockout"} · {profile.title}
            </a>
          )}
          <label>
            Game code
            <input
              autoComplete="off"
              className="joinPin"
              inputMode="numeric"
              disabled={!!busy}
              required
              pattern="[0-9]{6}"
              value={pin}
              placeholder="6 digits"
              onChange={(e) =>
                change(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
            />
          </label>
          {preview && preview.pin === pin && (
            <div role="status" className="lobbyPreview">
              <strong>{preview.title}</strong>
              <span>
                {preview.duel ? "Duel" : "Knockout"} · {preview.level}
              </span>
              <span>
                {preview.casual
                  ? "Casual · No Elo change"
                  : "Competitive · Elo at stake"}
              </span>
            </div>
          )}
          {!profile.name && (
            <label>
              Nickname
              <input
                name="nickname"
                disabled={!!busy}
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="off"
                placeholder="First visit only"
                maxLength={14}
              />
            </label>
          )}
          <button disabled={!!busy} className="primary">
            {busy === "join" ? "Connecting…" : "Join game"}
          </button>
          {error && <p role="alert">{error}</p>}
          <p>
            Seven questions maximum.{" "}
            {location.protocol === "https:"
              ? "Your guest rating is linked to this browser and join address."
              : "This browser remembers your guest rating for up to 90 days."}{" "}
            No password needed.
          </p>
        </form>
      )}
      {!player && profile.name && (
        <>
          <Friends phone />
          {!profile.resume && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                lock("queue");
                queueWarn("");
                try {
                  const result = await post("phone", {
                    action: "random",
                    deck: d.get("deck"),
                    level: d.get("level"),
                    duel: d.get("mode") === "Duel",
                    casual: d.get("stakes") === "Casual",
                  });
                  location.href = "/join?pin=" + result.code;
                } catch (err) {
                  queueWarn((err as Error).message);
                  lock(undefined);
                }
              }}
            >
              <h2>Random battle</h2>
              <label>
                Subject
                <select name="deck">
                  {profile.decks?.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Difficulty
                <select name="level">
                  {["Mixed", "Easy", "Medium", "Hard"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Format
                <select name="mode">
                  <option>Duel</option>
                  <option>Knockout</option>
                </select>
              </label>
              <label>
                Stakes
                <select name="stakes">
                  <option>Casual</option>
                  <option>Competitive</option>
                </select>
              </label>
              <button disabled={!!busy} className="primary">
                {busy === "queue" ? "Finding players…" : "Find players"}
              </button>
              {queueError && <p role="alert">{queueError}</p>}
            </form>
          )}
        </>
      )}
    </main>
  );
}
