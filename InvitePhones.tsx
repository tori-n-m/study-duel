import { phoneRules } from "./invitation";
import { useState, useEffect, useRef } from "react";
import { Smartphone, Globe } from "lucide-react";
type LobbyInfo = {
  title: string;
  duel?: boolean;
  random?: boolean;
  casual?: boolean;
  level: string;
};
function invitationText(room: LobbyInfo, url: string, pin: string) {
  return [
    "Study Duel · " + room.title,
    (room.casual ? "Casual" : "Competitive") +
      " " +
      (room.duel ? "duel" : "Knockout") +
      " · " +
      room.level,
    room.casual ? "No Elo change" : "Elo at stake",
    phoneRules(!!room.duel),
    ...(room.random
      ? ["Random battle · Other players may join through matchmaking."]
      : []),
    url.startsWith("https://")
      ? "Join from anywhere"
      : "Join on the same Wi-Fi",
    url + "?pin=" + encodeURIComponent(pin),
    "Game code: " + pin,
  ].join("\n");
}
type Invite = { url: string; pin: string; qr: string; fixed: boolean };
type Settings = { configured: boolean; canSave: boolean };
export function InvitePhones({
  hosted,
  start,
  canStart,
  countdown,
  urgent,
  code,
  online = false,
  room,
  api,
}: {
  code: string;
  start: () => void;
  canStart: boolean;
  countdown: string;
  urgent: boolean;
  online?: boolean;
  hosted?: boolean;
  room: LobbyInfo & {
    players: { name: string; ready: boolean; readyExpired?: boolean }[];
  };
  api: (op: string, body: object) => Promise<unknown>;
}) {
  const [hiddenCode, hideCode] = useState(false);
  const [waitingOnly, filterWaiting] = useState(false);
  const waitingPlayers = room.players
    .slice(1)
    .filter((player) => !player.ready);
  const readyCount = room.players.length - waitingPlayers.length;
  const readyHint =
    room.players.length === 1
      ? "One more player must join and tap “Ready to play”."
      : waitingPlayers.length
        ? waitingPlayers.some((player) => player.readyExpired)
          ? "Ready status expired. Tap “Ready to play” again."
          : "Tap “Ready to play” on your device to confirm."
        : "";
  const [showNames, toggleNames] = useState(false);
  const [settings, update] = useState<Settings>();
  const secret = useRef<HTMLInputElement>(null);
  async function configure(action: "save" | "forget") {
    const token = secret.current?.value.trim();
    if (secret.current) secret.current.value = "";
    try {
      const result = (await api("joinSettings", { action, token })) as Settings;
      update(result);
      tell(
        result.configured
          ? "Saved on this PC. Enable online joining to check your address."
          : "Saved token removed.",
      );
    } catch {
      tell(
        "Could not update the token. Use your ngrok authtoken on the host PC.",
      );
    }
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const [lookup, setLookup] = useState<"checking" | "failed" | "ready">(
    "checking",
  );
  const [retry, recheck] = useState(0);
  const invitationRevision = useRef(0);
  useEffect(() => {
    let active = true;
    const revision = invitationRevision.current;
    if (online && !hosted)
      void api("joinSettings", { action: "status" })
        .then((data) => {
          if (active) update(data as Settings);
        })
        .catch(() => {});
    api("enablePhones", { code, online, lookupOnly: true })
      .then((data) => {
        if (!active || revision !== invitationRevision.current) return;
        setLookup("ready");
        set(data ? (data as Invite) : undefined);
      })
      .catch(() => {
        if (active && revision === invitationRevision.current)
          setLookup("failed");
      });
    return () => {
      active = false;
    };
  }, [code, online, api, retry]);
  const [info, set] = useState<Invite>(),
    [status, tell] = useState("");
  const [closing, closePending] = useState(false);
  const busy =
    closing || status === "Connecting…" || status === "Checking ngrok…";
  async function checkConnection() {
    tell("Checking ngrok…");
    try {
      await api("joinSettings", { action: "check" });
      tell("Signed in to ngrok. No public link opened.");
    } catch (error) {
      tell(
        error instanceof Error && error.message.startsWith("ngrok:")
          ? error.message
          : "Could not check the saved token. Try again.",
      );
    }
  }
  async function enable(temporary = false) {
    invitationRevision.current++;
    tell("Connecting…");
    try {
      set((await api("enablePhones", { code, online, temporary })) as Invite);
      tell("");
    } catch (error) {
      if (
        error instanceof TypeError ||
        error instanceof SyntaxError ||
        (error as Error)?.name === "TimeoutError"
      ) {
        // The invitation may already exist. Only look it up, never repeat activation.
        try {
          const current = (await api("enablePhones", {
            code,
            online,
            lookupOnly: true,
          })) as Invite | null;
          if (current) {
            set(current);
            tell("Invitation recovered.");
            return;
          }
        } catch {
          tell("");
          setLookup("failed");
          return;
        }
      }
      if (error instanceof Error && error.message.startsWith("ngrok:"))
        return tell(error.message);
      tell(
        online
          ? settings?.configured && !temporary
            ? "Check your ngrok authtoken and connection, then try again."
            : "Online joining failed. Check your connection and try again."
          : "Check your local network and make sure port 5175 is available.",
      );
    }
  }
  return (
    <section className={"phoneInvite" + (info ? " enabled" : "")}>
      {info ? (
        <>
          <img
            src={info.qr}
            alt="Scan to join this game"
            width={156}
            height={156}
          />
          <div>
            <strong>
              {online ? "Join from anywhere" : "Join on the same Wi-Fi"}
            </strong>
            <div className="joinAddress">{info.url}</div>
            {online && (
              <small>
                {info.fixed
                  ? "Bookmark this address. It stays the same when hosting restarts."
                  : "Use this same address for every game during this hosting session."}{" "}
                Enter the new code each game.
              </small>
            )}
            <InviteCopy room={room} url={info.url} pin={info.pin} />
            <button
              className="block underline"
              disabled={busy}
              onClick={async () => {
                invitationRevision.current++;
                closePending(true);
                tell("Closing invitation…");
                try {
                  await api("enablePhones", { code, online, disable: true });
                  set(undefined);
                  tell("Invitation closed.");
                } catch {
                  // Check membership and the current link without repeating the close.
                  try {
                    const current = (await api("enablePhones", {
                      code,
                      online,
                      lookupOnly: true,
                    })) as Invite | null;
                    if (current === null) {
                      set(undefined);
                      tell("Invitation closed.");
                    } else {
                      set(current);
                      tell(
                        room.players.some((p) => p.name.includes("#"))
                          ? "Phone guests need to leave the lobby before closing the invitation."
                          : "The invitation is still open. Try closing it again.",
                      );
                    }
                  } catch {
                    tell(
                      "Couldn’t confirm whether the invitation closed. Check your connection and retry.",
                    );
                  }
                } finally {
                  closePending(false);
                }
              }}
            >
              {online ? "Close online invitation" : "Close Wi-Fi invitation"}
            </button>
            <span role="status">{status}</span>
            <small>Game code</small>
            <output>{info.pin}</output>
            <button
              className="block underline"
              onClick={() => dialog.current?.showModal()}
            >
              Show large code
            </button>
            <dialog
              className="projectCode"
              onClose={() => {
                filterWaiting(false);
                toggleNames(false);
                hideCode(false);
              }}
              ref={dialog}
              aria-label="Join Study Duel"
            >
              <div className="projectActions">
                <button
                  className="primary"
                  onClick={() => dialog.current?.close()}
                >
                  Back to lobby
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={!canStart}
                  aria-description={readyHint || undefined}
                  onClick={() => {
                    dialog.current?.close();
                    start();
                  }}
                >
                  {room.duel ? "Start duel" : "Start knockout"}
                </button>
                <button
                  type="button"
                  className="projectToggle"
                  aria-pressed={showNames}
                  onClick={() => {
                    filterWaiting(false);
                    toggleNames(!showNames);
                  }}
                >
                  {showNames ? "Hide player names" : "Show player names"}
                </button>
                <button
                  type="button"
                  className="projectToggle"
                  onClick={() => hideCode(!hiddenCode)}
                >
                  {hiddenCode ? "Show join details" : "Hide join details"}
                </button>
              </div>
              <h2>{room.title}</h2>
              <div className="projectRules">
                {room.casual ? "Casual" : "Competitive"}{" "}
                {room.duel ? "duel" : "Knockout"} · {room.level} ·{" "}
                {online ? "Any network" : "Same Wi-Fi"} ·{" "}
                <span
                  role="timer"
                  className={urgent ? "text-rose-700" : undefined}
                >
                  {countdown}
                </span>
                <span className="sr-only" aria-live="polite">
                  {urgent ? "One minute or less to start the game." : ""}
                </span>
              </div>
              <div className={showNames ? "projectSplit" : undefined}>
                <div>
                  {hiddenCode ? (
                    <p>
                      Join details hidden. Players with the code can still join.
                    </p>
                  ) : (
                    <>
                      <img src={info.qr} alt="Scan to join" />
                      <p>{info.url}</p>
                      <strong
                        aria-label={"Game code " + info.pin.split("").join(" ")}
                      >
                        {info.pin}
                      </strong>
                    </>
                  )}
                  <div className="projectRoster" role="status">
                    {room.players.length} / {room.duel ? 2 : 16} joined ·{" "}
                    {room.players.length === 1
                      ? "Waiting for players"
                      : !waitingPlayers.length
                        ? "Everyone ready"
                        : readyCount +
                          " ready · " +
                          waitingPlayers.length +
                          " waiting"}
                    {readyHint && (
                      <div className="text-base mt-2">{readyHint}</div>
                    )}
                    {room.players.length > 1 && (
                      <div className="projectReadiness" aria-hidden="true">
                        {room.players.map((_, index) => (
                          <span key={index} data-ready={index < readyCount} />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                {showNames && (
                  <div>
                    <button
                      type="button"
                      className="projectToggle"
                      aria-pressed={waitingOnly}
                      onClick={() => filterWaiting(!waitingOnly)}
                    >
                      {waitingOnly
                        ? "Show all players"
                        : "Waiting only (" + waitingPlayers.length + ")"}
                    </button>
                    {waitingOnly && !waitingPlayers.length && (
                      <div>No players waiting to confirm.</div>
                    )}
                    <ul aria-label="Lobby players" className="projectPlayers">
                      {(waitingOnly ? waitingPlayers : room.players).map(
                        (player) => (
                          <li
                            key={player.name}
                            data-ready={
                              player === room.players[0] || player.ready
                            }
                          >
                            <span>{player.name}</span>
                            <b>
                              {player === room.players[0]
                                ? "Host"
                                : player.ready
                                  ? "Ready"
                                  : player.readyExpired
                                    ? "Ready expired"
                                    : "Waiting"}
                            </b>
                          </li>
                        ),
                      )}
                    </ul>
                  </div>
                )}
              </div>
            </dialog>
          </div>
        </>
      ) : lookup !== "ready" ? (
        <div>
          <span role="status">
            {lookup === "checking"
              ? "Checking invitation…"
              : "Couldn’t check whether joining is enabled."}
          </span>
          {lookup === "failed" && (
            <button
              type="button"
              onClick={() => {
                setLookup("checking");
                recheck((n) => n + 1);
              }}
            >
              {online
                ? "Retry online invitation check"
                : "Retry phone invitation check"}
            </button>
          )}
        </div>
      ) : (
        <div>
          <button className="primary" disabled={busy} onClick={() => enable()}>
            {online ? <Globe size={20} /> : <Smartphone size={20} />}
            {online ? "Enable online joining" : "Enable phone joining"}
          </button>
          <small>
            {hosted
              ? "Players can join with a code at " + location.origin + "/join"
              : online
                ? settings?.configured
                  ? "Any network · Reusable ngrok address. Keep this PC on."
                  : "Any network · One public Cloudflare link for up to two hours. Keep this PC on."
                : "Same network · Use trusted Wi-Fi. Local HTTP is unencrypted."}
          </small>
          {online && settings?.configured && (
            <button type="button" disabled={busy} onClick={checkConnection}>
              Test ngrok without hosting
            </button>
          )}
          {online && settings?.canSave && (
            <details className="fixedSetup">
              <summary>
                {settings.configured
                  ? "Manage reusable link"
                  : "Set up a reusable link"}
              </summary>
              <p>
                Use the same join address after restarts with a free ngrok
                account. Open{" "}
                <a
                  href="https://dashboard.ngrok.com/get-started/your-authtoken"
                  target="_blank"
                  rel="noreferrer"
                >
                  your ngrok dashboard
                </a>{" "}
                and copy your authtoken. Only paste it here on the host PC.
                Windows encrypts it for this user.
              </p>
              <input
                ref={secret}
                type="password"
                autoComplete="off"
                aria-label="ngrok authtoken"
                placeholder="ngrok authtoken"
                maxLength={200}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => configure("save")}
              >
                Save on this PC
              </button>
              {settings.configured && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => configure("forget")}
                >
                  Forget token
                </button>
              )}
            </details>
          )}
          {online && settings?.configured && (
            <button type="button" disabled={busy} onClick={() => enable(true)}>
              Use a temporary Cloudflare link for 2 hours
            </button>
          )}
          <span role="status">
            {online && status === "Connecting…"
              ? "Checking the HTTPS address. This can take about a minute."
              : status}
          </span>
        </div>
      )}
    </section>
  );
}

export function InviteCopy({
  room,
  url,
  pin,
}: {
  room: LobbyInfo;
  url: string;
  pin: string;
}) {
  const [status, tell] = useState("");
  const [manual, showManual] = useState("");
  const fallback = useRef<HTMLTextAreaElement>(null);
  const message = invitationText(room, url, pin);
  useEffect(() => {
    showManual("");
    tell("");
  }, [message]);
  async function shareInvite() {
    try {
      await navigator.share({ text: message });
      showManual("");
      tell("");
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      showManual(message);
      tell("Sharing unavailable. Copy the selected invitation below.");
      if (manual === message) fallback.current?.select();
    }
  }
  useEffect(() => {
    if (manual) fallback.current?.select();
  }, [manual]);
  async function copyText(text: string, success: string) {
    try {
      await navigator.clipboard.writeText(text);
      showManual("");
      tell(success);
    } catch {
      showManual(text);
      tell("Copy the selected text below.");
      if (manual === text) fallback.current?.select();
    }
  }

  return (
    <>
      {" "}
      <button
        type="button"
        className="underline"
        onClick={() => copyText(url, "Address copied")}
      >
        Copy join address
      </button>
      <button
        type="button"
        className="block underline"
        onClick={() => copyText(pin, "Game code copied")}
      >
        Copy game code
      </button>
      <button
        type="button"
        className="block underline"
        onClick={() => copyText(message, "Invitation copied")}
      >
        Copy address and code
      </button>
      {typeof navigator.share === "function" && (
        <button type="button" className="block underline" onClick={shareInvite}>
          Share game invitation
        </button>
      )}
      <span role="status">{status}</span>
      {manual && (
        <textarea
          className="w-full"
          rows={manual === pin ? 1 : manual === url ? 2 : 9}
          ref={fallback}
          aria-label="Invitation text"
          readOnly
          value={manual}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </>
  );
}
