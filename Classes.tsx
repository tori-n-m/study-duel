import { classCodeInput, friendCodeInput } from "./invitation";
import {
  useState,
  useEffect,
  useRef,
  useImperativeHandle,
  type Ref,
} from "react";
type Group = {
  id: string;
  owner: string;
  subject: string;
  code?: string;
  pinned?: { title: string; access: string };
  players: string[];
};
type Preview = { subject: string; owner: string; member: boolean };
export type ClassActions = {
  personal: { title: string; id: string }[];
  subjects: string[];
  request: (
    body: object,
  ) => Promise<{ groups: Group[] } | { preview: Preview }>;
  choose: (subject: string) => void;
};
function ClassCode({
  code,
  subject,
  ref,
}: {
  code: string;
  subject: string;
  ref: Ref<HTMLButtonElement>;
}) {
  const [message, tell] = useState("");
  const [manual, select] = useState(false);
  const manualInput = useRef<HTMLInputElement>(null);
  return (
    <div>
      Class code <b className="select-all">{code}</b>
      <button
        ref={ref}
        type="button"
        aria-label={"Copy " + subject + " class code"}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            select(false);
            tell("Class code copied.");
          } catch {
            select(true);
            manualInput.current?.focus();
            manualInput.current?.select();
            tell("Select and copy the class code below.");
          }
        }}
      >
        Copy
      </button>
      <div role="status">{message}</div>
      {manual && (
        <input
          ref={manualInput}
          aria-label={subject + " class code to copy"}
          readOnly
          autoFocus
          value={code}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  );
}
export function Classes({
  player,
  personal,
  subjects,
  request,
  choose,
  onFriendCode,
  ref,
}: ClassActions & {
  player: string;
  ref?: Ref<(code: string) => boolean>;
  onFriendCode?: (code: string) => void;
}) {
  const [groups, set] = useState<Group[]>();
  const [code, edit] = useState("");
  const [preview, inspect] = useState<Preview>();
  const valid = /^[A-F0-9]{12}$/.test(code);
  const possibleFriend = /^[A-F0-9]{10}$/.test(code);
  const transferFriend = useRef<HTMLButtonElement>(null);
  const invalidCode = code.length > 12 || /[^A-F0-9]/.test(code);
  const hint = /^\d{6}$/.test(code)
    ? "That looks like a game code. Classes use 12 characters."
    : possibleFriend
      ? "Friend codes have 10 characters. Classes use 12."
      : invalidCode
        ? "Use exactly 12 characters from A–F and 0–9."
        : valid
          ? preview
            ? ""
            : "Check the code to preview the class before joining."
          : code
            ? code.length + " of 12 characters"
            : "Enter 12 characters. Spaces and dashes are optional.";
  const [subject, pick] = useState("");
  const [busy, lock] = useState(false);
  const [notice, tell] = useState("");
  const [error, warn] = useState("");
  const [open, show] = useState(false);
  const entry = useRef<HTMLInputElement>(null);
  const prompt = useRef<HTMLDivElement>(null);
  const nextGroup = useRef<string | undefined>(undefined);
  const cards = useRef(new Map<string, HTMLButtonElement>());
  const deckTargets = useRef(new Map<string, HTMLElement>());
  const changedDeck = useRef<string | undefined>(undefined);
  function deckTarget(id: string, node: HTMLElement | null) {
    if (node) deckTargets.current.set(id, node);
    else deckTargets.current.delete(id);
  }
  const copyButtons = useRef(new Map<string, HTMLButtonElement>());
  const replaced = useRef<string | undefined>(undefined);
  const retryCode = useRef(false);
  useImperativeHandle(ref, () => (incoming: string) => {
    if (busy) return false;
    edit(incoming);
    inspect(undefined);
    show(true);
    retryCode.current = true;
    void run("list", undefined, undefined, true);
    return true;
  });
  useEffect(() => {
    if (busy) return;
    if (
      open &&
      (document.activeElement === document.body ||
        document.activeElement === entry.current)
    ) {
      if (changedDeck.current) {
        const id = changedDeck.current;
        (deckTargets.current.get(id) ?? cards.current.get(id))?.focus();
      } else if (replaced.current)
        copyButtons.current.get(replaced.current)?.focus();
      else if (retryCode.current) entry.current?.focus();
      else if (preview) prompt.current?.focus();
      else if (nextGroup.current) cards.current.get(nextGroup.current)?.focus();
    }
    nextGroup.current = undefined;
    changedDeck.current = undefined;
    replaced.current = undefined;
    retryCode.current = false;
  }, [busy, open, preview, groups]);
  async function run(
    action: string,
    id?: string,
    target?: string,
    transferring = false,
  ) {
    if (busy) return;
    lock(true);
    tell("");
    warn("");
    try {
      const result = await request({
        action: action === "refresh" ? "list" : action,
        id,
        target,
        code: action === "join" || action === "preview" ? code : undefined,
        subject,
      });
      if ("preview" in result) {
        inspect(result.preview);
        return;
      }
      if (action === "refresh") {
        set(result.groups);
        tell("Classes refreshed.");
        return;
      }
      inspect(undefined);
      if (action === "leave" || action === "close") {
        const previous = groups?.find((g) => g.id === id);
        if (previous) {
          tell(
            action === "close"
              ? "Closed " + previous.subject + " for everyone."
              : "You left " +
                  previous.subject +
                  " organized by " +
                  previous.owner +
                  ".",
          );
          const index = groups?.indexOf(previous) ?? 0;
          nextGroup.current = (result.groups[index] ?? result.groups.at(-1))
            ?.id;
          retryCode.current = !nextGroup.current;
        }
      }
      if (
        (action === "join" ||
          (action === "list" && !transferring && preview?.member)) &&
        preview
      ) {
        nextGroup.current = result.groups.find(
          (g) => g.owner === preview.owner && g.subject === preview.subject,
        )?.id;
        if (nextGroup.current) {
          edit("");
          if (action === "join")
            tell(`Joined ${preview.subject} organized by ${preview.owner}.`);
        } else {
          retryCode.current = true;
          warn(
            "This class is no longer in your list. Check the code with the organizer.",
          );
        }
      }
      if (action === "create") {
        replaced.current = result.groups.find(
          (g) => g.code && g.subject === subject,
        )?.id;
        if (replaced.current)
          tell(`Created ${subject}. Copy the class code to invite classmates.`);
      }
      if (action === "rotate" || action === "remove") {
        const group = result.groups.find((g) => g.id === id);
        const previousCode = groups?.find((g) => g.id === id)?.code;
        if (group?.code && group.code !== previousCode) {
          replaced.current = group.id;
          if (code === previousCode) edit("");
          tell(
            (action === "remove" ? "Removed " + target + ". " : "") +
              "New " +
              group.subject +
              " class code ready. The old code no longer works.",
          );
        }
      }
      if (action === "pin" || action === "unpin") {
        const group = result.groups.find((g) => g.id === id);
        changedDeck.current = group?.id;
        if (group)
          tell(
            group.pinned
              ? group.pinned.title + " is now pinned for " + group.subject + "."
              : "Deck unpinned. Classmates keep their saved copies.",
          );
      }
      set(result.groups);
      if (action === "create") pick("");
    } catch (e) {
      if (action !== "refresh") inspect(undefined);
      retryCode.current =
        transferring || action === "preview" || action === "join";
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
          if (open) inspect(undefined);
          else void run("list");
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
              if (valid && !preview) void run("preview");
            }}
          >
            <input
              ref={entry}
              aria-label="Class code"
              enterKeyHint={possibleFriend && onFriendCode ? "next" : "go"}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.nativeEvent.isComposing &&
                  transferFriend.current
                ) {
                  e.preventDefault();
                  transferFriend.current.focus();
                }
              }}
              placeholder="Class code"
              aria-describedby="classHint"
              aria-invalid={invalidCode}
              autoComplete="off"
              spellCheck={false}
              disabled={busy}
              value={code}
              onChange={(e) => {
                inspect(undefined);
                const raw = e.target.value;
                const friend = friendCodeInput(raw);
                edit(
                  /^[A-F0-9]{10}$/.test(friend) ? friend : classCodeInput(raw),
                );
                warn("");
              }}
            />
            <button disabled={busy || !valid || !!preview}>Check code</button>
          </form>
          {preview && (
            <div className="classGroup">
              <div ref={prompt} tabIndex={-1} role="status">
                {preview.subject} · Organized by {preview.owner}.{" "}
                {preview.member
                  ? "You’re already in this class."
                  : "Your player name will be visible to classmates."}
              </div>
              {preview.member ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run("list")}
                >
                  Go to class
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run("join")}
                >
                  Join class
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  inspect(undefined);
                  edit("");
                  entry.current?.focus();
                }}
              >
                Clear code
              </button>
            </div>
          )}
          <div id="classHint" role="status">
            {hint}
          </div>
          {possibleFriend && onFriendCode && (
            <button
              ref={transferFriend}
              type="button"
              disabled={busy}
              onClick={() => {
                onFriendCode(code);
                edit("");
              }}
            >
              Use as friend code
            </button>
          )}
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
          <div role="status">{notice}</div>
          {groups?.map((g) => (
            <div
              key={g.id}
              className="classGroup"
              role="group"
              aria-label={g.subject + " organized by " + g.owner}
            >
              <strong>
                {g.subject} · {g.owner}
              </strong>
              {g.code && (
                <ClassCode
                  key={g.code}
                  subject={g.subject}
                  code={g.code}
                  ref={(node) => {
                    if (node) copyButtons.current.set(g.id, node);
                    else copyButtons.current.delete(g.id);
                  }}
                />
              )}
              <button
                type="button"
                disabled={busy}
                ref={(node) => {
                  if (node) cards.current.set(g.id, node);
                  else cards.current.delete(g.id);
                }}
                aria-description={"Organized by " + g.owner}
                onClick={() => choose(g.subject)}
              >
                Open {g.subject} deck
              </button>
              {g.pinned && (
                <a
                  ref={(node) => deckTarget(g.id, node)}
                  className="block py-3 underline font-bold"
                  href={"/?classDeck=1#deck/" + g.pinned.access}
                >
                  Preview class deck · {g.pinned.title}
                </a>
              )}
              {g.code && (
                <details>
                  <summary>Manage class deck</summary>
                  <p>
                    Members can preview and save independent copies. Editing or
                    unpinning ends access. Saved copies stay with classmates.
                  </p>
                  {g.pinned ? (
                    <button
                      disabled={busy}
                      onClick={() => run("unpin", g.id, g.pinned?.access)}
                    >
                      Unpin deck
                    </button>
                  ) : personal.length ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const deck = String(
                          new FormData(e.currentTarget).get("deck"),
                        );
                        if (deck) void run("pin", g.id, deck);
                      }}
                    >
                      <select
                        ref={(node) => deckTarget(g.id, node)}
                        name="deck"
                        aria-label={"Deck for " + g.subject}
                        required
                        disabled={busy}
                        defaultValue=""
                      >
                        <option value="">Choose deck</option>
                        {personal.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.title}
                          </option>
                        ))}
                      </select>
                      <button disabled={busy}>Pin deck</button>
                    </form>
                  ) : (
                    <p>Create a personal deck to share with this class.</p>
                  )}
                </details>
              )}
              <details>
                <summary>Classmates ({g.players.length})</summary>
                {g.players.map((p) => (
                  <div key={p}>
                    {p}
                    {p === player && " (you)"}{" "}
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
                                    " from " +
                                    g.subject +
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
                          "Replace the " +
                            g.subject +
                            " code? The old code will stop working.",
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
                  aria-description={g.subject + " organized by " + g.owner}
                  onClick={() => {
                    if (
                      confirm(
                        g.code
                          ? "Close " +
                              g.subject +
                              " for everyone? Games and decks are kept."
                          : "Leave " +
                              g.subject +
                              " organized by " +
                              g.owner +
                              "?",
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
          <button
            type="button"
            aria-disabled={busy}
            onClick={() => run("refresh")}
          >
            Refresh classes
          </button>
        </>
      )}
    </section>
  );
}
