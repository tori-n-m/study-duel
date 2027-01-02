import { useState, useRef, useEffect } from "react";
type Entry = { revision: string; title: string; count: number };
type Listing = {
  status: "pending" | "declined" | "approved";
  revision: string;
};
export function Community({
  deck,
  request,
}: {
  deck?: string;
  request: (body: object) => Promise<{
    version?: string;
    title?: string;
    listing?: Listing | null;
    decks?: Entry[];
    next?: number;
  }>;
}) {
  const [source, remember] = useState<{ title?: string; version?: string }>({});
  const [listing, set] = useState<Listing | null>();
  const [entries, list] = useState<Entry[]>();
  const [query, search] = useState("");
  const [applied, filter] = useState("");
  const [next, more] = useState<number>();
  const [expandedResults, setExpandedResults] = useState(false);
  const [busy, lock] = useState(false);
  const [error, warn] = useState("");
  const [recovered, markRecovered] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDetailsElement>(null);
  const [retry, setRetry] = useState<{ text: string; before?: number }>();
  const added = useRef<number | null>(null);
  const latest = useRef(0);
  const [loadingQuery, setLoadingQuery] = useState("");
  const changed = query.trim() !== applied;
  const retryMatches = retry?.text === query.trim();
  useEffect(() => {
    if (added.current === null) return;
    const start = added.current;
    added.current = null;
    if (panel.current?.open && document.activeElement === document.body)
      (panel.current.querySelectorAll("a")[start] ?? input.current)?.focus();
  }, [entries]);
  function clearSearch() {
    input.current?.focus();
    search("");
    void load("browse", "");
  }
  async function load(
    action = deck ? "status" : "browse",
    text = applied,
    before?: number,
  ) {
    // A new search may replace a slow read, never a publishing operation.
    if (busy && (deck || before !== undefined || text === loadingQuery)) return;
    const sequence = ++latest.current;
    setLoadingQuery(text);
    lock(true);
    warn("");
    markRecovered(false);
    try {
      const response = await request({
        action,
        query: text,
        before,
        deck,
        revision: listing?.revision,
        version: source.version,
      }).catch(async (error) => {
        if (
          !deck ||
          (action !== "submit" && action !== "withdraw") ||
          !(error instanceof TypeError || error?.name === "TimeoutError")
        )
          throw error;
        // A dropped reply may hide a completed change. Only read the current listing.
        const current = await request({ action: "status", deck });
        markRecovered(true);
        return current;
      });
      if (sequence !== latest.current) return;
      remember({ title: response.title, version: response.version });
      set(response.listing);
      setRetry(undefined);
      if (before) added.current = entries?.length ?? 0;
      setExpandedResults(before !== undefined);
      list(
        before
          ? [...(entries ?? []), ...(response.decks ?? [])]
          : response.decks,
      );
      more(response.next);
      filter(text);
    } catch {
      if (sequence !== latest.current) return;
      if (!deck) {
        setRetry({ text, before });
        warn(
          before
            ? "Couldn’t load more decks. Your results are still here."
            : "Couldn’t load community decks. Check your connection.",
        );
        return;
      }
      warn(
        action === "submit"
          ? "Submission unconfirmed. Refresh and review the current deck before trying again."
          : "Couldn’t confirm the community listing. Refresh to check.",
      );
    } finally {
      if (sequence === latest.current) lock(false);
    }
  }
  return (
    <details
      ref={panel}
      onKeyDown={(e) => {
        if (
          deck ||
          !e.currentTarget.open ||
          e.nativeEvent.isComposing ||
          e.altKey ||
          e.ctrlKey ||
          e.metaKey ||
          e.shiftKey ||
          e.defaultPrevented
        )
          return;
        const fromSearch = e.target === input.current;
        if (e.key === "Escape") {
          e.preventDefault();
          if (e.target !== input.current) input.current?.focus();
          else if (query || applied || error) {
            clearSearch();
          } else {
            e.currentTarget.open = false;
            e.currentTarget.querySelector("summary")?.focus();
          }
          return;
        }
        if (
          busy ||
          !entries?.length ||
          (fromSearch && query.trim() !== applied)
        )
          return;
        const links = Array.from(e.currentTarget.querySelectorAll("a"));
        const index = links.indexOf(e.target as HTMLAnchorElement);
        if (!fromSearch && index < 0) return;
        const end = links.length - 1;
        const next =
          e.key === "ArrowDown"
            ? Math.min(index + 1, end)
            : e.key === "ArrowUp"
              ? fromSearch
                ? end
                : index - 1
              : !fromSearch && e.key === "Home"
                ? 0
                : !fromSearch && e.key === "End"
                  ? end
                  : undefined;
        if (next === undefined) return;
        e.preventDefault();
        (next < 0 ? input.current : links[next])?.focus();
      }}
      className="my-4"
      onToggle={(e) => {
        if (e.currentTarget.open && (deck || (!entries && !changed)))
          void load();
      }}
    >
      <summary className="cursor-pointer font-bold py-3">
        {deck ? "Community publishing" : "Community decks"}
      </summary>
      {busy && <div role="status">Checking library…</div>}
      {error && deck ? (
        <div role="alert">{error}</div>
      ) : deck ? (
        <div>
          {source.title && <strong>Current deck · {source.title}</strong>}
          <p>
            Submit only material you can share, without private information. A
            moderator can read all questions and answers. Once approved, any
            signed-in player can preview and copy them. Editing or withdrawing
            removes this listing. Saved copies remain independent.
          </p>
          <div role="status">
            {recovered &&
              (listing ? "Listing checked · " : "Listing checked · Not listed")}
            {listing &&
              {
                pending: "Awaiting review",
                approved: "Published",
                declined: "Declined",
              }[listing.status]}
          </div>
          {listing !== undefined && (
            <button
              disabled={busy}
              onClick={() => load(listing ? "withdraw" : "submit")}
            >
              {listing ? "Withdraw listing" : "Submit for review"}
            </button>
          )}
        </div>
      ) : (
        <>
          <p>
            Recently approved decks. Preview questions before saving your own
            copy.
          </p>
          <div className="flex flex-wrap gap-2 items-center">
            <input
              ref={input}
              type="search"
              className="min-w-0 flex-1"
              maxLength={70}
              value={query}
              placeholder="Search community decks"
              aria-label="Search community decks"
              enterKeyHint="search"
              aria-description="After searching, use Down or Up to reach results. Use Home and End within results, or Escape to return."
              onChange={(e) => {
                const text = e.currentTarget.value;
                if (!text && (applied || (busy && loadingQuery) || error)) {
                  clearSearch();
                } else search(text);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void load("browse", query.trim());
                }
              }}
            />
            <button
              disabled={busy && query.trim() === loadingQuery}
              onClick={() => load("browse", query.trim())}
            >
              Search titles
            </button>
            {(query || applied) && (
              <button onClick={clearSearch}>Clear search</button>
            )}
          </div>
          {error && retryMatches && (
            <div role="alert">
              {error}{" "}
              <button
                disabled={busy}
                onClick={() => load("browse", retry.text, retry.before)}
              >
                Retry loading decks
              </button>
            </div>
          )}
          {entries && (
            <div role="status">
              {entries.length
                ? entries.length +
                  " shown" +
                  (applied ? " for “" + applied + "”" : "")
                : applied
                  ? "No titles match “" + applied + "”."
                  : "No reviewed decks yet."}
            </div>
          )}
          {entries?.map((d) => (
            <a
              key={d.revision}
              className="block py-3 font-bold underline"
              href={"/?community=1#deck/public-" + d.revision}
            >
              {d.title} · {d.count} questions
            </a>
          ))}
          {next && !changed && !(error && retryMatches) && (
            <button
              disabled={busy}
              onClick={() => load("browse", applied, next)}
            >
              Show more decks
            </button>
          )}
          {expandedResults && (
            <button
              type="button"
              className="min-h-11 underline"
              onClick={() => {
                input.current?.focus({ preventScroll: true });
                input.current?.scrollIntoView({ block: "center" });
              }}
            >
              Back to deck search
            </button>
          )}
        </>
      )}
      {(deck || !changed) && (
        <button disabled={busy} onClick={() => load()}>
          {deck ? "Refresh listing" : "Refresh decks"}
        </button>
      )}
    </details>
  );
}
