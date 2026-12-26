import { expect, it } from "vitest";
import { parseInvitation } from "./invitation";
it.each([
  "００１‑２３４",
  "٠٠١ ٢٣٤",
  "۰۰۱۲۳۴",
  "Game code: ００１–２３４",
  "/join?pin=001234 Game code: ٠٠١٢٣٤",
])("preserves leading zeros in %s", (raw) => {
  expect(parseInvitation(raw)).toMatchObject({
    code: "001234",
    conflict: false,
  });
});
it("recognizes shared friend codes and conflicting game codes", () => {
  expect(parseInvitation("Study Duel friend code: AB123456CD").friend).toBe(
    true,
  );
  expect(parseInvitation("/join?pin=123456 Game code: ۶۵۴۳۲۱").conflict).toBe(
    true,
  );
});
