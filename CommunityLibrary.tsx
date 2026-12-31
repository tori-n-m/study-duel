import { useState } from "react";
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
  const [busy, lock] = useState(false);
  const [error, warn] = useState("");
  async function load(
    action = deck ? "status" : "browse",
    text = applied,
    before?: number,
  ) {
    if (busy) return;
    lock(true);
    warn("");
    try {
      const response = await request({
        action,
        query: text,
        before,
        deck,
        revision: listing?.revision,
        version: source.version,
      });
      remember({ title: response.title, version: response.version });
      set(response.listing);
      list(
        before
          ? [...(entries ?? []), ...(response.decks ?? [])]
          : response.decks,
      );
      more(response.next);
      filter(text);
    } catch {
      warn(
        action === "submit"
          ? "Submission unconfirmed. Refresh and review the current deck before trying again."
          : "Couldn’t confirm the community listing. Refresh to check.",
      );
    } finally {
      lock(false);
    }
  }
  return (
    <details
      className="my-4"
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary className="cursor-pointer font-bold py-3">
        {deck ? "Community publishing" : "Community decks"}
      </summary>
      {busy && <div role="status">Checking library…</div>}
      {error ? (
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
              type="search"
              className="min-w-0 flex-1"
              maxLength={70}
              value={query}
              placeholder="Search community decks"
              aria-label="Search community decks"
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void load("browse", query.trim());
                }
              }}
            />
            <button
              disabled={busy}
              onClick={() => load("browse", query.trim())}
            >
              Search titles
            </button>
            {(query || applied) && (
              <button
                disabled={busy}
                onClick={() => {
                  search("");
                  void load("browse", "");
                }}
              >
                Clear search
              </button>
            )}
          </div>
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
          {next && (
            <button
              disabled={busy}
              onClick={() => load("browse", applied, next)}
            >
              Show more decks
            </button>
          )}
        </>
      )}
      <button disabled={busy} onClick={() => load()}>
        Refresh listing
      </button>
    </details>
  );
}
