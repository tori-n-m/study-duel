const aliases = new Map([
  ["Anatomy & Physiology", "a&p anat physio human anatomy"],
  ["Biology", "general biology genbio"],
  ["Chemistry", "general chemistry genchem"],
  ["College Algebra", "math college algebra"],
  ["Calculus", "math calc"],
  ["Physics", "general physics mechanics"],
  ["Psychology", "general psychology psyc psych"],
  ["Literature", "english literature literary devices"],
  ["American Government", "us govt political science poli sci polisci pols"],
  ["Financial Accounting", "acct acctg accounting"],
  ["Statistics", "stats introductory statistics"],
  ["Economics", "econ microeconomics"],
  ["Macroeconomics", "macro econ"],
  ["Programming", "cs comp sci compsci computer science coding"],
  ["Computing", "data structures cs comp sci compsci computer science"],
  ["Composition", "english writing rhetoric"],
  ["Marketing", "mktg mkt"],
]);

function words(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/&/g, " and ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

// Allow a single typo in a full subject word. Short abbreviations and
// course numbers stay literal so nearby courses don't get mixed together.
function closeWord(term: string, word: string) {
  if (
    term.slice(0, 2) !== word.slice(0, 2) ||
    term.length < 5 ||
    word.length < 5 ||
    Math.abs(term.length - word.length) > 1 ||
    !/^[a-z]+$/.test(term + word)
  )
    return false;
  const [short, long] =
    term.length <= word.length ? [term, word] : [word, term];
  let i = 0;
  while (i < short.length && short[i] === long[i]) i++;
  if (short.length !== long.length) return short.slice(i) === long.slice(i + 1);
  return (
    short.slice(i + 1) === long.slice(i + 1) ||
    (short[i] === long[i + 1] &&
      short[i + 1] === long[i] &&
      short.slice(i + 2) === long.slice(i + 2))
  );
}

export function searchDecks<
  T extends { title: string; id: string; subject?: string },
>(decks: T[], query: string) {
  const term = words(query).join(" ");
  const matches = decks.filter((d) =>
    matchesDeck(d.title, d.subject ?? d.id, query),
  );
  if (!term) return matches;
  // Keep the original order for ties, including aliases and typo matches.
  const rank = (d: T) => {
    const fields = [d.subject ?? d.id, d.title].map((value) =>
      words(value).join(" "),
    );
    if (fields.includes(term)) return 0;
    if (fields.some((field) => field.startsWith(term))) return 1;
    return 2;
  };
  return matches
    .map((deck) => ({ deck, priority: rank(deck) }))
    .sort((a, b) => a.priority - b.priority)
    .map(({ deck }) => deck);
}

export function matchesDeck(title: string, subject: string, query: string) {
  // Phone keyboards and pasted course catalogs can use full-width digits
  // and nonbreaking dashes. Normalize before checking numeric boundaries.
  query = query.normalize("NFKC").replace(/[\u2010-\u2013]/g, "-");
  title = title.normalize("NFKC");
  subject = subject.normalize("NFKC");
  if (
    !/\d/.test(query) &&
    (title + " " + subject).toLowerCase().includes(query.trim().toLowerCase())
  )
    return true;
  // Accept introductory course shorthand without discarding other course numbers.
  const normalized = query
    .trim()
    .replace(/^intro(?:duction)?(?:\s+to)?\s+/i, "");
  const terms = words(
    /\d/.test(title + " " + subject)
      ? normalized
      : normalized.replace(/([a-z])[- ]*101$/i, "$1"),
  );
  if (!terms.length) return !query.trim() || title.includes(query.trim());
  const fields = words([title, subject, aliases.get(subject)].join(" "));
  return terms.every((term) =>
    fields.some((word) =>
      term.length === 1 || /\d/.test(term)
        ? word === term
        : word.startsWith(term) || closeWord(term, word),
    ),
  );
}
