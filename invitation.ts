// Normalize common phone keyboard digits and separators without removing
// unrelated text or mixing game codes from different invitations.
function normalizeDigits(raw: string) {
  return (
    raw
      .normalize("NFC")
      // Chat apps can wrap digits in direction marks or insert invisible breaks.
      // Keep explicit directional overrides invalid to avoid reversing a code.
      .replace(/[\u061c\u200b\u200e\u200f\u2060\u2066-\u2069\ufeff]/g, "")
      .replace(/\p{Decimal_Number}/gu, (digit) => {
        if (digit <= "9") return digit;
        // Unicode decimal digits come in ordered sets of ten. Several sets
        // can be adjacent, including the mathematical digits outside the BMP.
        const point = digit.codePointAt(0)!;
        let start = point;
        while (/\p{Decimal_Number}/u.test(String.fromCodePoint(start - 1)))
          start--;
        return String((point - start) % 10);
      })
      .replace(/[\u00a0\u2007\u202f]/g, " ")
      .replace(/[\u2010-\u2014]/g, "-")
  );
}

function hexCodeInput(raw: string, label: RegExp) {
  return normalizeDigits(raw)
    .trim()
    .replace(label, "")
    .replace(/^(`|\*\*)([^*`]+)\1$/, "$2")
    .replace(/[Ａ-Ｆａ-ｆ]/g, (letter) =>
      String.fromCharCode(letter.charCodeAt(0) - 0xfee0),
    )
    .toUpperCase()
    .replace(/[\s-]/g, "");
}

export function classCodeInput(raw: string) {
  return hexCodeInput(
    raw,
    /^(?:study duel\s*[-·:]?\s*)?class code\s*[:：]?\s*/i,
  );
}

export function looksLikeClassCode(raw: string) {
  return /^[A-F0-9]{12}$/.test(classCodeInput(raw));
}

export function friendCodeInput(raw: string) {
  return hexCodeInput(
    raw,
    /^(?:study duel\s*[-·:]?\s*)?(?:your\s+)?friend code\s*[:：]?\s*/i,
  ).slice(0, 40);
}

export function linkInvitation(search: string) {
  const values: string[] = [];
  new URLSearchParams(search).forEach((value, key) => {
    if (key.toLowerCase() === "pin") values.push(value);
  });
  const codes = new Set(
    values.map((value) => normalizeDigits(value).replace(/[\s-]/g, "")),
  );
  const code = values.length ? [...codes][0] : "";
  if (codes.size > 1)
    return {
      code: "",
      error:
        "This link contains different game codes. Enter one code at a time.",
    };
  if (values.length && !/^\d{6}$/.test(code))
    return {
      code: "",
      error: "This link has an invalid game code. Enter six digits.",
    };
  return { code, error: "" };
}

export function parseInvitation(raw: string) {
  // Chat clients can preserve Markdown around a copied join link or PIN.
  const text = normalizeDigits(raw)
    .replace(
      /(^|[\s(])(`|\*\*)((?:https?:\/\/[^\s/]+)?\/join\?[^\s`*]+)\2(?=$|[\s.,!?)])/gi,
      "$1$3",
    )
    .replace(/(^|[\s:：#])(`|\*\*)(\d{3}[ -]?\d{3})\2(?=$|[\s.,!?)])/g, "$1$3");
  const codes = new Set(
    Array.from(
      text.matchAll(
        /\bgame[ \t]+(?:code|pin)\b\*{0,2}\s*(?:is\b\s*)?(?:[:：#-]\s*)?(?:\*{1,2}\s*)?(\d{3}[ -]?\d{3})(?![\w-]|[ \t]+\d)/gi,
      ),
      (match) => match[1].replace(/[ -]/g, ""),
    ),
  );
  // Decode query keys and values separately. Encoded delimiters in unrelated URL fields
  // must never turn into extra game codes.
  for (const match of text.matchAll(
    /[?&]([^\s?&#=]+)=(\d{3} \d{3}(?![\w-])|[^\s&#]*)/gi,
  )) {
    const value = match[2].replace(/[.,!?)\]>]+$/, "");
    const parsed = linkInvitation(match[1] + "=" + value);
    if (parsed.error) return { code: "", conflict: false, friend: false };
    if (parsed.code) codes.add(parsed.code);
  }
  // Forwarded invites sometimes have a separately pasted PIN on its own line.
  // Never silently prefer a link over a conflicting standalone PIN.
  if (/[\r\n\u2028\u2029]/.test(text)) {
    const lines = text
      .split(/[\r\n\u2028\u2029]+/)
      .map((line) => line.trim())
      .filter(Boolean);
    const pins = lines.filter((line) => /^\d{3}[ -]?\d{3}$/.test(line));
    // Without an invitation label, only accept a list made entirely of PINs.
    if (codes.size || pins.length === lines.length)
      for (const pin of pins) codes.add(pin.replace(/[ -]/g, ""));
  }
  const digits = text.replace(/[\s-]/g, "");
  return {
    code: codes.size === 1 ? [...codes][0] : digits,
    conflict: codes.size > 1,
    friend: /^[A-F0-9]{10}$/.test(friendCodeInput(text)),
  };
}

export function phoneRules(duel: boolean) {
  return duel
    ? "1 vs 1 · 15 seconds per question. Most correct answers after seven questions wins."
    : "2–16 players · 15 seconds per question. Three lives. A miss or timeout costs a life. Up to seven questions.";
}
