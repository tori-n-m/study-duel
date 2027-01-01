import { InviteTimer } from "./InviteTimer";
import { searchPreview, livePollDelay, liveRetryDelay } from "./liveTiming";
import {
  duelRatingReason,
  duelOutlook,
  knockoutFinish,
  knockoutStanding,
} from "./roundSummary";
import { answerText, pairFeedback } from "./pairFeedback";
import { ResultDownload } from "./ResultDownload";

import { answerHelp, answerKey } from "./answerKey";
import { Friends } from "./Friends";
import { InvitePhones, InviteCopy } from "./InvitePhones";
import { Review, type ReviewItem } from "./Review";
import { useState, useEffect, useRef } from "react";
import { Copy, Trophy, Radio, Users, Timer, Heart, Swords } from "lucide-react";
const hostNotice =
  "You’re now the host. The previous host’s pending friend invites were cleared. Start when everyone is ready.";
type Player = {
  name: string;
  score: number;
  lives: number;
  locked: boolean;
  ready: boolean;
  readyExpired?: boolean;
  out?: number;
  place?: number;
  delta?: number;
};
type State = {
  rivalScored?: boolean;
  questionStats?: ReviewItem["questionStats"];
  duel?: boolean;
  casual?: boolean;
  random?: boolean;
  searchClosed?: boolean;
  searchPaused?: boolean;
  searchIdle?: boolean;
  abandoned?: boolean;
  streak?: number;
  rating?: { before: number; after: number; average: number };
  title: string;
  level: string;
  invite?: boolean;
  closesAt?: number;
  occupancy?: number;
  deadline?: number;
  review?: ReviewItem[];
  phase: string;
  host: string;
  index: number;
  remaining: number;
  players: Player[];
  prompt?: string;
  choices?: string[];
  answer?: number;
  pick?: number;
  why?: string;
  nextRoom?: string;
  left?: boolean;
};
export function MatchHelp({ casual }: { casual: boolean }) {
  return (
    <details className="matchHelp">
      <summary>How random battles work</summary>
      <p>
        We look for a lobby on this server with the same subject, difficulty,
        format and stakes.{" "}
        {casual
          ? "Casual games ignore ratings and leave your Elo unchanged."
          : "If several competitive lobbies match, we favor the one closest to your Elo on average. If averages are equally close, we favor opponents whose individual ratings are closer to yours."}
      </p>
      <p>
        Among equally good matches, we prioritize solo hosts, then older
        lobbies. If none match, you host a new lobby. Keep it open while we
        search. You can also invite friends by code.
      </p>
      <p>
        After you leave a waiting lobby, random search skips it for one minute.
      </p>
    </details>
  );
}

