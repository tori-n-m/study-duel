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
      term.length === 1 ? word === term : word.startsWith(term),
    ),
  );
}
