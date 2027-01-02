import { Classes, type ClassActions } from "./Classes";
import { InviteTimer } from "./InviteTimer";
import {
  friendCodeInput,
  parseInvitation,
  looksLikeClassCode,
  classCodeInput,
} from "./invitation";
import { useEffect, useState, useRef } from "react";
import { Users, Copy, Share2 } from "lucide-react";
type Social = {
  receivedAt: number;
  code: string;
  sent: string[];
  people: { name: string; accepted: number; incoming: number }[];
  invites: {
    sender: string;
    matchmaking?: "active" | "paused" | "idle" | "closed" | null;
    occupancy?: number;
    deadline?: number;
    remaining?: number;
    room: string;
    title: string;
    level: string;
    casual: number;
    duel: number;
  }[];
};
export function Friends({
  classes,
  expectedName,
  room,
  phone = false,
  compact = false,
  inLobby = false,
  roster = [],
  capacity,
  incomingCode,
  onCodeLoaded,
  onGameCode,
}: {
  classes?: ClassActions;
  expectedName: string;
  onGameCode?: (pin: string) => void;
  incomingCode?: string;
  onCodeLoaded?: () => void;
  room?: string;
  phone?: boolean;
  compact?: boolean;
  inLobby?: boolean;
  roster?: string[];
  capacity?: number;
}) {
  const [data, set] = useState<Social>(),
    [msg, tell] = useState(""),
    [target, edit] = useState(""),
    [open, show] = useState(false);
  const [busy, lock] = useState(false);
  const looksLikePin = /^\d{6}$/.test(target);
  const transferClass = useRef<((code: string) => boolean) | null>(null);
  const invalidCode = /[^A-F0-9]/.test(target) || target.length > 10;
  const ownCode = target === data?.code;
  const canRequest = !busy && target.length === 10 && !invalidCode && !ownCode;
  const [query, search] = useState("");
  const searchBox = useRef<HTMLInputElement>(null);
  const transferButton = useRef<HTMLButtonElement>(null);
  const dismissIndex = useRef<number | null>(null);
  useEffect(() => {
    const index = dismissIndex.current;
    dismissIndex.current = null;
    if (
      index === null ||
      !panel.current?.open ||
      document.activeElement !== document.body
    )
      return;
    const rows =
      panel.current.querySelectorAll<HTMLElement>("[data-invitation]");
    const row = rows[Math.min(index, rows.length - 1)];
    (
      row?.querySelector<HTMLElement>("a,button") ??
      searchBox.current ??
      friendInput.current
    )?.focus();
  }, [data]);
  const focusName = useRef("");
  const focusRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focusName.current) return;
    focusName.current = "";
    if (panel.current?.open && document.activeElement === document.body)
      (focusRow.current ?? searchBox.current ?? friendInput.current)?.focus();
  }, [data]);
  const codeText = useRef<HTMLElement>(null);
  function selectCode() {
    const selection = window.getSelection();
    if (!selection || !codeText.current) return;
    const range = document.createRange();
    range.selectNodeContents(codeText.current);
    selection.removeAllRanges();
    selection.addRange(range);
    tell("Friend code selected. Use Copy or press Ctrl+C.");
  }
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!compact || !open) return;
    function outside(e: PointerEvent) {
      if (panel.current && !panel.current.contains(e.target as Node))
        panel.current.open = false;
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open, compact]);
  const friendInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!incomingCode || !panel.current) return;
    panel.current.open = true;
    if (!friendInput.current || busy) return;
    edit(incomingCode);
    tell("");
    friendInput.current.focus();
    onCodeLoaded?.();
  }, [incomingCode, data, busy, onCodeLoaded]);
  const [offline, connection] = useState("");
  const current = useRef<AbortController | null>(null);
  const writing = useRef(false);
  async function run(action = "list", name = "", code = room) {
    if (writing.current) return;
    const write = action !== "list";
    if (!write && current.current) return;
    let reconcile = false;
    if (write) {
      writing.current = true;
      lock(true);
      tell("");
    }
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(phone ? "/api/phone" : "/api/friends", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: phone ? "friends" : action,
          operation: action,
          expectedName,
          target: name,
          room: code,
        }),
      });
      const result = await res.json().catch(() => null);
      if (current.current !== controller) return;
      // A gateway can report failure after the server committed the write.
      // Reconcile through a list read just as we do for a dropped reply.
      if (!result || res.status >= 500 || res.status === 408)
        throw new TypeError();
      if (!write && !res.ok) {
        connection(
          result.error || "Friends unavailable. Retrying automatically.",
        );
        return;
      }
      connection("");
      if (!res.ok) {
        tell(result.error || "Check your friend code and try again.");
        return;
      }
      if (action === "dismiss")
        dismissIndex.current = Math.max(
          0,
          data?.invites.findIndex((i) => i.room === code) ?? 0,
        );
      set({ ...result, receivedAt: performance.now() });
      if (action === "request") {
        edit("");
        focusName.current = result.requested ?? "";
      }
      // Incoming requests bypass filters. Keep the new friendship visible
      // when it moves into the searchable list.
      if (action === "accept" || action === "request") {
        search("");
        filterSent(false);
      }
      if (action === "request" && result.existing) {
        const { name: peer, status } = result.existing;
        focusName.current = peer;
        tell(
          status === "friends"
            ? "You’re already friends with " + peer + "."
            : status === "incoming"
              ? peer +
                " already sent you a request. Choose Accept to become friends."
              : "Your request to " + peer + " is still pending.",
        );
        return;
      }
      if (action === "withdraw" && !result.sent?.length) filterSent(false);
      // A removed row falls back to the search box or friend code field.
      if (
        [
          "accept",
          "invite",
          "withdraw",
          "cancelRequest",
          "declineRequest",
          "remove",
        ].includes(action)
      ) {
        focusName.current = name;
      }
      if (action !== "list")
        tell(
          (
            {
              invite: "Invitation sent",
              withdraw: "Invitation withdrawn",
              request: "Friend request sent",
              accept: "Friend added",
              dismiss: "Invite dismissed",
              remove: "Friend removed",
              cancelRequest: "Request canceled",
              declineRequest: "Request declined",
            } as Record<string, string>
          )[action],
        );
    } catch {
      reconcile = write && current.current === controller;
      if (current.current === controller)
        connection(
          write
            ? "Checking whether the change went through…"
            : "Friends unavailable. Retrying automatically.",
        );
    } finally {
      window.clearTimeout(timeout);
      if (current.current === controller) current.current = null;
      if (write) {
        writing.current = false;
        lock(false);
      }
    }
    if (reconcile) {
      // A lost response can follow a committed change. Only read back the current list.
      tell("Check the updated list before retrying your change.");
      await run("list");
    }
  }
  useEffect(() => {
    void run();
    const timer = setInterval(
      () => {
        if (!document.hidden) void run();
      },
      open ? 5000 : 15000,
    );
    const refresh = () => {
      if (!document.hidden) void run();
    };
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
      clearInterval(timer);
      if (!writing.current) {
        current.current?.abort();
        current.current = null;
      }
    };
  }, [open, room, expectedName]);
  const spaces = capacity ? Math.max(0, capacity - roster.length) : 0;
  const lobbyLabel = !room
    ? ""
    : spaces === 0
      ? "Lobby full"
      : "Invite players · " +
        spaces +
        (spaces === 1 ? " spot left" : " spots left");
  const incoming = (p: Social["people"][number]) => !p.accepted && !!p.incoming;
  const [sentOnly, filterSent] = useState(false);
  const pendingInvites = new Set(
    room ? data?.sent?.filter((name) => !roster.includes(name)) : [],
  );
  const pendingCount = pendingInvites.size;
  useEffect(() => {
    if (!pendingCount || !open) filterSent(false);
  }, [pendingCount, open, room]);
  const rank = (p: Social["people"][number]) =>
    incoming(p)
      ? 0
      : !p.accepted
        ? 4
        : !room
          ? 1
          : roster.includes(p.name)
            ? 3
            : pendingInvites.has(p.name)
              ? 2
              : 1;
  const term = query.trim().toLowerCase();
  const relevance = (p: Social["people"][number]) => {
    if (!term || incoming(p)) return 0;
    const name = p.name.toLowerCase();
    return name === term ? 0 : name.startsWith(term) ? 1 : 2;
  };
  const people = (data?.people ?? [])
    .filter(
      (p) =>
        incoming(p) ||
        ((!sentOnly || pendingInvites.has(p.name)) &&
          p.name.toLowerCase().includes(term)),
    )
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        relevance(a) - relevance(b) ||
        a.name.localeCompare(b.name),
    );
  const requests = data?.people.filter(incoming).length ?? 0;
  const matches = people.length - requests;
  const invites = data?.invites.length ?? 0;
  const n = requests + invites;
  const updates = [
    requests
      ? requests + (requests === 1 ? " friend request" : " friend requests")
      : "",
    pendingCount
      ? pendingCount +
        (pendingCount === 1 ? " pending invite" : " pending invites")
      : "",
    invites
      ? invites + (invites === 1 ? " game invitation" : " game invitations")
      : "",
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <details
      ref={panel}
      className={compact ? "friendsPanel compactFriends" : "friendsPanel"}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.nativeEvent.isComposing) {
          e.currentTarget.open = false;
          e.currentTarget.querySelector("summary")?.focus();
        }
      }}
      onToggle={(e) => {
        show(e.currentTarget.open);
        if (!e.currentTarget.open) search("");
      }}
    >
      <summary
        aria-label={["Friends", updates, lobbyLabel]
          .filter(Boolean)
          .join(" · ")}
      >
        <span className="sr-only" role="status" aria-atomic="true">
          {updates}
        </span>
        <Users size={18} /> <em>Friends</em> {n > 0 && <mark>{n}</mark>}
        {room ? " · " + lobbyLabel : ""}
      </summary>
      <div className="friendBody">
        {room && !spaces && (
          <p role="status">
            Lobby full. You can invite friends again when a spot opens.
          </p>
        )}
        {data && (
          <>
            <p>
              Your friend code <strong ref={codeText}>{data.code}</strong>
              <button
                type="button"
                aria-label="Copy friend code"
                className="copyFriend"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(data.code);
                    tell("Friend code copied");
                  } catch {
                    selectCode();
                  }
                }}
              >
                <Copy size={16} />
              </button>
              {typeof navigator.share === "function" && (
                <button
                  type="button"
                  className="copyFriend"
                  aria-label="Share friend code"
                  onClick={async () => {
                    try {
                      await navigator.share({
                        text: "Study Duel friend code: " + data.code,
                      });
                    } catch (err) {
                      if ((err as Error).name !== "AbortError") selectCode();
                    }
                  }}
                >
                  <Share2 size={16} />
                </button>
              )}
            </p>
            <div className="friendLine">
              <input
                ref={friendInput}
                aria-label="Friend code"
                value={target}
                aria-invalid={invalidCode || ownCode}
                aria-describedby="friendCodeHelp"
                autoCapitalize="characters"
                placeholder="Enter friend code"
                disabled={busy}
                autoComplete="off"
                spellCheck={false}
                enterKeyHint={
                  looksLikePin || looksLikeClassCode(target) ? "next" : "send"
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (canRequest) void run("request", target);
                    else transferButton.current?.focus();
                  }
                }}
                onPaste={(e) => {
                  const raw = e.clipboardData.getData("text");
                  const { code, conflict } = parseInvitation(raw);
                  if (conflict) {
                    e.preventDefault();
                    edit("");
                    tell(
                      "This invitation contains different game codes. Ask the host which one to use.",
                    );
                  } else if (
                    /^\d{6}$/.test(code) &&
                    !/^\d{6}$/.test(friendCodeInput(raw))
                  ) {
                    // Only redirect a complete invitation. Six digits alone
                    // may be part of a friend code being entered in pieces.
                    e.preventDefault();
                    edit(code);
                    tell("");
                  }
                }}
                onChange={(e) => {
                  const raw = e.target.value;
                  edit(
                    looksLikeClassCode(raw)
                      ? classCodeInput(raw)
                      : friendCodeInput(raw),
                  );
                  tell("");
                }}
              />
              <button
                type="button"
                disabled={!canRequest}
                onClick={() => run("request", target)}
              >
                Add friend
              </button>
            </div>
            <small id="friendCodeHelp" role="status">
              {ownCode
                ? "That’s your code. Enter a friend’s code instead."
                : looksLikeClassCode(target)
                  ? "That looks like a class code. Open Private classes in Friends to join."
                  : invalidCode
                    ? "Use exactly 10 characters from 0–9 and A–F."
                    : looksLikePin
                      ? "Game codes are for joining a lobby. Friend codes have 10 characters."
                      : target.length > 0
                        ? target.length + " of 10 characters"
                        : "Enter 10 characters. Spaces and dashes are optional."}
            </small>
            {classes && looksLikeClassCode(target) && (
              <button
                ref={transferButton}
                type="button"
                className="localLink min-h-11"
                disabled={busy}
                onClick={() => {
                  if (transferClass.current?.(target)) edit("");
                  else
                    tell(
                      "Wait for classes to finish updating, then try again.",
                    );
                }}
              >
                Use as class code
              </button>
            )}
            {looksLikePin && onGameCode && !inLobby && (
              <button
                ref={transferButton}
                type="button"
                className="localLink min-h-11"
                disabled={busy}
                onClick={() => {
                  onGameCode(target);
                  edit("");
                  if (panel.current) panel.current.open = false;
                }}
              >
                Use as game code
              </button>
            )}
            {inLobby && data.invites.length > 0 && (
              <p>Leave your current lobby before joining another game.</p>
            )}
            {data.invites.map((i) => {
              const spots = (i.duel ? 2 : 16) - (i.occupancy ?? 0);
              const format =
                (i.casual ? "Casual" : "Competitive") +
                (i.duel ? " duel" : " Knockout");
              const stakes = i.casual ? "No Elo change" : "Elo at stake";
              const searchStatus = i.matchmaking
                ? {
                    active: "Random search active",
                    paused: "Random search paused",
                    idle: "Random search waiting for host",
                    closed: "Random search ended · Lobby closing soon",
                  }[i.matchmaking]
                : "";
              const capacityInfo = [
                i.occupancy
                  ? spots + (spots === 1 ? " spot left" : " spots left")
                  : "",
                i.deadline
                  ? "Closes at " +
                    new Date(i.deadline).toLocaleTimeString(undefined, {
                      hour: "numeric",
                      minute: "2-digit",
                    })
                  : "",
              ]
                .filter(Boolean)
                .join(" · ");
              const label = (
                <>
                  <b className="block">
                    {i.sender} · {i.title} · {i.level}
                  </b>
                  <span className="block font-semibold">
                    {format} · {stakes}
                  </span>
                  {searchStatus && (
                    <small className="block">{searchStatus}</small>
                  )}
                  {open && i.remaining !== undefined && (
                    <InviteTimer end={data.receivedAt + i.remaining} />
                  )}
                  {capacityInfo && (
                    <small className="block">{capacityInfo}</small>
                  )}
                </>
              );
              return (
                <div className="friendLine" data-invitation="" key={i.room}>
                  {inLobby ? (
                    <span className="flex-1 min-w-32 break-words">{label}</span>
                  ) : (
                    <a
                      className="break-words underline"
                      href={(phone ? "/join?pin=" : "/?room=") + i.room}
                    >
                      {label}
                    </a>
                  )}
                  <button
                    type="button"
                    aria-label={"Dismiss invitation from " + i.sender}
                    aria-description={[
                      i.title,
                      i.level,
                      format,
                      stakes,
                      searchStatus,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    disabled={busy}
                    onClick={() => run("dismiss", "", i.room)}
                  >
                    Dismiss
                  </button>
                </div>
              );
            })}
            {pendingCount > 0 && (
              <div className="friendLine">
                <button
                  type="button"
                  aria-pressed={sentOnly}
                  onClick={() => {
                    search("");
                    filterSent(!sentOnly);
                  }}
                >
                  {sentOnly
                    ? "Show all friends"
                    : "Pending invites (" + pendingCount + ")"}
                </button>
                <small>Invitations don’t reserve spots.</small>
              </div>
            )}
            {data.people.some((p) => !incoming(p)) && (
              <div className="friendLine">
                <input
                  type="search"
                  ref={searchBox}
                  enterKeyHint="search"
                  aria-description="Press Enter or Down for the first match, Up for the last. In the list, use arrow keys, Home or End to navigate and Escape to return to search."
                  onKeyDown={(e) => {
                    if (
                      e.nativeEvent.isComposing ||
                      e.ctrlKey ||
                      e.metaKey ||
                      e.altKey ||
                      e.shiftKey
                    )
                      return;
                    if (["Enter", "ArrowDown", "ArrowUp"].includes(e.key)) {
                      e.preventDefault();
                      const rows = panel.current?.querySelectorAll<HTMLElement>(
                        "[data-friend-match]",
                      );
                      if (rows?.length)
                        rows[e.key === "ArrowUp" ? rows.length - 1 : 0].focus();
                      return;
                    }
                    if (e.key === "Escape" && query) {
                      e.preventDefault();
                      e.stopPropagation();
                      search("");
                    }
                  }}
                  autoComplete="off"
                  aria-label="Search friends"
                  placeholder="Search friends by name"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      search("");
                      searchBox.current?.focus();
                    }}
                  >
                    Clear search
                  </button>
                )}
              </div>
            )}
            <small
              role="status"
              aria-atomic="true"
              className={matches ? "sr-only" : undefined}
            >
              {query.trim() &&
                (matches
                  ? matches === 1
                    ? "1 matching player."
                    : matches + " matching players."
                  : "No matching friends.")}
            </small>
            {people.map((p) => (
              <div
                key={p.name}
                className="friendLine"
                role="group"
                aria-label={p.name}
                tabIndex={-1}
                data-friend-match={incoming(p) ? undefined : ""}
                onKeyDown={(e) => {
                  if (
                    e.nativeEvent.isComposing ||
                    incoming(p) ||
                    e.altKey ||
                    e.ctrlKey ||
                    e.metaKey ||
                    e.shiftKey
                  )
                    return;
                  if (
                    e.target === e.currentTarget &&
                    ["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)
                  ) {
                    e.preventDefault();
                    const rows = Array.from(
                      panel.current?.querySelectorAll<HTMLElement>(
                        "[data-friend-match]",
                      ) ?? [],
                    );
                    const next =
                      e.key === "Home"
                        ? 0
                        : e.key === "End"
                          ? rows.length - 1
                          : rows.indexOf(e.currentTarget) +
                            (e.key === "ArrowDown" ? 1 : -1);
                    if (next < 0) searchBox.current?.focus();
                    else rows[next]?.focus();
                  }
                  if (e.key === "Escape" && searchBox.current) {
                    e.preventDefault();
                    e.stopPropagation();
                    searchBox.current.focus();
                  }
                }}
                ref={p.name === focusName.current ? focusRow : undefined}
              >
                <strong>{p.name}</strong>
                {p.accepted ? (
                  inLobby && roster.includes(p.name) ? (
                    <span>In lobby</span>
                  ) : room ? (
                    data.sent?.includes(p.name) ? (
                      <button
                        type="button"
                        aria-description={p.name}
                        disabled={busy}
                        onClick={() => run("withdraw", p.name)}
                      >
                        Withdraw invite
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-description={p.name}
                        disabled={busy || !spaces}
                        onClick={() => run("invite", p.name)}
                      >
                        Invite
                      </button>
                    )
                  ) : null
                ) : p.incoming ? (
                  <button
                    type="button"
                    aria-description={p.name}
                    disabled={busy}
                    onClick={() => run("accept", p.name)}
                  >
                    Accept
                  </button>
                ) : (
                  <span>Sent</span>
                )}
                <button
                  type="button"
                  aria-description={p.name}
                  disabled={busy}
                  onClick={() => {
                    if (!p.accepted)
                      return void run(
                        p.incoming ? "declineRequest" : "cancelRequest",
                        p.name,
                      );
                    if (
                      window.confirm(
                        "Remove " +
                          p.name +
                          " from your friends? This also clears invitations between you.",
                      )
                    )
                      void run("remove", p.name);
                  }}
                >
                  {p.accepted ? "Remove" : p.incoming ? "Decline" : "Cancel"}
                </button>
              </div>
            ))}
            {!data.people.length && (
              <small>
                Exchange codes with another player on this server. Accept their
                request to invite each other.
              </small>
            )}
          </>
        )}
        {open && classes && (
          <Classes
            {...classes}
            player={expectedName}
            ref={transferClass}
            onFriendCode={
              data && !busy
                ? (code) => {
                    edit(code);
                    tell("");
                    friendInput.current?.focus();
                  }
                : undefined
            }
            choose={(subject) => {
              if (panel.current) panel.current.open = false;
              classes.choose(subject);
            }}
          />
        )}
        <div role="status">{offline || (busy ? "Saving…" : msg)}</div>
        {offline && (
          <button type="button" disabled={busy} onClick={() => run()}>
            Refresh friends
          </button>
        )}
      </div>
    </details>
  );
}
