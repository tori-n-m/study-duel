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
  request: (
    body: object,
  ) => Promise<{ listing?: Listing | null; decks?: Entry[] }>;
}) {
  const [listing, set] = useState<Listing | null>();
  const [entries, list] = useState<Entry[]>();
  const [busy, lock] = useState(false);
  const [error, warn] = useState("");
  async function load(action = deck ? "status" : "browse") {
    if (busy) return;
    lock(true);
    warn("");
    try {
      const response = await request({
        action,
        deck,
        revision: listing?.revision,
      });
      set(response.listing);
      list(response.decks);
    } catch {
      warn("Couldn’t confirm the community listing. Refresh to check.");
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
          {entries?.length === 0 && <div>No reviewed decks yet.</div>}
          {entries?.map((d) => (
            <a
              key={d.revision}
              className="block py-3 font-bold underline"
              href={"/?community=1#deck/public-" + d.revision}
            >
              {d.title} · {d.count} questions
            </a>
          ))}
        </>
      )}
      <button disabled={busy} onClick={() => load()}>
        Refresh listing
      </button>
    </details>
  );
}
