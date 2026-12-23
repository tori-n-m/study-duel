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
  });
  if (res.status === 429)
    throw Error("Too many attempts. Try again in a minute.");
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Unable to connect.");
  return data;
}
export function PhoneJoin() {
  const [pin, change] = useState(
    new URLSearchParams(location.search).get("pin") ?? "",
  );
  const [profile, remember] = useState<{
    name?: string;
    rating?: number;
    resume?: string;
    recent?: string;
    title?: string;
  }>({});
  const [player, set] = useState<{ name: string; rating: number }>(),
    [error, warn] = useState(""),
    [busy, lock] = useState(false);
  async function enter(action: string, nickname?: string) {
    lock(true);
    try {
      const data = await post("phone", { action, code: pin, nickname });
      history.replaceState(null, "", "/join?pin=" + pin);
      set(data);
    } catch (e) {
      if (action === "enter") warn((e as Error).message);
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    void post("phone", { action: "profile" })
      .then(remember)
      .catch(() => warn("Check your Wi-Fi connection and try again."));
    if (/^\d{6}$/.test(pin)) void enter("resume");
  }, []);
  return (
    <main>
      <h1 className="phoneTitle">Study Duel</h1>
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
          <h2>Join Live Knockout</h2>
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
              Review last Knockout
            </a>
          )}
          {profile.resume && (
            <a className="resumeKnockout" href={"/join?pin=" + profile.resume}>
              Resume Knockout · {profile.title}
            </a>
          )}
          <label>
            Game code
            <input
              autoComplete="off"
              inputMode="numeric"
              required
              pattern="[0-9]{6}"
              value={pin}
              placeholder="6 digits"
              onChange={(e) =>
                change(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
            />
          </label>
          {!profile.name && (
            <label>
              Nickname
              <input
                name="nickname"
                autoComplete="off"
                placeholder="First visit only"
                maxLength={14}
              />
            </label>
          )}
          <button disabled={busy} className="primary">
            Join game
          </button>
          {error && <p role="alert">{error}</p>}
          <p>
            Three lives · Seven questions maximum. Your phone name and Elo stay
            linked to this browser for 90 days. No password needed.
          </p>
        </form>
      )}
    </main>
  );
}
