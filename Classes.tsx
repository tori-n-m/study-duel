import { useState } from "react";
type Group = {
  id: string;
  owner: string;
  subject: string;
  code?: string;
  players: string[];
};
export type ClassActions = {
  subjects: string[];
  request: (body: object) => Promise<{ groups: Group[] }>;
  choose: (subject: string) => void;
};
export function Classes({ subjects, request, choose }: ClassActions) {
  const [groups, set] = useState<Group[]>();
  const [code, edit] = useState("");
  const [subject, pick] = useState("");
  const [busy, lock] = useState(false);
  const [error, warn] = useState("");
  const [open, show] = useState(false);
  async function run(action: string, id?: string, target?: string) {
    if (busy) return;
    lock(true);
    warn("");
    try {
      const result = await request({ action, id, target, code, subject });
      set(result.groups);
      if (action === "join") edit("");
      if (action === "create") pick("");
    } catch (e) {
      warn((e as Error).message || "Refresh your classes.");
    } finally {
      lock(false);
    }
  }
  return (
    <section className="classGroups">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          show(!open);
          if (!open) void run("list");
        }}
      >
        Private classes {open ? "−" : "+"}
      </button>
      {open && (
        <>
          <p>
            Only classmates can see the roster. Joining shares your player name.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run("join");
            }}
          >
            <input
              aria-label="Class code"
              placeholder="Class code"
              maxLength={40}
              disabled={busy}
              value={code}
              onChange={(e) => edit(e.target.value)}
            />
            <button disabled={busy || !code.trim()}>Join class</button>
          </form>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run("create");
            }}
          >
            <select
              aria-label="New class subject"
              value={subject}
              disabled={busy}
              onChange={(e) => pick(e.target.value)}
            >
              <option value="">Choose subject</option>
              {subjects.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button disabled={busy || !subject}>Create class</button>
          </form>
          {busy && <div role="status">Updating classes…</div>}
          {error && <div role="alert">{error}</div>}
          {groups?.map((g) => (
            <div key={g.id} className="classGroup">
              <strong>
                {g.subject} · {g.owner}
              </strong>
              {g.code && (
                <div>
                  Class code <b className="select-all">{g.code}</b>
                </div>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => choose(g.subject)}
              >
                Open {g.subject} deck
              </button>
              <details>
                <summary>Classmates ({g.players.length})</summary>
                {g.players.map((p) => (
                  <div key={p}>
                    {p}{" "}
                    {p === g.owner
                      ? "· Organizer"
                      : g.code && (
                          <button
                            disabled={busy}
                            onClick={() => {
                              if (
                                confirm(
                                  "Remove " +
                                    p +
                                    " and replace the class code?",
                                )
                              )
                                void run("remove", g.id, p);
                            }}
                          >
                            Remove {p}
                          </button>
                        )}
                  </div>
                ))}
                {g.code && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          "Replace the code? The old code will stop working.",
                        )
                      )
                        void run("rotate", g.id);
                    }}
                  >
                    Replace code
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        g.code
                          ? "Close this class for everyone? Games and decks are kept."
                          : "Leave this class?",
                      )
                    )
                      void run(g.code ? "close" : "leave", g.id);
                  }}
                >
                  {g.code ? "Close class" : "Leave class"}
                </button>
              </details>
            </div>
          ))}
          <button disabled={busy} onClick={() => run("list")}>
            Refresh classes
          </button>
        </>
      )}
    </section>
  );
}
