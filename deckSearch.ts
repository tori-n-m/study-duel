const aliases = new Map([
  ["Anatomy & Physiology", "a&p anat physio"],
  ["American Government", "us govt political science poli sci polisci"],
  ["Financial Accounting", "acct accounting"],
  ["Statistics", "stats"],
  ["Economics", "econ microeconomics"],
  ["Macroeconomics", "macro econ"],
  ["Programming", "cs comp sci compsci computer science coding"],
  ["Computing", "cs comp sci compsci computer science"],
  ["Composition", "english writing"],
  ["Marketing", "mktg"],
]);

function words(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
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

export function matchesDeck(title: string, subject: string, query: string) {
  if (
    (title + " " + subject).toLowerCase().includes(query.trim().toLowerCase())
  )
    return true;
  // Accept introductory course shorthand without discarding other course numbers.
  const normalized = query
    .trim()
    .replace(/^intro(?:duction)?(?:\s+to)?\s+/i, "")
    .replace(/([a-z])[- ]*101$/i, "$1");
  const terms = words(normalized);
  if (!terms.length) return !query.trim() || title.includes(query.trim());
  const fields = words([title, subject, aliases.get(subject)].join(" "));
  return terms.every((term) =>
    fields.some((word) =>
      term.length === 1
        ? word === term
        : word.startsWith(term) || closeWord(term, word),
    ),
  );
}