export function Arena({
  hosted,
  phone = false,
  currentGame,
  name,
  code,
  api,
}: {
  hosted?: boolean;
  phone?: boolean;
  currentGame: () => Promise<string | undefined>;
  name: string;
  code: string;
  api: (op: string, body: object) => Promise<State>;
}) {
  const [room, set] = useState<State>(),
    [error, warn] = useState(""),
    [notice, notify] = useState(""),
    [busy, lock] = useState(false);
  const [resumeCode, offerResume] = useState<string>();
  const [activity, announce] = useState("");
  useEffect(() => {
    if (!activity) return;
    const timer = window.setTimeout(() => announce(""), 6000);
    return () => window.clearTimeout(timer);
  }, [activity]);
  const inviteHeading = useRef<HTMLHeadingElement>(null);
  const [readyLost, setReadyLost] = useState(false);
  const [removal, confirmRemoval] = useState<string>();
  const removalDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!removal) return;
    const dialog = removalDialog.current;
    if (
      !dialog ||
      room?.phase !== "waiting" ||
      room.host !== name ||
      !room.players.some((p) => p.name === removal && !p.ready)
    ) {
      dialog?.close();
      confirmRemoval(undefined);
    } else if (!dialog.open) dialog.showModal();
  }, [removal, room, name]);
  const pendingCancellation = useRef<"unready" | "pauseSearch" | null>(null);
  const checkingActivation = useRef<"ready" | "resumeSearch" | null>(null);
  const checkingLeave = useRef(false);
  const [uncertainAnswer, rememberAttempt] = useState<{
    index: number;
    choice: number;
  }>();
  const [failures, retryCount] = useState(0);
  const seq = useRef(0);
  const [deadline, setDeadline] = useState(0);
  const [clock, tick] = useState(0);
  const lobbyClock = room?.phase === "waiting";
  // Keep counting between server updates, including while a poll is delayed.
  // Only a server response can reveal answers or advance to the next question.
  useEffect(() => {
    if (!deadline) return;
    let timer: number;
    const update = () => {
      const now = performance.now();
      tick(now);
      // Disable controls at zero even when the last server update arrived
      // only a fraction of a countdown tick before the deadline.
      if (now < deadline)
        timer = window.setTimeout(
          update,
          Math.min(lobbyClock ? 1000 : 200, deadline - now),
        );
    };
    update();
    return () => window.clearTimeout(timer);
  }, [deadline, lobbyClock]);
  const remaining = Math.max(0, Math.ceil(deadline - clock));
  async function send(action: string, choice?: number, target?: string) {
    // Viewing a lobby renews readiness or matchmaking. Confirm a pending
    // cancellation before returning to normal polling.
    if (action === "view" && pendingCancellation.current)
      action = pendingCancellation.current;
    if (action !== "view") checkingActivation.current = null;
    const token = ++seq.current;
    offerResume(undefined);
    if (action !== "view") {
      lock(true);
      notify("");
    }
    try {
      const next = await api("arena", {
        expectedName: name,
        action,
        target,
        choice,
        code,
        index: room?.index,
      });
      if (seq.current !== token) return;
      pendingCancellation.current = null;
      if (next.nextRoom) {
        location.href =
          (phone ? "/join?pin=" : "/?room=") +
          encodeURIComponent(next.nextRoom);
        return;
      }
      if (next.left || (checkingLeave.current && next.invite)) {
        location.href = phone ? "/join" : "/";
        return;
      }
      retryCount(0);
      const now = performance.now();
      tick(now);
      const timed = next.phase === "question" || next.phase === "review";
      const samePhase =
        room?.index === next.index && room?.phase === next.phase;
      if (!samePhase) {
        notify("");
        announce("");
      }
      // A delayed retry could start matching or mark someone ready after
      // they stepped away. Read the lobby back before asking them to retry.
      if (checkingActivation.current && next.phase === "waiting") {
        if (
          checkingActivation.current === "resumeSearch" &&
          next.host === name &&
          next.searchPaused
        )
          notify(
            "Search is still paused. Choose Resume random search to try again.",
          );
        if (
          checkingActivation.current === "ready" &&
          next.host !== name &&
          next.players.some((p) => p.name === name && !p.ready)
        )
          notify(
            "Ready status wasn’t saved. Choose Ready to play to try again.",
          );
      }
      checkingActivation.current = null;
      if (checkingLeave.current) {
        checkingLeave.current = false;
        if (next.phase === "waiting")
          notify(
            "You’re still in this lobby. Choose Leave lobby again to exit.",
          );
        else if (next.phase === "question" || next.phase === "review")
          notify("The game started before you could leave.");
      }
      if (room?.phase === "waiting" && next.phase === "waiting") {
        const changes: string[] = [];
        for (const p of room.players) {
          if (!next.players.some((q) => q.name === p.name))
            changes.push(p.name + " left");
        }
        for (const p of next.players) {
          if (p.name === name) continue;
          const previous = room.players.find((q) => q.name === p.name);
          if (!previous) changes.push(p.name + " joined");
          else if (p.name !== next.host && p.ready !== previous.ready)
            changes.push(
              p.name + (p.ready ? " is ready" : " is no longer ready"),
            );
        }
        if (changes.length)
          announce(
            changes.length > 3
              ? changes.length + " lobby updates. Check the player list."
              : changes.join(" · "),
          );
      }
      if (room?.phase === "waiting" && next.invite)
        notify("You’re no longer in this lobby. Your Elo hasn’t changed.");
      if (
        room?.phase === "waiting" &&
        next.phase === "waiting" &&
        room.host !== next.host
      ) {
        notify(
          next.host === name
            ? hostNotice
            : next.host + " is now hosting the lobby.",
        );
      }
      if (
        next.phase !== "waiting" ||
        next.host === name ||
        action === "unready" ||
        next.players.find((p) => p.name === name)?.ready
      ) {
        setReadyLost(false);
      } else if (
        action === "view" &&
        room?.players?.find((p) => p.name === name)?.ready
      ) {
        setReadyLost(true);
      }
      setDeadline(
        next.phase === "waiting"
          ? now + next.remaining
          : timed
            ? Math.min(
                samePhase && deadline ? deadline : Infinity,
                now + next.remaining,
              )
            : 0,
      );
      if (next.invite && typeof next.remaining === "number")
        next.closesAt = now + next.remaining;
      set(next);
      warn("");
    } catch (e) {
      if (seq.current === token) {
        const disconnected =
          e instanceof TypeError || (e as Error).name === "TimeoutError";
        if (room?.phase === "finished" && action === "rematch") {
          // A lost reply or a room joined in another tab can leave this
          // player in a lobby. Check membership without replaying the write.
          const active = await currentGame().catch(() => undefined);
          if (seq.current !== token) return;
          const canResume = active && active !== code;
          if (canResume) offerResume(active);
          const reason = disconnected
            ? "Couldn’t confirm the rematch."
            : (e as Error).message;
          warn(
            canResume
              ? reason + " You’re in a live room. Resume it below."
              : disconnected
                ? reason + " Check your connection and try again."
                : reason,
          );
          return;
        }
        if (disconnected) {
          if (action === "unready" || action === "pauseSearch")
            pendingCancellation.current = action;
          if (action === "ready" || action === "resumeSearch")
            checkingActivation.current = action;
          if (action === "leave") checkingLeave.current = true;
          if (action === "answer" && room && choice !== undefined)
            rememberAttempt({ index: room.index, choice });
          retryCount((n) => n + 1);
          warn(
            checkingActivation.current === "resumeSearch"
              ? "Checking whether random search resumed…"
              : checkingActivation.current === "ready"
                ? "Checking your ready status…"
                : pendingCancellation.current === "pauseSearch"
                  ? "Search pause unconfirmed. Retrying…"
                  : pendingCancellation.current === "unready"
                    ? "Ready cancellation unconfirmed. Retrying…"
                    : checkingLeave.current
                      ? "Checking whether you left the lobby…"
                      : room?.invite
                        ? "Rechecking the invitation…"
                        : room?.phase === "waiting"
                          ? "Reconnecting to the lobby…"
                          : "Reconnecting… The game clock keeps running.",
          );
        } else {
          pendingCancellation.current = null;
          retryCount(0);
          if (action === "view" && checkingLeave.current) {
            // Leaving can delete the last player's lobby or free a seat
            // that is filled before the next poll. Verify membership first.
            const left = await currentGame().then(
              (active) => active !== code,
              () => false,
            );
            if (seq.current !== token) return;
            if (left) {
              location.href = phone ? "/join" : "/";
              return;
            }
          }
          // The last spot may disappear between preview and join. Retry
          // only the invitation lookup, never the membership change.
          if (action === "view" || (action === "join" && room?.invite)) {
            warn((e as Error).message);
            notify("");
            set(undefined);
            setDeadline(0);
            if (action === "join") {
              const active = await currentGame().catch(() => undefined);
              if (seq.current === token && active && active !== code)
                offerResume(active);
            }
            return;
          }
          notify((e as Error).message);
        }
        if (room) set({ ...room });
      }
    } finally {
      if (seq.current === token) lock(false);
    }
  }
  const done = room?.phase === "finished",
    waiting = room?.phase === "waiting",
    review = room?.phase === "review";
  useEffect(() => {
    if (done || busy || (!failures && !room && error)) return;
    // The server keeps time. Refresh on return instead of polling a sleeping phone.
    let timer: number | undefined;
    let pending = false;
    const refresh = () => {
      window.clearTimeout(timer);
      if (document.hidden || pending) return;
      pending = true;
      void send("view");
    };
    // Reviews have a fixed end time. Refresh at the transition instead
    // of repeatedly downloading the same feedback on every phone.
    const pollDelay = room ? livePollDelay(room.phase, room.remaining) : 0;
    if (!document.hidden)
      timer = window.setTimeout(
        refresh,
        failures
          ? liveRetryDelay(room?.phase, failures)
          : room?.invite
            ? 10000
            : pollDelay,
      );
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) refresh();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", restored);
    window.addEventListener("online", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", restored);
      window.removeEventListener("online", refresh);
    };
  }, [room, busy, error, done, failures]);
  const me = room?.players?.find((p) => p.name === name);
  const opponent = room?.duel
    ? room.players?.find((p) => p.name !== name)
    : undefined;
  const gap = me && opponent ? me.score - opponent.score : 0;
  const left = room ? 7 - room.index - Number(review) : 0;
  const outlook = opponent ? duelOutlook(gap, left) : "";
  const lobbyTime =
    remaining <= 60000
      ? Math.ceil(remaining / 1000) + "s"
      : Math.ceil(remaining / 60000) + " min";
  const lobbyCountdown =
    remaining > 0 ? "Lobby closes in " + lobbyTime : "Checking lobby status…";
  const pendingPlayers = waiting
    ? room.players.slice(1).filter((p) => !p.ready)
    : [];
  const everyoneReady =
    waiting && room.players.length > 1 && !pendingPlayers.length;
  const canStart = everyoneReady && !busy && remaining > 0;
  const startGame = () => void send("start");
  const contenders = room?.players?.filter((player) => player.lives > 0) ?? [];
  const accepting =
    room?.phase === "question" && !me?.locked && remaining > 0 && !!me?.lives;
  const attemptedChoice =
    accepting &&
    !busy &&
    uncertainAnswer &&
    uncertainAnswer.index === room?.index
      ? uncertainAnswer.choice
      : undefined;
  const standing =
    me && room && !room.duel && !room.abandoned && !waiting && !done
      ? knockoutStanding(room.players, me)
      : undefined;
  const liveRanks =
    room && standing && (review || room.index > 0)
      ? new Map(
          room.players.map((player) => [
            player.name,
            knockoutStanding(room.players, player),
          ]),
        )
      : undefined;
  const lastLife = contenders.filter((p) => p.lives === 1).length;
  const eliminated =
    review && room ? room.players.filter((p) => p.out === room.index + 1) : [];
  const answered = contenders.filter((player) => player.locked).length;
  const rivals =
    done && me?.place ? room.players.filter((p) => p.name !== name) : [];
  const draws = rivals.filter((p) => p.place === me?.place).length;
  const tied = draws > 0;
  const question = useRef<HTMLDivElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (done) result.current?.focus();
    else if (room?.phase === "review" && feedback.current) {
      const box = feedback.current.getBoundingClientRect();
      if (box.top < 0 || box.bottom > window.innerHeight)
        feedback.current.scrollIntoView({ block: "center" });
    } else if (room?.phase === "question" && question.current) {
      question.current.focus({ preventScroll: true });
      const box = question.current.getBoundingClientRect();
      if (box.top < 0 || box.bottom > window.innerHeight)
        question.current.scrollIntoView({ block: "start" });
    }
  }, [room?.index, room?.phase, done, failures]);
  const resumeLink = error && resumeCode && (
    <a
      className="block py-3 font-bold underline"
      href={(phone ? "/join?pin=" : "/?room=") + encodeURIComponent(resumeCode)}
    >
      Resume current live game
    </a>
  );
  return (
    <article
      className={
        "knock" +
        (waiting && !failures ? " pregame" : "") +
        (waiting && !phone && name === room?.host && !failures
          ? " hostRoom"
          : "")
      }
    >
      <div className="liveStrip">
        <Radio size={18} />{" "}
        {!room ? "LIVE GAME" : room.duel ? "LIVE DUEL" : "LIVE KNOCKOUT"}{" "}
        <span>{room?.level}</span>
      </div>
      {error && !done && (
        <div role="alert">
          {error}{" "}
          <button disabled={busy} onClick={() => send("view")}>
            Retry
          </button>
          {resumeLink}
        </div>
      )}
      {failures > 0 && waiting && me && (
        <div className="reconnectState break-words">
          <strong>Last lobby update · {room.title}</strong>
          <p>
            {room.casual
              ? "Casual · No Elo change"
              : "Competitive · Elo at stake"}{" "}
            · {room.players.length} of {room.duel ? 2 : 16} joined
          </p>
          <p>
            {room.host === name
              ? "You were hosting. Check the roster before starting."
              : me.ready
                ? "You were ready. You may need to confirm again."
                : "You hadn’t confirmed readiness yet."}
          </p>
          <span role="timer">
            {remaining > 0
              ? "Estimated lobby time left · " + lobbyTime
              : "Checking lobby status…"}
          </span>
        </div>
      )}
      {failures > 0 && room && me && (room.phase === "question" || review) && (
        <div className="reconnectState break-words">
          <strong>Last update · Question {room.index + 1} of 7</strong>
          <p>
            {room.duel && opponent
              ? "Duel score · " + me.score + "–" + opponent.score
              : me.score +
                " correct · " +
                me.lives +
                (me.lives === 1 ? " life" : " lives")}
          </p>
          <p>
            {review
              ? "Reviewing answers"
              : !me.lives
                ? "Watching"
                : me.locked
                  ? "Answer confirmed" +
                    (room.pick === undefined ? "" : " · " + "ABCD"[room.pick])
                  : uncertainAnswer && uncertainAnswer.index === room.index
                    ? "Tried " +
                      "ABCD"[uncertainAnswer.choice] +
                      " · Awaiting confirmation"
                    : "No answer confirmed yet"}
          </p>
          <span role="timer">
            {remaining > 0
              ? "Estimated " +
                (review ? "review" : "answer") +
                " time left · " +
                Math.ceil(remaining / 1000) +
                "s"
              : "Waiting for the latest game state."}
          </span>
          {room.prompt && (
            <div className="mt-3 border-t pt-2">
              <strong>{room.prompt}</strong>
              {room.pick !== undefined && room.choices?.[room.pick] && (
                <p>Your answer &middot; {room.choices[room.pick]}</p>
              )}
              {review && room.answer !== undefined && (
                <p>Correct answer &middot; {room.choices?.[room.answer]}</p>
              )}
            </div>
          )}
        </div>
      )}
      {notice && !error && !done && (
        <div role="alert">
          {notice}{" "}
          {notice === hostNotice &&
            waiting &&
            room.host === name &&
            !failures && (
              <button
                type="button"
                className="underline min-h-11 mr-3"
                onClick={() => inviteHeading.current?.focus()}
              >
                Go to invitations
              </button>
            )}
          <button type="button" onClick={() => notify("")}>
            Dismiss
          </button>
        </div>
      )}
      {!room && !error && <p>Connecting…</p>}
      {room && !failures && (
        <>
          <div className="roomHead">
            <h2>{room.title}</h2>
            {(waiting || room.invite) && (
              <div className="matchFacts">
                <span>
                  <Users />
                  {room.duel ? "1 vs 1" : "2–16 players"}
                </span>
                <span>
                  <Timer />
                  15s each
                </span>
                {!room.duel && (
                  <span>
                    <Heart />3 lives
                  </span>
                )}
                <span>
                  <Swords />
                  {room.casual ? "Casual" : "Competitive"}
                </span>
              </div>
            )}
          </div>
          {(waiting || room.invite) && (
            <>
              <section className="inviteHub">
                {waiting && room.host === name && (
                  <h3 ref={inviteHeading} tabIndex={-1}>
                    Invite players
                  </h3>
                )}
                {room.host !== name && (
                  <p>
                    Hosted by <b>{room.host}</b>
                  </p>
                )}
                {room.invite && room.deadline && (
                  <p id="inviteCapacity" role="status">
                    {room.occupancy} of {room.duel ? 2 : 16} players · Lobby
                    closes at{" "}
                    {new Date(room.deadline).toLocaleTimeString(undefined, {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </p>
                )}
                {room.invite && room.closesAt !== undefined && (
                  <InviteTimer end={room.closesAt} />
                )}
                <p className="rules" id="inviteRules">
                  {room.invite && room.random && searchPreview(room) + " "}
                  {room.duel
                    ? "Most correct answers after seven questions wins."
                    : "A miss or timeout costs a life. Last player standing wins, or the highest score after seven questions."}{" "}
                  {room.casual
                    ? "No Elo change."
                    : "Leaving after the start still counts toward Elo."}
                </p>
                {!room.invite && room.random && (
                  <div className="searchControls">
                    <p role="status">
                      {room.searchClosed
                        ? "Random search ended · The lobby closes soon."
                        : room.searchPaused
                          ? room.players.length >= (room.duel ? 2 : 16)
                            ? "Lobby full · Random search paused."
                            : "Random search paused · Invitations still work."
                          : room.searchIdle
                            ? "Waiting for the host to reconnect. Random search will resume automatically."
                            : room.players.length >= (room.duel ? 2 : 16)
                              ? everyoneReady
                                ? room.host === name
                                  ? "Lobby full · You can start the game."
                                  : "Lobby full · Waiting for the host to start."
                                : "Lobby full · Waiting for everyone to confirm."
                              : "Searching for players on this server…"}
                    </p>
                    {room.host === name && !room.searchClosed && (
                      <button
                        type="button"
                        className="localLink"
                        disabled={busy}
                        onClick={() =>
                          send(
                            room.searchPaused ? "resumeSearch" : "pauseSearch",
                          )
                        }
                      >
                        {room.searchPaused
                          ? "Resume random search"
                          : "Pause random search"}
                      </button>
                    )}
                  </div>
                )}
                {waiting && (
                  <Friends
                    key={name}
                    expectedName={name}
                    capacity={room.duel ? 2 : 16}
                    inLobby={!room.invite}
                    phone={phone}
                    room={room.host === name ? code : undefined}
                    roster={room.players.map((player) => player.name)}
                  />
                )}
                {room.invite ? (
                  <button
                    className="primary"
                    disabled={busy}
                    aria-describedby={
                      room.deadline
                        ? "inviteCapacity inviteRules"
                        : "inviteRules"
                    }
                    onClick={() => send("join")}
                  >
                    {room.duel ? "Join duel" : "Join knockout"}
                  </button>
                ) : (
                  <>
                    {phone && room.host === name && (
                      <div className="mobileHostCode">
                        <small>Game code</small>
                        <output aria-label="Game code">{code}</output>
                        <small>{location.origin}/join</small>
                        <InviteCopy
                          room={room}
                          url={location.origin + "/join"}
                          pin={code}
                        />
                      </div>
                    )}
                    {!phone && room.host === name && (
                      <>
                        {!hosted && (
                          <InvitePhones
                            start={startGame}
                            canStart={canStart}
                            countdown={lobbyCountdown}
                            urgent={remaining <= 60000}
                            room={room}
                            api={api}
                            code={code}
                          />
                        )}
                        <InvitePhones
                          hosted={hosted}
                          start={startGame}
                          canStart={canStart}
                          countdown={lobbyCountdown}
                          urgent={remaining <= 60000}
                          room={room}
                          online
                          api={api}
                          code={code}
                        />
                      </>
                    )}
                    {!phone && <LocalInvite hosted={hosted} code={code} />}
                  </>
                )}
              </section>
            </>
          )}
          {me && (
            <>
              {done ? (
                <>
                  <div
                    className="liveResult"
                    ref={result}
                    tabIndex={-1}
                    role="status"
                  >
                    {room.abandoned ? (
                      "No answers submitted. Elo and streaks unchanged."
                    ) : (
                      <>
                        <Trophy aria-hidden="true" />
                        {room.duel
                          ? tied
                            ? "Draw"
                            : me.place === 1
                              ? "You won"
                              : "You lost"
                          : (tied ? "Tied for #" : "Place #") +
                            me.place +
                            " of " +
                            room.players.length}{" "}
                        ·{" "}
                        {room.duel && opponent && (
                          <>
                            {me.score}–{opponent.score} ·{" "}
                          </>
                        )}
                        {room.casual ? (
                          "Casual · No Elo change"
                        ) : (
                          <>
                            {me.delta! > 0 ? "+" : ""}
                            {me.delta} Elo
                          </>
                        )}
                      </>
                    )}
                  </div>

                  {!room.abandoned && me.place && (
                    <ResultDownload
                      name={name}
                      game={{
                        title: room.title,
                        score: me.score,
                        opponentScore: opponent?.score,
                        delta: me.delta,
                        live: {
                          duel: !!room.duel,
                          casual: !!room.casual,
                          level: room.level,
                          place: me.place!,
                          tied,
                          players: room.players.length,
                          questions: me.out ?? room.index + 1,
                        },
                      }}
                    />
                  )}
                  {room.rating && (
                    <details className="ratingBreakdown">
                      <summary>
                        Your Elo · {room.rating.before} → {room.rating.after}
                      </summary>
                      {room.streak !== undefined && (
                        <p>
                          Win streak after this game · {room.streak}. Only an
                          outright competitive win extends your streak.
                        </p>
                      )}
                      {!room.duel && me.place && (
                        <p className="relativeFinish">
                          Opponents · {me.place - 1} ahead · {draws} tied with
                          you · {rivals.length - draws - (me.place - 1)} behind
                        </p>
                      )}
                      {room.duel ? (
                        <>
                          <p>Opponent rating · {room.rating.average} Elo</p>
                          <p>
                            {duelRatingReason(
                              room.rating.before,
                              room.rating.average,
                              gap,
                              room.rating.after - room.rating.before,
                            )}
                          </p>
                          <p>
                            Only the result counts toward Elo. The score margin
                            makes no difference.
                          </p>
                        </>
                      ) : (
                        <>
                          <p>Average opponent rating · {room.rating.average}</p>
                          <p>
                            Your finish counts as a win against each player
                            below you, a draw against anyone tied with you and a
                            loss against each player above you. Your Elo change
                            is the rounded average of those individual changes.
                          </p>
                        </>
                      )}
                    </details>
                  )}
                  {error && <p role="alert">{error}</p>}
                  {resumeLink}
                  <button
                    className="primary"
                    disabled={busy}
                    aria-describedby="rematchRules"
                    onClick={() => send("rematch")}
                  >
                    {busy
                      ? "Connecting…"
                      : error
                        ? "Retry rematch"
                        : room.host === name
                          ? "Host rematch"
                          : "Join rematch"}
                  </button>
                  <small id="rematchRules">
                    {room.casual
                      ? "Casual · No Elo change."
                      : "Competitive · Elo at stake."}{" "}
                    {room.title} · {room.level} ·{" "}
                    {room.duel ? "Live duel" : "Knockout"}. Everyone joins and
                    confirms again.
                  </small>
                  {room.review && (
                    <Review
                      player={name}
                      items={room.review}
                      score={room.abandoned ? undefined : me.score}
                    />
                  )}
                </>
              ) : (
                !waiting && (
                  <>
                    <div className="liveStrip">
                      Question {room.index + 1} of 7{" "}
                      <span>
                        {room.duel
                          ? me.score + " correct"
                          : me.lives === 1
                            ? "1 life"
                            : me.lives + " lives"}{" "}
                        ·{" "}
                        {review
                          ? room.index === 6 || contenders.length < 2
                            ? "Results in "
                            : "Next in "
                          : ""}
                        {Math.ceil(remaining / 1000)}s
                      </span>
                    </div>
                    <span
                      className="sr-only answerWarning"
                      role="status"
                      aria-atomic="true"
                    >
                      {accepting && !busy && remaining <= 5000
                        ? "Five seconds or less to answer."
                        : ""}
                    </span>
                    <progress
                      className="liveTime"
                      data-urgent={!review && remaining <= 5000}
                      aria-label={
                        review
                          ? "Review time remaining"
                          : "Answer time remaining"
                      }
                      max={review ? 4500 : 15000}
                      value={remaining}
                      aria-valuetext={
                        Math.ceil(remaining / 1000) + " seconds remaining"
                      }
                    />
                    {!me.lives && (
                      <p role="status">
                        Eliminated in question {me.out} with {me.score} of{" "}
                        {me.out} correct. Stay for the final standings or return
                        home.
                      </p>
                    )}
                    {!review && (me.locked || !me.lives) && (
                      <div role="status" className="answerProgress">
                        <strong>
                          {me.lives
                            ? "Answer locked" +
                              (room.pick === undefined
                                ? ""
                                : " · " + "ABCD"[room.pick])
                            : "Watching"}
                        </strong>
                        <span>
                          {answered} of {contenders.length} answered
                        </span>
                        <div aria-hidden="true">
                          {contenders.map((p, i) => (
                            <i key={i} data-filled={i < answered} />
                          ))}
                        </div>
                      </div>
                    )}
                    {room.prompt && (
                      <>
                        <div
                          ref={question}
                          tabIndex={-1}
                          role="group"
                          className="knockQuestion"
                          aria-labelledby="livePrompt"
                          aria-describedby={
                            accepting ? "questionContext liveKeys" : undefined
                          }
                          onKeyDown={(e) => {
                            if (busy || !accepting) return;
                            const choice = answerKey(
                              e,
                              room.choices?.length ?? 0,
                            );
                            if (choice !== undefined)
                              void send("answer", choice);
                          }}
                        >
                          {accepting && (
                            <div id="questionContext">
                              <span className="sr-only">
                                Question {room.index + 1} of 7.{" "}
                                {room.duel
                                  ? "You have " + me.score + " correct."
                                  : me.lives > 1
                                    ? me.lives + " lives left."
                                    : ""}
                              </span>
                              {!room.duel && me.lives === 1 && (
                                <strong className="block text-sm text-rose-800">
                                  Last life · A miss or timeout knocks you out.
                                </strong>
                              )}
                            </div>
                          )}
                          <h3 id="livePrompt">{room.prompt}</h3>
                          <div
                            ref={feedback}
                            role="status"
                            aria-atomic="true"
                            className="liveFeedback"
                            data-right={room.pick === room.answer}
                          >
                            {review && room.answer !== undefined ? (
                              <>
                                <span className="block text-sm font-bold roundImpact">
                                  {room.pick === room.answer
                                    ? "+1 point"
                                    : room.duel
                                      ? "No point"
                                      : me.lives === 0
                                        ? "Last life lost · Knocked out"
                                        : me.lives === 1
                                          ? "Life lost · 1 life left"
                                          : "Life lost · " +
                                            me.lives +
                                            " lives left"}
                                  {room.duel &&
                                    !room.abandoned &&
                                    opponent &&
                                    (gap === 0
                                      ? " · Tied"
                                      : gap > 0
                                        ? " · You lead by " + gap
                                        : " · You trail by " + -gap)}
                                </span>
                                <strong>
                                  {room.pick === undefined ? (
                                    "Time’s up."
                                  ) : room.pick === room.answer ? (
                                    "Correct!"
                                  ) : (
                                    <span className="block font-normal break-words">
                                      You chose {"ABCD"[room.pick]} ·{" "}
                                      {room.choices?.[room.pick]}
                                    </span>
                                  )}{" "}
                                  Correct answer · {"ABCD"[room.answer]} ·{" "}
                                  {room.choices &&
                                    answerText(
                                      room.prompt,
                                      room.choices[room.answer],
                                    )}
                                </strong>
                                <p>
                                  {(room.pick !== undefined && room.choices
                                    ? pairFeedback(
                                        room.prompt,
                                        room.choices[room.answer],
                                        room.choices[room.pick],
                                      )
                                    : null) ?? room.why}
                                </p>
                              </>
                            ) : !remaining && !me.locked ? (
                              "Time’s up · Waiting for results"
                            ) : null}
                          </div>
                          {attemptedChoice !== undefined && (
                            <strong
                              className="block text-rose-800"
                              role="alert"
                            >
                              Answer not confirmed. You tried{" "}
                              {"ABCD"[attemptedChoice]}. Choose again before
                              time runs out.
                            </strong>
                          )}
                          {accepting && (
                            <span id="liveKeys" className="liveKeys">
                              {answerHelp}
                            </span>
                          )}
                          {room.choices?.map((c, i) => (
                            <button
                              key={room.index + "-" + i}
                              className="choice"
                              disabled={busy || !accepting}
                              aria-keyshortcuts={
                                accepting
                                  ? "ABCD"[i] + " " + (i + 1)
                                  : undefined
                              }
                              aria-pressed={room.pick === i}
                              aria-description={
                                attemptedChoice === i
                                  ? "Previous attempt unconfirmed"
                                  : undefined
                              }
                              data-unconfirmed={attemptedChoice === i}
                              data-correct={room.answer === i}
                              data-wrong={
                                review && room.pick === i && room.answer !== i
                              }
                              onClick={() => send("answer", i)}
                            >
                              <b>{"ABCD"[i]}</b>
                              <span className="choiceText">{c}</span>
                              {room.answer === i ? (
                                <strong>Correct</strong>
                              ) : review && room.pick === i ? (
                                <strong>Miss</strong>
                              ) : null}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </>
                )
              )}
              <section className="roster">
                <h3>
                  {done ? "Final standings" : waiting ? "Lobby" : "Standings"} ·{" "}
                  {room.players.length}
                </h3>
                {waiting && (
                  <>
                    <dialog
                      ref={removalDialog}
                      className="removeGuest"
                      aria-labelledby="removeTitle"
                      onClose={() => confirmRemoval(undefined)}
                    >
                      <h3 id="removeTitle">
                        Remove {removal} from this lobby?
                      </h3>
                      <p>
                        They can rejoin with the game code. Their Elo stays the
                        same.
                      </p>
                      <button
                        autoFocus
                        onClick={() => removalDialog.current?.close()}
                      >
                        Cancel
                      </button>
                      <button
                        disabled={busy || !removal}
                        onClick={() => {
                          removalDialog.current?.close();
                          if (removal) void send("remove", undefined, removal);
                        }}
                      >
                        Confirm removal
                      </button>
                    </dialog>
                    <p
                      className="lobbyExpiry"
                      role="timer"
                      data-urgent={remaining <= 60000}
                    >
                      <Timer size={15} aria-hidden="true" />
                      {lobbyCountdown}
                    </p>
                    <span role="status" className="sr-only">
                      {!remaining
                        ? "Checking lobby status."
                        : remaining <= 60000
                          ? "Less than a minute left to start the game."
                          : ""}
                    </span>
                    <p className="readyLine" id="lobbyReadiness" role="status">
                      {room.players.length === 1
                        ? "Waiting for another player…"
                        : everyoneReady
                          ? "Everyone is ready"
                          : room.players.length -
                            pendingPlayers.length +
                            " of " +
                            room.players.length +
                            " ready"}
                    </p>
                    {room.host !== name && (
                      <p className="readyHint" id="readyHint" role="status">
                        {me.ready
                          ? "Keep this tab open and visible to stay ready."
                          : me.readyExpired
                            ? "Your ready status expired. Confirm again and keep this tab visible."
                            : readyLost
                              ? "Your ready status changed. Confirm again when you’re ready."
                              : "Confirm when you’re ready for the host to start."}
                      </p>
                    )}
                    {room.host === name ? (
                      <button
                        className="primary launch"
                        aria-describedby={
                          pendingPlayers.length
                            ? "lobbyReadiness waitingPlayers"
                            : "lobbyReadiness"
                        }
                        disabled={!canStart}
                        onClick={startGame}
                      >
                        {room.duel ? "Start duel" : "Start knockout"}
                      </button>
                    ) : (
                      <button
                        className="primary launch"
                        disabled={busy || !remaining}
                        aria-describedby="readyHint"
                        aria-pressed={me?.ready}
                        onClick={() => send(me?.ready ? "unready" : "ready")}
                      >
                        {me?.ready ? "Ready · Cancel" : "Ready to play"}
                      </button>
                    )}
                    {room.host === name && pendingPlayers.length > 0 && (
                      <p className="readyLine break-words" id="waitingPlayers">
                        Waiting for{" "}
                        <strong>
                          {pendingPlayers.map((p) => p.name).join(", ")}
                        </strong>{" "}
                        to confirm.
                      </p>
                    )}
                  </>
                )}
                {waiting && (
                  <div
                    className="lobbyActivity"
                    role="status"
                    aria-atomic="true"
                  >
                    {activity}
                  </div>
                )}
                {review && room.abandoned && (
                  <div className="duelUpdate" role="status">
                    No answers submitted. Elo and streaks unchanged.
                  </div>
                )}
                {me && opponent && !waiting && !done && !room.abandoned && (
                  <div className="duelUpdate" role="status" aria-atomic="true">
                    <strong>
                      {left === 0
                        ? gap === 0
                          ? "Draw"
                          : gap > 0
                            ? "You won"
                            : "You lost"
                        : gap === 0
                          ? "Tied"
                          : gap > 0
                            ? "You lead"
                            : "You trail"}{" "}
                      {me.score}–{opponent.score}
                    </strong>
                    {" · "}
                    {left === 0
                      ? "Final score"
                      : left === 1
                        ? "Last question"
                        : left + " questions left"}
                    {review && room.rivalScored !== undefined && (
                      <span className="block">
                        Q{room.index + 1} &middot;{" "}
                        {room.rivalScored
                          ? "Opponent scored"
                          : "No point for opponent"}
                      </span>
                    )}
                    {outlook && (
                      <span className="block font-semibold">{outlook}</span>
                    )}
                  </div>
                )}
                {!room.duel && !waiting && !done && !room.abandoned && (
                  <div
                    className="knockoutUpdate"
                    role="status"
                    aria-atomic="true"
                  >
                    <strong>
                      {contenders.length} of {room.players.length} still in
                    </strong>
                    {lastLife > 0 && (
                      <span> · {lastLife} on their last life</span>
                    )}
                    {standing && (review || room.index > 0) && (
                      <span className="block font-semibold">
                        {me?.out ? "Your placement" : "Your live rank"} ·{" "}
                        {standing.tied ? "Tied for " : ""}#{standing.place} of{" "}
                        {room.players.length}
                      </span>
                    )}
                    {room.questionStats && (
                      <span className="block">
                        Q{room.index + 1} &middot; {room.questionStats.correct}{" "}
                        of {room.questionStats.total} correct
                        {room.questionStats.timedOut > 0 && (
                          <> &middot; {room.questionStats.timedOut} timed out</>
                        )}
                      </span>
                    )}
                    {eliminated.length > 0 && (
                      <div>
                        Out on Q{room.index + 1} ·{" "}
                        {eliminated
                          .map((p) => (p.name === name ? "You" : p.name))
                          .join(", ")}
                      </div>
                    )}
                  </div>
                )}
                {done && !room.duel && !room.abandoned && (
                  <p className="standingRules">
                    <strong className="block">
                      {knockoutFinish(
                        room.index + 1,
                        contenders.length,
                        room.players.filter((p) => p.place === 1).length,
                      )}
                    </strong>
                    Survivors rank first. Among eliminated players, lasting
                    longer ranks higher. Correct answers break ties within each
                    group.
                  </p>
                )}
                {[...room.players]
                  .sort(
                    (a, b) =>
                      (a.place ?? 0) - (b.place ?? 0) ||
                      (b.out ?? 8) - (a.out ?? 8) ||
                      b.score - a.score,
                  )
                  .map((p) => (
                    <div
                      className="liveRow"
                      key={p.name}
                      data-self={p.name === name}
                    >
                      {liveRanks ? (
                        <i className="livePlace">
                          <span className="sr-only">
                            {liveRanks.get(p.name)?.tied
                              ? "Tied for "
                              : "Rank "}
                          </span>
                          #{liveRanks.get(p.name)?.place}
                        </i>
                      ) : (
                        <i aria-hidden="true">{p.name[0].toUpperCase()}</i>
                      )}
                      <b>
                        {done && !room.abandoned && "#" + p.place + " "}
                        {p.name}
                        {p.name === name ? " (you)" : ""}
                      </b>
                      <span>
                        {waiting ? (
                          p.name === room.host ? (
                            "Host"
                          ) : p.ready ? (
                            "Ready"
                          ) : p.readyExpired ? (
                            "Ready expired"
                          ) : (
                            "Not ready"
                          )
                        ) : done ? (
                          <>
                            {p.score}/{p.out ?? room.index + 1} correct
                            {!room.duel && !room.abandoned && (
                              <small className="finishState">
                                {p.out
                                  ? "Out on Q" + p.out
                                  : p.lives === 1
                                    ? "1 life left"
                                    : p.lives + " lives left"}
                              </small>
                            )}
                          </>
                        ) : !p.lives ? (
                          <>
                            {p.score}/{p.out} correct
                            <small className="finishState">
                              Out on Q{p.out}
                            </small>
                          </>
                        ) : (
                          <>
                            <span aria-hidden="true">
                              {(room.duel ? "" : p.lives + " ♥ · ") +
                                p.score +
                                " pts" +
                                (p.locked && !review ? " ✓" : "")}
                            </span>
                            <span className="sr-only">
                              {!room.duel &&
                                (p.lives === 1
                                  ? "1 life, "
                                  : p.lives + " lives, ")}
                              {p.score === 1 ? "1 point" : p.score + " points"}
                              {!review &&
                                (p.locked ? ", answer locked" : ", answering")}
                            </span>
                          </>
                        )}
                        {waiting &&
                          room.host === name &&
                          p.name !== name &&
                          !p.ready && (
                            <button
                              disabled={busy}
                              className="block underline"
                              aria-label={"Remove " + p.name}
                              aria-haspopup="dialog"
                              onClick={() => confirmRemoval(p.name)}
                            >
                              Remove
                            </button>
                          )}
                      </span>
                    </div>
                  ))}
              </section>
            </>
          )}
        </>
      )}
      {waiting && !failures ? (
        <>
          {room.host === name && room.players.length > 1 && (
            <small id="hostTransfer" className="block text-center">
              If you leave, {room.players[1].name} becomes the host. Your
              pending friend invites will be cleared.
            </small>
          )}
          <button
            aria-describedby={
              room.host === name && room.players.length > 1
                ? "hostTransfer"
                : undefined
            }
            className="exitRoom"
            disabled={busy}
            onClick={() => send("leave")}
          >
            Leave lobby
          </button>
        </>
      ) : me?.lives && (room?.phase === "question" || review) ? (
        <details className="mt-4">
          <summary className="cursor-pointer py-3 font-semibold">
            Return home
          </summary>
          <p id="exitWarning">
            The game clock keeps running. Unanswered questions count as misses.{" "}
            {room.casual
              ? "This casual game won’t change your Elo."
              : "This competitive result still counts toward your Elo."}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              className="min-h-11 font-bold"
              onClick={(e) => {
                const panel = e.currentTarget.closest("details");
                if (panel) panel.open = false;
                if (question.current) question.current.focus();
                else panel?.querySelector("summary")?.focus();
              }}
            >
              Stay in game
            </button>
            <a
              className="py-3 underline"
              href={phone ? "/join" : "/"}
              aria-describedby="exitWarning"
            >
              Return home anyway
            </a>
          </div>
        </details>
      ) : (
        <a href={phone ? "/join" : "/"}>Return home</a>
      )}
    </article>
  );
}

function LocalInvite({ code, hosted }: { code: string; hosted?: boolean }) {
  const url = location.origin + "/?room=" + encodeURIComponent(code);
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (state === "manual") field.current?.select();
    if (state !== "copied") return;
    const timer = window.setTimeout(() => setState("idle"), 3000);
    return () => window.clearTimeout(timer);
  }, [state]);
  return (
    <>
      <button
        type="button"
        className="localLink"
        aria-describedby="localScope"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setState("copied");
          } catch {
            setState("manual");
            field.current?.select();
          }
        }}
      >
        <Copy size={16} aria-hidden="true" /> Copy invite link
      </button>
      <small id="localScope">
        {hosted
          ? "Share with players who have an account."
          : "For another browser on this PC."}
      </small>
      <div role="status">
        {state === "copied"
          ? "Link copied"
          : state === "manual"
            ? "Copy the selected link below."
            : ""}
      </div>
      {state === "manual" && (
        <input
          ref={field}
          readOnly
          value={url}
          aria-label="Local lobby link"
          aria-describedby="localScope"
          onFocus={(e) => e.target.select()}
        />
      )}
    </>
  );
}
