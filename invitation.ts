// Normalize common phone keyboard digits and separators without removing
// unrelated text or mixing game codes from different invitations.
export function parseInvitation(raw: string) {
  const text = raw
    .normalize("NFC")
    .replace(/[０-９٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) % 16))
    .replace(/[\u00a0\u2007\u202f]/g, " ")
    .replace(/[\u2010-\u2013]/g, "-");
  const codes = new Set(
    Array.from(
      text.matchAll(
        /(?:\bgame code\s*:\s*|[?&]pin=)(\d{3}[ -]?\d{3})(?![\w-])/gi,
      ),
      (match) => match[1].replace(/[ -]/g, ""),
    ),
  );
  const digits = text.replace(/[\s-]/g, "");
  return {
    code: codes.size === 1 ? [...codes][0] : digits,
    conflict: codes.size > 1,
    friend: /^(?:(?:studyduel[·:]?)?(?:your)?friendcode:?)?[a-f0-9]{10}$/i.test(
      digits,
    ),
  };
}
