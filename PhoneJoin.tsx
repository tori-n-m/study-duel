import { flushSync } from "react-dom";
import { Division } from "./Division";
import { nameSuggestion } from "./nameSuggestion";
import { InviteTimer } from "./InviteTimer";
import { searchPreview } from "./liveTiming";
import { useFavorites } from "./useFavorites";
import {
  DuelEstimate,
  CompetitiveRecord,
  MatchContext,
  useHistorySubject,
} from "./RatingHistory";
import {
  phoneRules,
  friendCodeInput,
  linkInvitation,
  looksLikeClassCode,
  parseInvitation,
} from "./invitation";
import { searchDecks } from "./deckSearch";
import {
  Swords,
  Shuffle,
  Hash,
  Trophy,
  Users,
  Shield,
  ArrowRight,
} from "lucide-react";
import { Friends } from "./Friends";
import { useState, useEffect, useRef } from "react";

import { Arena, MatchHelp } from "./ArenaPanel";

class RateLimitError extends Error {}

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
  if (res.status === 408 || res.status >= 500)
    throw new TypeError("Game server temporarily unavailable.");
  if (res.status === 429)
    throw new RateLimitError("Too many attempts. Try again in a minute.");
  const data = await res.json().catch(() => {
    throw new TypeError(
      "Join page unavailable. Check that the host is still online.",
    );
  });
  if (!res.ok) throw Error(data.error || "Unable to connect.");
  return data;
}
const battleKey = "studyDuel.lastBattle";
const levels = ["Mixed", "Easy", "Medium", "Hard"];
function guestNickname(previous: string) {
  const animals = [
    "Otter",
    "Falcon",
    "Gecko",
    "Panda",
    "Lynx",
    "Fox",
    "Orca",
    "Koala",
  ];
  const animal = animals[Math.floor(Math.random() * animals.length)];
  const number = Math.floor(Math.random() * 9000) + 1000;
  const name = animal + number;
  return name === previous
    ? animal + (number === 9999 ? 1000 : number + 1)
    : name;
}
function lastBattle() {
  try {
    const value = JSON.parse(sessionStorage.getItem(battleKey) ?? "null");
    if (
      typeof value?.deck === "string" &&
      levels.includes(value.level) &&
      typeof value.duel === "boolean"
    )
      return {
        deck: String(value.deck),
        level: String(value.level),
        duel: Boolean(value.duel),
      };
  } catch {
    /* Storage can be blocked in private browsing. */
  }
}
export function PhoneJoin() {
  const [previous] = useState(lastBattle);
  const [initial] = useState(() => linkInvitation(location.search));
  const initialResume = useRef(initial.code);
  const pinInput = useRef<HTMLInputElement>(null);
  const [pin, change] = useState(initial.code);
  const [friendCandidate, suggestFriend] = useState("");
  const [incomingCode, sendToFriends] = useState("");
  const [previewError, explainPreview] = useState("");
  const [nickname, setNickname] = useState("");
  const nicknameInput = useRef<HTMLInputElement>(null);
  const nicknameFix = useRef<HTMLButtonElement>(null);
  const nicknameIssue = /[^A-Za-z0-9_]/.test(nickname)
    ? "Remove spaces and symbols. Use A–Z, 0–9 or underscores."
    : nickname.length > 14
      ? `Remove ${nickname.length - 14} more character${nickname.length === 15 ? "" : "s"} to fit the 14-character limit.`
      : nickname.length === 1
        ? "Add at least one more character."
        : "";
  const suggestedNickname = nicknameIssue ? nameSuggestion(nickname, 14) : "";
  const [stalePin, setStalePin] = useState("");
  const accountJoin = useRef<HTMLButtonElement>(null);
  const accountResume = useRef<HTMLAnchorElement>(null);
  const previewControl = useRef<HTMLButtonElement>(null);
  const retryProfile = useRef<HTMLButtonElement>(null);
  const restoringProfile = useRef(false);
  const restorePreviewFocus = useRef(false);
  const joinControl = useRef<HTMLButtonElement>(null);
  const [revision, refreshPreview] = useState(0);
  const [preview, showPreview] = useState<{
    pin: string;
    account?: string;
    accountRoom?: string;
    guestMember?: string;
    active?: boolean;
    closesAt?: number;
    random?: boolean;
    searchPaused?: boolean;
    searchClosed?: boolean;
    searchIdle?: boolean;
    occupancy: number;
    opened?: boolean;
    deadline?: number;
    capacity: number;
    title: string;
    level: string;
    casual: boolean;
    duel: boolean;
  }>();
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [random, chooseRandom] = useState(false);
  const [duel, chooseDuel] = useState(previous?.duel ?? true);
  const [casual, chooseCasual] = useState(true);
  const [profile, remember] = useState<{
    decks?: { id: string; title: string }[];
    name?: string;
    rating?: number;
    games?: number;
    streak?: number;
    duel?: number;
    resume?: string;
    casual?: number;
    level?: string;
    active?: number;
    recent?: string;
    history?: {
      reviewPin?: string;
      level?: string;
      rivalRating?: number;
      place?: number;
      entrants?: number;
      tied?: number;
      title: string;
      duel: number;
      before: number;
      after: number;
      finished: number;
    }[];
    title?: string;
  }>({});
  const [difficulty, chooseDifficulty] = useState(previous?.level ?? levels[0]);
  const subjectSearch = useRef<HTMLInputElement>(null);
  const resumeLink = useRef<HTMLAnchorElement>(null);
  const membershipFocus = useRef<"resume" | "code" | null>(null);
  useEffect(() => {
    const target = membershipFocus.current;
    membershipFocus.current = null;
    if (!target || document.activeElement !== document.body) return;
    if (target === "resume") resumeLink.current?.focus();
    else pinInput.current?.focus();
  }, [profile.resume]);
  const [subjectQuery, searchSubjects] = useState("");
  const [subjectId, chooseSubject] = useState(previous?.deck);
  const {
    favorites,
    temporaryFavorites,
    toggleFavorite,
    retryFavorites,
    favoriteButton,
    favoriteNotice,
  } = useFavorites();
  const [favoritesOnly, filterFavorites] = useState(false);
  const [keptSubject, announceKept] = useState("");
  const favoriteDecks = (profile.decks ?? []).filter((deck) =>
    favorites.includes(deck.id),
  );
  const showingFavorites = favoritesOnly && favoriteDecks.length > 0;
  useEffect(() => {
    if (!favoriteDecks.length) filterFavorites(false);
  }, [favoriteDecks.length]);
  const clearSearchButton = useRef<HTMLButtonElement>(null);
  const favoritesFilter = useRef<HTMLButtonElement>(null);
  const matches = searchDecks(profile.decks ?? [], subjectQuery);
  const subjects = matches
    .filter((deck) => !showingFavorites || favorites.includes(deck.id))
    .sort(
      (a, b) =>
        Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)),
    );
  const selectedSubject =
    subjects.find((deck) => deck.id === subjectId) ?? subjects[0];
  // Keep the displayed subject stable if another tab reorders favorites.
  useEffect(() => {
    if (
      selectedSubject &&
      !subjectQuery.trim() &&
      selectedSubject.id !== subjectId
    )
      chooseSubject(selectedSubject.id);
  }, [selectedSubject, subjectQuery, subjectId]);
  const [pendingAccount, checkAccount] = useState("");
  const [profileFailures, countFailures] = useState(0);
  const [profileLimit, setProfileLimit] = useState("");
  const [profileState, profileStatus] = useState<
    "loading" | "ready" | "failed"
  >("loading");
  const [player, set] = useState<{ name: string; rating: number }>(),
    [error, warn] = useState(initial.error),
    [queueError, queueWarn] = useState(""),
    [busy, lock] = useState<"join" | "queue">();
  useEffect(() => {
    if (random || player || busy || pin.length !== 6) return;
    let active = true;
    let timer: number;
    let pending = false;
    function refresh() {
      clearTimeout(timer);
      if (document.hidden || pending || !active) return;
      pending = true;
      void post("phone", { action: "preview", code: pin })
        .then((data) => {
          if (!active) return;
          restorePreviewFocus.current =
            document.activeElement === previewControl.current ||
            !!pendingAccount;
          if (pendingAccount) {
            checkAccount("");
            warn(
              data.account !== pendingAccount
                ? "Account changed. Check your account home before joining."
                : data.accountRoom
                  ? ""
                  : "You haven't joined this lobby. Choose how to join.",
            );
          }
          explainPreview("");
          setStalePin("");
          const closesAt =
            typeof data.remaining === "number"
              ? performance.now() + data.remaining
              : undefined;
          showPreview((previous) => ({
            closesAt,
            ...data,
            pin,
            opened:
              previous?.pin === pin &&
              (previous.opened || previous.occupancy >= previous.capacity) &&
              data.occupancy < data.capacity,
          }));
          if (!document.hidden) timer = window.setTimeout(refresh, 10000);
        })
        .catch((error) => {
          if (!active) return;
          restorePreviewFocus.current =
            document.activeElement === previewControl.current;
          if (error instanceof TypeError) {
            explainPreview("");
            setStalePin(pin);
            if (!document.hidden) timer = window.setTimeout(refresh, 10000);
            return;
          }
          setStalePin("");
          showPreview(undefined);
          explainPreview(error.message || "Lobby unavailable.");
        })
        .finally(() => {
          pending = false;
        });
    }
    timer = window.setTimeout(refresh, 250);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [pin, player, busy, revision, random, pendingAccount]);

  const digitsLeft = 6 - pin.length;
  function clearCode() {
    updateCode("");
    history.replaceState(null, "", "/join");
    pinInput.current?.focus();
  }
  function updateCode(raw: string, pasted = false) {
    initialResume.current = "";
    if (location.search) history.replaceState(null, "", "/join");
    const { code, conflict, friend } = parseInvitation(raw);
    suggestFriend(friend ? friendCodeInput(raw) : "");
    if (code !== pin) {
      checkAccount("");
      explainPreview("");
      showPreview(undefined);
      setStalePin("");
    }
    if (conflict) {
      change("");
      warn(
        "This invitation contains different game codes. Enter one code at a time.",
      );
    } else if (/^\d{6}$/.test(code) || (!pasted && /^\d{0,5}$/.test(code))) {
      change(code);
      warn("");
    } else {
      change("");
      warn(
        friend
          ? "That looks like a friend code. Use Friends to add a player, or enter a six-digit game code here."
          : looksLikeClassCode(raw)
            ? "That looks like a class code. Sign in and open Private classes in Friends. Games use six digits."
            : "Enter a six-digit game code or paste an invitation that includes one.",
      );
    }
  }
  const allFormats = useRef<HTMLButtonElement>(null);
  const [format, filterHistory] = useState("All");
  const recent = profile.history ?? [];
  const mixed = recent.some((g) => g.duel) && recent.some((g) => !g.duel);
  const byFormat = (label: string) => (game: (typeof recent)[number]) =>
    label === "All" || !mixed || Boolean(game.duel) === (label === "Duels");
  const matchingFormat = recent.filter(byFormat(format));
  const { subject, picker, clearFilters } = useHistorySubject(
    recent,
    undefined,
    matchingFormat,
  );
  const matchingSubject = recent.filter(
    (game) => !subject || game.title === subject,
  );
  const visibleGames = matchingSubject.filter(byFormat(format));
  const formatChange = visibleGames.reduce(
    (sum, g) => sum + g.after - g.before,
    0,
  );
  const recentChange =
    profile.history?.reduce((sum, game) => sum + game.after - game.before, 0) ??
    0;
  const resumeByCode =
    !!pin &&
    (pin === profile.resume ||
      (preview?.pin === pin &&
        !!profile.name &&
        preview.guestMember === profile.name));
  const accountRoom =
    preview?.pin === pin && !resumeByCode ? preview.accountRoom : undefined;
  const needsNickname =
    profileState === "ready" && !profile.name && !accountRoom;
  const full =
    preview?.pin === pin &&
    !accountRoom &&
    preview.occupancy >= preview.capacity &&
    !resumeByCode;
  useEffect(() => {
    if (!restoringProfile.current || profileState === "loading") return;
    restoringProfile.current = false;
    if (document.activeElement !== document.body || random || player) return;
    if (profileState === "failed") retryProfile.current?.focus();
    else pinInput.current?.focus();
  }, [profileState, random, player]);
  useEffect(() => {
    if (!restorePreviewFocus.current) return;
    restorePreviewFocus.current = false;
    if (document.activeElement !== document.body || random || player || busy)
      return;
    const form = pinInput.current?.form;
    const nicknameField = form?.querySelector<HTMLInputElement>(
      'input[name="nickname"]',
    );
    const next =
      accountResume.current ??
      accountJoin.current ??
      previewControl.current ??
      (nicknameField && !nicknameField.validity.valid
        ? nicknameField
        : joinControl.current);
    if (next && !next.matches(":disabled")) next.focus();
    else pinInput.current?.focus();
  }, [preview, stalePin, previewError, random, player, busy]);
  function subjectLabel(deck: { id: string; title: string }) {
    return deck.title.toLowerCase().includes(deck.id.toLowerCase())
      ? deck.title
      : deck.id + " · " + deck.title;
  }
  function clearSubjectSearch() {
    if (selectedSubject) chooseSubject(selectedSubject.id);
    searchSubjects("");
    queueWarn("");
    subjectSearch.current?.focus();
  }
  async function checkMembership() {
    // A dropped reply can leave the player in a real lobby.
    // Look up membership before letting them queue a second time.
    const latest = await post("phone", {
      action: "profile",
    }).catch(() => undefined);
    if (latest && latest.name !== profile.name) {
      setUnconfirmed(true);
      queueWarn("Player session changed. Reload this page before continuing.");
      lock(undefined);
      return;
    }
    setUnconfirmed(!latest);
    if (!latest) {
      queueWarn(
        "Connection lost. Check for an existing lobby before searching again.",
      );
    } else if (latest.resume) {
      remember(latest);
      chooseRandom(false);
      chooseCasual(true);
      queueWarn("");
    } else if (unconfirmed)
      queueWarn("No active lobby found. You can search again.");
    lock(undefined);
  }
  useEffect(() => {
    if (!unconfirmed || busy || !random || player) return;
    let pending = false;
    const reconnect = () => {
      if (document.hidden || !navigator.onLine || pending) return;
      pending = true;
      lock("queue");
      void checkMembership();
    };
    window.addEventListener("online", reconnect);
    document.addEventListener("visibilitychange", reconnect);
    return () => {
      window.removeEventListener("online", reconnect);
      document.removeEventListener("visibilitychange", reconnect);
    };
  }, [unconfirmed, busy, random, player, profile.name]);
  const uncertainJoin = useRef("");
  const entering = useRef(false);
  const searching = useRef(false);
  async function enter(action: "enter" | "resume", nickname?: string) {
    if (entering.current) return;
    entering.current = true;
    lock("join");
    warn("");
    try {
      const data = await post("phone", {
        action,
        code: pin,
        nickname,
        expectedName: profile.name ?? null,
      }).catch(async (error) => {
        if (!(error instanceof TypeError)) throw error;
        // Retry only the read. A lost join response may already have created a guest.
        try {
          return await post("phone", {
            action: "resume",
            code: pin,
            expectedName: profile.name,
          });
        } catch (retryError) {
          if (action === "resume") throw retryError;
          throw error;
        }
      });
      const destination = "/join?pin=" + pin;
      if (location.pathname + location.search !== destination)
        history.replaceState(null, "", destination);
      set(data);
    } catch (e) {
      // Both the join response and its resume check can be lost. A full
      // lobby must still be resumable by the player who filled its last seat.
      if (action === "enter" && e instanceof TypeError) {
        uncertainJoin.current = pin;
        countFailures(0);
        profileStatus("loading");
      }
      if (action === "enter" || resumeByCode || e instanceof TypeError)
        warn((e as Error).message);
      if (
        action === "resume" &&
        resumeByCode &&
        !(e instanceof TypeError) &&
        !(e instanceof RateLimitError)
      ) {
        // Membership may have changed since the profile was loaded.
        profileStatus("loading");
      }
    } finally {
      entering.current = false;
      lock(undefined);
    }
  }
  useEffect(() => {
    if (player || busy || unconfirmed || profileState !== "ready") return;
    // A different tab may have joined or finished a game while this one slept.
    let active = true;
    let pending = false;
    async function refreshMembership() {
      if (document.hidden || pending || !navigator.onLine) return;
      pending = true;
      try {
        const latest = await post("phone", { action: "profile" });
        // A first visit in another tab can establish the shared guest cookie.
        // Keep a known identity intact if a background response is incomplete.
        if (
          !active ||
          !latest.name ||
          (profile.name && latest.name !== profile.name)
        )
          return;
        remember(latest);
        if (latest.resume) {
          // Only restore focus when the control being used is about to disappear.
          if (
            !profile.resume &&
            document.activeElement?.closest(
              '.randomSetup, [aria-label="How to play"]',
            )
          )
            membershipFocus.current = "resume";
          chooseRandom(false);
          chooseCasual(true);
          queueWarn("");
        } else if (
          profile.resume &&
          document.activeElement === resumeLink.current
        ) {
          membershipFocus.current = "code";
        }
      } catch {
        // A failed background read must not discard an existing resume link.
      } finally {
        pending = false;
      }
    }
    document.addEventListener("visibilitychange", refreshMembership);
    window.addEventListener("online", refreshMembership);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", refreshMembership);
      window.removeEventListener("online", refreshMembership);
    };
  }, [player, busy, unconfirmed, profile.name, profile.resume, profileState]);
  useEffect(() => {
    if (player || profileState === "ready") return;
    if (profileState === "failed") {
      if (!profileFailures || profileFailures > 3) return;
      const retry = () => profileStatus("loading");
      const visibleRetry = () => {
        if (!document.hidden && navigator.onLine) retry();
      };
      // Only repeat transient profile reads. A rate limit needs a manual retry.
      const timer = window.setTimeout(
        visibleRetry,
        2000 * 2 ** (profileFailures - 1),
      );
      document.addEventListener("visibilitychange", visibleRetry);
      window.addEventListener("online", retry);
      return () => {
        window.clearTimeout(timer);
        document.removeEventListener("visibilitychange", visibleRetry);
        window.removeEventListener("online", retry);
      };
    }
    let active = true;
    void post("phone", { action: "profile" })
      .then((data) => {
        if (!active) return;
        remember(data);
        if (uncertainJoin.current && data.resume === uncertainJoin.current)
          warn("");
        uncertainJoin.current = "";
        profileStatus("ready");
      })
      .catch((error) => {
        if (!active) return;
        setProfileLimit(error instanceof RateLimitError ? error.message : "");
        countFailures((n) => (error instanceof TypeError ? n + 1 : 0));
        profileStatus("failed");
      });
    return () => {
      active = false;
    };
  }, [profileState, player, profileFailures]);
  useEffect(() => {
    // First-time QR visitors have no membership to resume. Avoid a failed
    // request for each guest sharing the same classroom connection.
    if (!initialResume.current || profileState !== "ready") return;
    const original = initialResume.current;
    initialResume.current = "";
    if (profile.name && pin === original && !busy && !player)
      void enter("resume");
  }, [profileState, profile.name, pin, busy, player]);
  return (
    <main className={"phonePage" + (!player ? " phoneLanding" : "")}>
      <h1 className="phoneTitle">
        <Swords />
        Study Duel
      </h1>
      {!player && profile.name && (
        <div className="phoneHub">
          <div className="phoneIdentity">
            <p>
              Playing as <strong>{profile.name}</strong>
            </p>
            <span>
              <Trophy size={16} aria-hidden="true" />
              {profile.rating} Elo
            </span>
          </div>
          {profile.resume ? (
            <a
              ref={resumeLink}
              className="resumeKnockout"
              href={"/join?pin=" + profile.resume}
            >
              <span>
                <strong>
                  Resume {profile.duel ? "duel" : "Knockout"} · {profile.title}
                </strong>
                {profile.level && (
                  <small>
                    {profile.level} ·{" "}
                    {profile.casual
                      ? "Casual · No Elo change"
                      : "Competitive · Elo at stake"}{" "}
                    · {profile.active ? "In progress" : "Waiting in lobby"}
                  </small>
                )}
              </span>
              <ArrowRight size={18} />
            </a>
          ) : (
            <div className="playSwitcher" role="group" aria-label="How to play">
              <button
                disabled={!!busy}
                aria-pressed={!random}
                onClick={() => {
                  chooseRandom(false);
                  chooseCasual(true);
                  queueWarn("");
                }}
              >
                <Hash size={17} />
                Enter code
              </button>
              <button
                disabled={!!busy}
                aria-pressed={random}
                onClick={() => chooseRandom(true)}
              >
                <Shuffle size={17} />
                Random battle
              </button>
            </div>
          )}
          {profile.history && profile.history.length > 0 && (
            <details className="phoneRatings">
              <summary>
                Recent competitive games{" "}
                <b data-gain={Math.sign(recentChange)}>
                  {recentChange > 0 ? "+" : ""}
                  {recentChange} Elo
                </b>
              </summary>
              {profile.games != null && profile.rating != null && (
                <Division games={profile.games} rating={profile.rating} />
              )}
              {profile.games != null && profile.streak != null && (
                <dl
                  aria-label="Competitive career"
                  className="grid grid-cols-2 gap-2 my-3 text-center"
                >
                  <div className="rounded-lg bg-slate-100 p-2">
                    <dt className="text-xs font-semibold">Total games</dt>
                    <dd className="text-lg font-bold">{profile.games}</dd>
                  </div>
                  <div className="rounded-lg bg-slate-100 p-2">
                    <dt className="text-xs font-semibold">Win streak</dt>
                    <dd className="text-lg font-bold">{profile.streak}</dd>
                  </div>
                </dl>
              )}
              {mixed && (
                <div
                  className="ratingFilters"
                  role="group"
                  aria-label="Filter recent games"
                >
                  {["All", "Duels", "Knockout"].map((label) => (
                    <button
                      type="button"
                      key={label}
                      ref={label === "All" ? allFormats : undefined}
                      aria-pressed={format === label}
                      onClick={() => filterHistory(label)}
                    >
                      {label} ({matchingSubject.filter(byFormat(label)).length})
                    </button>
                  ))}
                </div>
              )}
              {picker}
              {clearFilters(
                () => filterHistory("All"),
                mixed && format !== "All" ? allFormats : undefined,
              )}
              <small role="status">
                {!visibleGames.length && "No games match both filters. "}
                {visibleGames.length} of {recent.length} recent{" "}
                {recent.length === 1 ? "game" : "games"} · newest first
                {(subject || (mixed && format !== "All")) && (
                  <span className="block">
                    {mixed && format !== "All" ? format : "Selected games"} ·{" "}
                    <b data-gain={Math.sign(formatChange)}>
                      {formatChange > 0 ? "+" : ""}
                      {formatChange} Elo
                    </b>
                  </span>
                )}
                <CompetitiveRecord games={visibleGames} />
              </small>
              <ol>
                {visibleGames.map((game, index) => {
                  const finished = new Date(game.finished);
                  const delta = game.after - game.before;
                  return (
                    <li key={index}>
                      <div>
                        <strong>{game.title}</strong>
                        <small>
                          <time dateTime={finished.toISOString()}>
                            {finished.toLocaleString(undefined, {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </time>
                        </small>
                        <small>
                          {game.duel ? "Duel" : "Knockout"}
                          {game.place
                            ? (game.tied ? " tied for #" : " #") +
                              game.place +
                              " of " +
                              game.entrants
                            : ""}{" "}
                          · {game.before} → {game.after} Elo
                        </small>
                        <MatchContext game={game} />
                        {game.reviewPin && (
                          <a
                            className="inline-block py-2 font-bold underline"
                            href={"/join?pin=" + game.reviewPin}
                            aria-label={
                              "Review " +
                              game.title +
                              (game.duel ? " duel" : " Knockout") +
                              " from " +
                              finished.toLocaleString()
                            }
                          >
                            Review answers
                          </a>
                        )}
                      </div>
                      <b data-gain={Math.sign(delta)}>
                        {delta > 0 ? "+" : ""}
                        {delta}
                      </b>
                    </li>
                  );
                })}
              </ol>
            </details>
          )}
          <Friends
            key={profile.name}
            expectedName={profile.name}
            phone
            inLobby={!!profile.resume}
            incomingCode={incomingCode}
            onCodeLoaded={() => sendToFriends("")}
            onGameCode={
              busy || unconfirmed
                ? undefined
                : (code) => {
                    chooseRandom(false);
                    chooseCasual(true);
                    queueWarn("");
                    updateCode(code);
                    requestAnimationFrame(() => pinInput.current?.focus());
                  }
            }
          />
        </div>
      )}
      {player ? (
        <>
          <p className="phoneTitle">{player.name}</p>
          <Arena
            phone
            name={player.name}
            code={pin}
            currentGame={async () => {
              const latest = await post("phone", { action: "profile" });
              return latest.name === player.name ? latest.resume : undefined;
            }}
            api={async (_, body) => {
              // A former lobby member may see a fresh invitation. Phone membership
              // uses the PIN-based enter action, which returns a profile, not a room.
              if ("action" in body && body.action === "join") {
                const joined = await post("phone", {
                  action: "enter",
                  expectedName: player.name,
                  code: pin,
                });
                set(joined);
                return post("phone", {
                  action: "view",
                  code: pin,
                  expectedName: player.name,
                });
              }
              return post("phone", { ...body, expectedName: player.name });
            }}
          />
        </>
      ) : (
        <form
          hidden={random}
          onSubmit={(e) => {
            e.preventDefault();
            if (
              accountRoom ||
              pendingAccount ||
              busy ||
              full ||
              profileState !== "ready"
            )
              return;
            if (resumeByCode) return void enter("resume");
            void enter("enter", needsNickname ? nickname : undefined);
          }}
        >
          <h2>Join a live game</h2>
          <p className="bookmarkTip">
            {!pin ? (
              "Enter six digits or paste an invitation."
            ) : (
              <button
                type="button"
                disabled={!!busy}
                className="underline"
                onClick={(e) => {
                  e.preventDefault();
                  clearCode();
                }}
              >
                Clear code
              </button>
            )}
          </p>
          <label>
            Game code
            <input
              autoComplete="off"
              ref={pinInput}
              className="joinPin"
              enterKeyHint="next"
              onKeyDown={(e) => {
                if (e.key === "Escape" && pin && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  clearCode();
                  return;
                }
                if (
                  e.key !== "Enter" ||
                  e.nativeEvent.isComposing ||
                  digitsLeft
                )
                  return;
                // The code field must never implicitly choose the guest identity.
                e.preventDefault();
                const nicknameField =
                  e.currentTarget.form?.querySelector<HTMLInputElement>(
                    'input[name="nickname"]',
                  );
                const next =
                  accountResume.current ??
                  accountJoin.current ??
                  retryProfile.current ??
                  previewControl.current ??
                  (nicknameField && !nicknameField.validity.valid
                    ? nicknameField
                    : joinControl.current);
                next?.focus();
              }}
              aria-describedby={
                !pin && error
                  ? "invalidInvitation"
                  : pin && stalePin === pin
                    ? "staleLobby"
                    : previewError && !error && !resumeByCode
                      ? "codeNotice"
                      : pin && digitsLeft
                        ? "codeProgress"
                        : undefined
              }
              aria-invalid={!pin && error ? true : undefined}
              inputMode="numeric"
              disabled={!!busy}
              required
              pattern="[0-9]{6}"
              value={pin}
              placeholder="6 digits"
              onPaste={(e) => {
                e.preventDefault();
                const raw = e.clipboardData.getData("text");
                const part = raw.trim();
                const { selectionStart, selectionEnd } = e.currentTarget;
                // A short digit fragment edits the selection. Full invitations
                // always replace the field and keep conflict checks intact.
                if (
                  /^\p{Decimal_Number}{1,5}$/u.test(part) &&
                  selectionStart !== null &&
                  selectionEnd !== null &&
                  pin.length -
                    (selectionEnd - selectionStart) +
                    [...part].length <=
                    6
                ) {
                  const caret = selectionStart + [...part].length;
                  flushSync(() =>
                    updateCode(
                      pin.slice(0, selectionStart) +
                        part +
                        pin.slice(selectionEnd),
                    ),
                  );
                  e.currentTarget.setSelectionRange(caret, caret);
                  return;
                }
                updateCode(raw, true);
              }}
              onChange={(e) => updateCode(e.target.value)}
            />
          </label>
          {!pin && error && (
            <p role="alert" id="invalidInvitation">
              {error}
            </p>
          )}
          <small id="codeProgress" role="status" className="block">
            {pin && digitsLeft > 0
              ? digitsLeft === 1
                ? "1 digit left"
                : digitsLeft + " digits left"
              : ""}
          </small>
          {previewError && !error && !resumeByCode && (
            <div id="codeNotice" role="status" className="lobbyPreview">
              {previewError}
              <button
                ref={previewControl}
                type="button"
                className="underline"
                disabled={!!busy}
                onClick={() => {
                  refreshPreview((n) => n + 1);
                }}
              >
                Check code again
              </button>
            </div>
          )}
          {pin && stalePin === pin && (
            <div id="staleLobby" role="status" className="lobbyPreview">
              {preview?.pin === pin
                ? "Showing the last known lobby."
                : "Couldn’t check the lobby."}{" "}
              Retrying in 10 seconds.
              <button
                ref={previewControl}
                className="underline"
                type="button"
                disabled={!!busy}
                onClick={() => refreshPreview((n) => n + 1)}
              >
                Retry lobby check
              </button>
            </div>
          )}
          {preview?.pin === pin &&
            preview.active &&
            (accountRoom || resumeByCode) && (
              <div id="joinDetails" className="lobbyPreview" role="status">
                <strong>{preview.title}</strong>
                <span>
                  Game in progress &middot;{" "}
                  {preview.casual ? "Casual" : "Competitive"} &middot; The clock
                  is running.
                </span>
              </div>
            )}
          {preview && preview.pin === pin && !preview.active && (
            <div id="joinDetails" role="status" className="lobbyPreview">
              <strong>{preview.title}</strong>
              <span>
                {preview.occupancy} of {preview.capacity} players
                {full
                  ? " · Lobby full"
                  : !resumeByCode &&
                      stalePin !== pin &&
                      preview.occupancy < preview.capacity
                    ? " · " +
                      (preview.capacity - preview.occupancy) +
                      (preview.capacity - preview.occupancy === 1
                        ? " spot left"
                        : " spots left")
                    : ""}
              </span>
              {preview.opened && !resumeByCode && stalePin !== pin && (
                <strong>A spot opened. You can join now.</strong>
              )}
              {preview.deadline && (
                <small>
                  Lobby closes at{" "}
                  {new Date(preview.deadline).toLocaleTimeString(undefined, {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </small>
              )}
              {preview.closesAt !== undefined && (
                <InviteTimer end={preview.closesAt} />
              )}
              {full && stalePin !== pin && (
                <>
                  {" "}
                  <small>Checking for openings every 10 seconds.</small>
                  <button
                    ref={previewControl}
                    className="underline"
                    type="button"
                    disabled={!!busy}
                    onClick={() => {
                      refreshPreview((n) => n + 1);
                    }}
                  >
                    Check for a spot
                  </button>
                </>
              )}
              <span>
                {preview.duel ? "Duel" : "Knockout"} · {preview.level}
              </span>
              <span>
                {preview.casual
                  ? "Casual · No Elo change"
                  : "Competitive · Elo at stake"}
              </span>
              {preview.random && <small>{searchPreview(preview)}</small>}
              <small>{phoneRules(preview.duel)}</small>
            </div>
          )}
          {accountRoom && (
            <a
              className="primary block"
              ref={accountResume}
              aria-describedby="joinDetails"
              href={"/?room=" + encodeURIComponent(accountRoom)}
            >
              Resume as {preview?.account}
            </a>
          )}
          {preview?.pin === pin &&
            preview.account &&
            !accountRoom &&
            !pendingAccount &&
            !full &&
            !resumeByCode &&
            stalePin !== pin &&
            profileState === "ready" && (
              <div className="my-3">
                <button
                  type="button"
                  className="primary"
                  disabled={!!busy}
                  ref={accountJoin}
                  aria-describedby="joinDetails accountJoinHelp"
                  onClick={async () => {
                    lock("join");
                    warn("");
                    try {
                      const result = await post("phone", {
                        action: "joinAccount",
                        code: pin,
                        account: preview.account,
                        expectedName: profile.name ?? null,
                      });
                      location.href =
                        "/?room=" + encodeURIComponent(result.room);
                    } catch (err) {
                      if (err instanceof TypeError) {
                        const status = await post("phone", {
                          action: "resumeAccount",
                          code: pin,
                          account: preview.account,
                        }).catch(() => undefined);
                        if (!status) checkAccount(preview.account ?? "");
                        else if (!status.room) {
                          warn(
                            "You haven't joined this lobby. Choose how to join.",
                          );
                          lock(undefined);
                          return;
                        }
                        if (status?.room) {
                          location.href =
                            "/?room=" + encodeURIComponent(status.room);
                          return;
                        }
                      }
                      warn(
                        err instanceof TypeError ? "" : (err as Error).message,
                      );
                      lock(undefined);
                    }
                  }}
                >
                  Join as {preview.account}
                </button>
                <small id="accountJoinHelp" className="block">
                  {preview.casual
                    ? "This casual game leaves your signed-in account's Elo unchanged."
                    : "This result counts toward your signed-in account's Elo."}{" "}
                  <a className="underline" href="/">
                    Account home
                  </a>
                </small>
                <strong className="block mt-4">Or play as a guest</strong>
              </div>
            )}
          {profileState === "failed" && (
            <div className="lobbyPreview" role="alert">
              {profileLimit || "Couldn’t load your player profile."} Your code
              is still here.{" "}
              {profileFailures > 0 &&
                profileFailures <= 3 &&
                "Retrying automatically…"}
              <button
                ref={retryProfile}
                type="button"
                className="underline"
                onClick={() => {
                  restoringProfile.current = true;
                  countFailures(0);
                  profileStatus("loading");
                }}
              >
                Retry profile
              </button>
            </div>
          )}
          {needsNickname && (
            <label>
              Nickname
              <input
                name="nickname"
                ref={nicknameInput}
                autoCorrect="off"
                enterKeyHint={suggestedNickname.length >= 2 ? "next" : "go"}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.nativeEvent.isComposing &&
                    suggestedNickname.length >= 2
                  ) {
                    e.preventDefault();
                    nicknameFix.current?.focus();
                  }
                }}
                required
                pattern="[A-Za-z0-9_]{2,14}"
                aria-describedby="nicknameHelp"
                aria-invalid={!!nicknameIssue}
                value={nickname}
                onChange={(e) => {
                  setNickname(e.target.value);
                  warn("");
                }}
                disabled={!!busy}
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="off"
                placeholder="First visit only"
              />
            </label>
          )}
          {needsNickname && (
            <small id="nicknameHelp" role="status" className="block mb-3">
              {nicknameIssue || "Use 2–14 letters, numbers or underscores."}
            </small>
          )}
          {needsNickname && (
            <button
              ref={nicknameFix}
              type="button"
              className="localLink min-h-11"
              disabled={!!busy}
              onClick={() => {
                flushSync(() => {
                  setNickname(
                    suggestedNickname.length >= 2
                      ? suggestedNickname
                      : guestNickname(nickname),
                  );
                  warn("");
                });
                nicknameInput.current?.focus();
                nicknameInput.current?.select();
              }}
            >
              {suggestedNickname.length >= 2
                ? "Use " + suggestedNickname
                : "Random nickname"}
            </button>
          )}
          {pendingAccount && (
            <p role="status">
              {previewError
                ? "Could not confirm whether " + pendingAccount + " joined."
                : "Checking whether " + pendingAccount + " joined."}{" "}
              <a className="underline" href="/">
                Check account home
              </a>
            </p>
          )}
          {!accountRoom && !pendingAccount && (
            <button
              ref={joinControl}
              aria-describedby={
                [
                  pin && stalePin === pin ? "staleLobby" : "",
                  preview?.pin === pin ? "joinDetails" : "",
                  preview?.pin === pin && preview.account && !resumeByCode
                    ? "guestJoinHelp"
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
              disabled={!!busy || profileState !== "ready" || full}
              className="primary"
            >
              {full
                ? "Lobby full"
                : profileState === "loading"
                  ? "Loading profile…"
                  : busy === "join"
                    ? "Connecting…"
                    : resumeByCode
                      ? "Resume game"
                      : preview?.pin === pin && preview.account
                        ? "Join as guest"
                        : "Join game"}
            </button>
          )}
          {pin && error && <p role="alert">{error}</p>}
          {error && friendCandidate && profile.name && (
            <button
              type="button"
              className="localLink min-h-11"
              onClick={() => {
                sendToFriends(friendCandidate);
                suggestFriend("");
                warn("");
              }}
            >
              Use code in Friends
            </button>
          )}
          <p hidden={!!accountRoom} id="guestJoinHelp">
            {preview?.pin === pin && preview.account && !resumeByCode && (
              <strong className="block">
                {preview.casual
                  ? "Neither rating changes in casual play."
                  : "Only your guest Elo is at stake. Your account rating stays the same."}
              </strong>
            )}
            {preview?.pin !== pin && "Seven questions maximum. "}
            {location.protocol === "https:"
              ? "Your guest rating is linked to this browser and join address."
              : "This browser remembers your guest rating for up to 90 days."}{" "}
            No password needed.
          </p>
        </form>
      )}
      {!player && profile.name && (
        <>
          {profile.recent && (
            <a className="phoneHistory" href={"/join?pin=" + profile.recent}>
              Review last game <ArrowRight size={16} />
            </a>
          )}
          {!profile.resume && (
            <form
              hidden={!random}
              className="randomSetup"
              onChange={() => queueWarn("")}
              onSubmit={async (e) => {
                e.preventDefault();
                if (
                  !random ||
                  busy ||
                  searching.current ||
                  (!selectedSubject && !unconfirmed)
                )
                  return;
                const d = new FormData(e.currentTarget);
                searching.current = true;
                lock("queue");
                queueWarn("");
                if (!unconfirmed)
                  try {
                    const result = await post("phone", {
                      action: "random",
                      expectedName: profile.name,
                      deck: d.get("deck"),
                      level: d.get("level"),
                      duel,
                      casual,
                    });
                    // Always require an explicit competitive selection on the next visit.
                    try {
                      sessionStorage.setItem(
                        battleKey,
                        JSON.stringify({
                          deck: d.get("deck"),
                          level: d.get("level"),
                          duel,
                        }),
                      );
                    } catch {}
                    location.href = "/join?pin=" + result.code;
                    return;
                  } catch (err) {
                    queueWarn((err as Error).message);
                  }
                // Keep the guard through navigation or until membership is reconciled.
                try {
                  await checkMembership();
                } finally {
                  searching.current = false;
                }
              }}
            >
              <h2>Random battle</h2>
              <div hidden={unconfirmed}>
                <input
                  type="search"
                  ref={subjectSearch}
                  enterKeyHint="next"
                  placeholder="Search subjects"
                  aria-label="Search subjects"
                  autoComplete="off"
                  disabled={!!busy}
                  value={subjectQuery}
                  onChange={(e) => {
                    announceKept("");
                    if (!e.target.value) clearSubjectSearch();
                    else {
                      const value = e.target.value;
                      searchSubjects(value);
                      // A previous Macroeconomics selection also matches "Economics".
                      // Prefer the exact course on input, then honor manual selections.
                      const term = value.normalize("NFKC").trim().toLowerCase();
                      const exact = profile.decks?.find(
                        (deck) =>
                          (!showingFavorites || favorites.includes(deck.id)) &&
                          [deck.id, deck.title].some(
                            (field) =>
                              field.normalize("NFKC").trim().toLowerCase() ===
                              term,
                          ),
                      );
                      if (exact) chooseSubject(exact.id);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return;
                    if (e.key === "Escape" && subjectQuery) {
                      e.preventDefault();
                      clearSubjectSearch();
                    }
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (e.repeat) return;
                      if (selectedSubject) {
                        chooseSubject(selectedSubject.id);
                        e.currentTarget.form
                          ?.querySelector<HTMLSelectElement>(
                            'select[name="deck"]',
                          )
                          ?.focus();
                      } else if (matches.length)
                        favoritesFilter.current?.focus();
                      else clearSearchButton.current?.focus();
                    }
                  }}
                />
                {subjectQuery && (
                  <button
                    type="button"
                    className="localLink min-h-11"
                    disabled={!!busy}
                    onClick={clearSubjectSearch}
                    ref={clearSearchButton}
                  >
                    Clear subject search
                  </button>
                )}
                {favoriteDecks.length > 0 && (
                  <button
                    type="button"
                    className="localLink min-h-11 block"
                    aria-pressed={showingFavorites}
                    ref={favoritesFilter}
                    disabled={!!busy}
                    onClick={() => {
                      queueWarn("");
                      announceKept("");
                      filterFavorites(!showingFavorites);
                    }}
                  >
                    {showingFavorites
                      ? "Show all subjects"
                      : "Favorites only (" + favoriteDecks.length + ")"}
                  </button>
                )}
                <small role="status">
                  {keptSubject &&
                    keptSubject === selectedSubject?.id &&
                    !showingFavorites && (
                      <span className="block">
                        Favorites filter cleared. {keptSubject} stays selected.
                      </span>
                    )}
                  {subjectQuery.trim() &&
                    (subjects.length
                      ? subjects.length +
                        (subjects.length === 1
                          ? " subject found"
                          : " subjects found")
                      : showingFavorites
                        ? matches.length
                          ? "No matching favorites. Show all subjects to see " +
                            matches.length +
                            (matches.length === 1 ? " match." : " matches.")
                          : "No matching favorites or other subjects. Try a shorter search."
                        : "No matching subjects. Try a shorter search.")}
                </small>
                <label>
                  Subject
                  <select
                    disabled={!!busy || !selectedSubject}
                    name="deck"
                    value={selectedSubject?.id ?? ""}
                    onChange={(e) => {
                      announceKept("");
                      chooseSubject(e.target.value);
                    }}
                  >
                    {!selectedSubject && <option value="">No matches</option>}
                    {subjects.map((d) => (
                      <option key={d.id} value={d.id}>
                        {favorites.includes(d.id) && "★ "}
                        {subjectLabel(d)}
                      </option>
                    ))}
                  </select>
                </label>
                {selectedSubject && (
                  <button
                    type="button"
                    className="localLink min-h-11"
                    disabled={!!busy || unconfirmed}
                    ref={favoriteButton}
                    aria-pressed={favorites.includes(selectedSubject.id)}
                    onClick={() => {
                      // Removing a favorite must not silently switch the next battle.
                      announceKept(showingFavorites ? selectedSubject.id : "");
                      if (showingFavorites) filterFavorites(false);
                      chooseSubject(selectedSubject.id);
                      toggleFavorite(selectedSubject.id);
                    }}
                  >
                    <span aria-hidden="true">
                      {favorites.includes(selectedSubject.id) ? "★" : "☆"}
                    </span>{" "}
                    Favorite on this browser
                  </button>
                )}
                {(temporaryFavorites || favoriteNotice) && (
                  <small role="status">
                    {favoriteNotice ||
                      "Favorites are temporary because browser storage is unavailable."}
                    {temporaryFavorites && (
                      <button
                        type="button"
                        className="block min-h-11 underline"
                        onClick={retryFavorites}
                      >
                        Retry saving favorites
                      </button>
                    )}
                  </small>
                )}
                <label>
                  Difficulty
                  <select
                    disabled={!!busy}
                    name="level"
                    value={difficulty}
                    onChange={(e) => chooseDifficulty(e.target.value)}
                  >
                    {levels.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <fieldset disabled={!!busy}>
                  <legend>Format</legend>
                  <div className="playSwitcher">
                    <button
                      type="button"
                      aria-pressed={duel}
                      onClick={() => {
                        queueWarn("");
                        chooseDuel(true);
                      }}
                    >
                      <Swords size={17} />
                      Duel
                    </button>
                    <button
                      type="button"
                      aria-pressed={!duel}
                      onClick={() => {
                        queueWarn("");
                        chooseDuel(false);
                      }}
                    >
                      <Users size={17} />
                      Knockout
                    </button>
                  </div>
                </fieldset>
                <fieldset disabled={!!busy}>
                  <legend>Stakes</legend>
                  <div className="playSwitcher">
                    <button
                      type="button"
                      aria-pressed={casual}
                      onClick={() => {
                        queueWarn("");
                        chooseCasual(true);
                      }}
                    >
                      <Shield size={17} />
                      Casual
                    </button>
                    <button
                      type="button"
                      aria-pressed={!casual}
                      onClick={() => {
                        queueWarn("");
                        chooseCasual(false);
                      }}
                    >
                      <Trophy size={17} />
                      Competitive
                    </button>
                  </div>
                </fieldset>
              </div>
              {unconfirmed ? (
                <div className="battleBrief" id="queueRules">
                  Checking your current lobby won’t start another search or
                  change your Elo.
                </div>
              ) : (
                <div className="battleBrief" role="status" id="queueRules">
                  {selectedSubject && !unconfirmed && (
                    <span className="block font-semibold">
                      {subjectLabel(selectedSubject)} · {difficulty}
                    </span>
                  )}
                  <strong>
                    {casual
                      ? "Casual · No Elo change"
                      : "Competitive · Elo at stake"}
                  </strong>
                  {phoneRules(duel)}
                </div>
              )}
              <button
                disabled={!!busy || (!selectedSubject && !unconfirmed)}
                className="primary"
                aria-describedby="queueRules"
              >
                {busy === "queue"
                  ? unconfirmed
                    ? "Checking lobby…"
                    : "Finding players…"
                  : unconfirmed
                    ? "Check existing lobby"
                    : "Find " +
                      (casual ? "casual" : "competitive") +
                      (duel ? " duel" : " Knockout")}
              </button>
              {!unconfirmed &&
                !casual &&
                duel &&
                profile.rating !== undefined &&
                profile.games !== undefined && (
                  <DuelEstimate
                    user={{ rating: profile.rating, games: profile.games }}
                  />
                )}
              {!unconfirmed && <MatchHelp casual={casual} />}
              {queueError && <p role="alert">{queueError}</p>}
            </form>
          )}
        </>
      )}
    </main>
  );
}
