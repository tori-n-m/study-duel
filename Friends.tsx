import { useEffect, useState } from "react";
import { Users } from "lucide-react";
type Social = {
  code: string;
  people: { name: string; accepted: number; incoming: number }[];
  invites: {
    sender: string;
    room: string;
    title: string;
    level: string;
    casual: number;
    duel: number;
  }[];
};
export function Friends({
  room,
  phone = false,
}: {
  room?: string;
  phone?: boolean;
}) {
  const [data, set] = useState<Social>(),
    [msg, tell] = useState(""),
    [target, edit] = useState(""),
    [open, show] = useState(false);
  async function run(action = "list", name = "", code = room) {
    try {
      const res = await fetch(phone ? "/api/phone" : "/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: phone ? "friends" : action,
          operation: action,
          target: name,
          room: code,
        }),
      });
      if (!res.ok) throw Error((await res.json()).error);
      set(await res.json());
      if (action === "request") edit("");
      if (action !== "list")
        tell(
          (
            {
              invite: "Invitation sent",
              request: "Friend request sent",
              accept: "Friend added",
              dismiss: "Invite dismissed",
              remove: "Removed",
            } as Record<string, string>
          )[action],
        );
    } catch (e) {
      tell((e as Error).message);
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
    return () => clearInterval(timer);
  }, [open, room]);
  const n = data
    ? data.invites.length +
      data.people.filter((p) => !p.accepted && p.incoming).length
    : 0;
  return (
    <details
      className="friendsPanel"
      onToggle={(e) => show(e.currentTarget.open)}
    >
      <summary>
        <Users size={18} /> Friends {n > 0 ? "(" + n + ")" : ""}
        {room ? " · Invite players" : ""}
      </summary>
      {data && (
        <>
          <p>
            Your friend code <strong>{data.code}</strong>
          </p>
          <div className="friendLine">
            <input
              aria-label="Friend code"
              value={target}
              placeholder="Enter friend code"
              maxLength={10}
              onChange={(e) => edit(e.target.value.toUpperCase())}
            />
            <button
              type="button"
              disabled={target.length !== 10}
              onClick={() => run("request", target)}
            >
              Add friend
            </button>
          </div>
          {data.invites.map((i) => (
            <div className="friendLine" key={i.room}>
              <a
                className="underline"
                href={(phone ? "/join?pin=" : "/?room=") + i.room}
              >
                {i.sender} · {i.title} · {i.level} ·{" "}
                {i.casual ? "Casual" : "Competitive"}{" "}
                {i.duel ? "duel" : "Knockout"}
              </a>
              <button type="button" onClick={() => run("dismiss", "", i.room)}>
                Dismiss
              </button>
            </div>
          ))}
          {data.people.map((p) => (
            <div key={p.name} className="friendLine">
              <strong>{p.name}</strong>
              {p.accepted ? (
                room ? (
                  <button type="button" onClick={() => run("invite", p.name)}>
                    Invite
                  </button>
                ) : null
              ) : p.incoming ? (
                <button type="button" onClick={() => run("accept", p.name)}>
                  Accept
                </button>
              ) : (
                <span>Sent</span>
              )}
              <button type="button" onClick={() => run("remove", p.name)}>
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
      <div role="status">{msg}</div>
    </details>
  );
}
