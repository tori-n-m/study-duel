import { expect, it } from "vitest";
import {
  classCodeInput,
  looksLikeClassCode,
  friendCodeInput,
  linkInvitation,
  parseInvitation,
} from "./invitation";
it.each([
  "００１‑２３４",
  "**００１‑２３４**",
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
it("checks forwarded links against codes on separate lines", () => {
  expect(parseInvitation("001234\n\n００１-２３４").code).toBe("001234");
  expect(parseInvitation("001234\r999999").conflict).toBe(true);
  expect(parseInvitation("001234\u2028/join?pin=999999").conflict).toBe(true);
  expect(parseInvitation("Friend code:\n001234").code).not.toMatch(/^\d{6}$/);
  expect(parseInvitation("**001234**\r\n/join?pin=999999").conflict).toBe(true);
  expect(parseInvitation("Game code: 001234\n٠٠١ ٢٣٤")).toMatchObject({
    code: "001234",
    conflict: false,
  });
  expect(parseInvitation("Game code: 001234\n999-999").conflict).toBe(true);
});
it("recognizes shared friend codes and conflicting game codes", () => {
  expect(parseInvitation("Study Duel friend code: AB123456CD").friend).toBe(
    true,
  );
  expect(parseInvitation("/join?pin=123456 Game code: ۶۵۴۳۲۱").conflict).toBe(
    true,
  );
});

it("handles encoded and repeated link codes without picking an ambiguous lobby", () => {
  expect(linkInvitation("?pin=００１%20234&pin=001234").code).toBe("001234");
  expect(linkInvitation("?pin=001234&pin=009999").code).toBe("");
  expect(linkInvitation("?pin=1234567").error).toContain("invalid");
  expect(linkInvitation("?source=invite")).toEqual({ code: "", error: "" });
});

it.each([
  "/join?pin=001%20234&source=chat",
  "/join?pin=001+234#play",
  "(/join?pin=%30%30%31%32%33%34)",
  "/join?pin=001 234",
  "/join?pin=001234&note=%26pin%3D999999",
  "Join: `https://example.test/join?pin=001234`",
  "**/join?pin=001234**",
])("reads pasted invitation values in %s", (raw) => {
  expect(parseInvitation(raw).code).toBe("001234");
});
it("rejects conflicting or malformed encoded pins alongside a valid code", () => {
  expect(parseInvitation("`/join?pin=001234` Game code: 999999").conflict).toBe(
    true,
  );
  expect(parseInvitation("`/join?pin=0012345`").code).toBe("");
  expect(parseInvitation("/join?pin=001%20234&pin=123456").conflict).toBe(true);
  expect(parseInvitation("Game code: 123456 /join?pin=123456%37").code).toBe(
    "",
  );
});

it.each([
  "Your game code is 001234.",
  "Game PIN #001-234",
  "Game code 001 234",
  "**Game code:** 001234",
  "Game code: **001234**",
  "Game code – ٠٠١٢٣٤",
  "Game code — `٠٠١٢٣٤`",
  "Game PIN: `001 234`.",
  "Game code:`001-234`",
])("recognizes chat invitation %s and rejects mismatched links", (text) => {
  expect(parseInvitation(text).code).toBe("001234");
  expect(parseInvitation(text + " /join?pin=999999").conflict).toBe(true);
});
it.each([
  "Game PIN 0012345",
  "Game code: 001 234 5",
  "Game code: `0012345`",
  "Game code: 001234 999999",
  "game code 001234ABC",
  "PIN 001234",
  "Friend code 001234",
  "game codeword 001234",
])("does not extract an unrelated code from %s", (text) => {
  expect(parseInvitation(text).code).not.toMatch(/^\d{6}$/);
});

it.each([
  "Study Duel · Friend code： Ａｂ１２３‑４５６ＣＤ",
  "Your friend code: ab١٢٣–٤٥٦cd",
  "ab123 456cd",
  "Friend code: `ab123 456cd`",
  "**AB123456CD**",
])("recognizes a mobile friend code in %s", (raw) => {
  expect(friendCodeInput(raw)).toBe("AB123456CD");
  expect(parseInvitation(raw).friend).toBe(true);
});
it("keeps conflicting friend codes invalid", () => {
  expect(parseInvitation("`AB123456CD` `AB987654CD`").friend).toBe(false);
  expect(friendCodeInput("AB123456CD AB987654CD")).not.toMatch(
    /^[A-F0-9]{10}$/,
  );
});
it("accepts a single formatted class code and rejects mixed or broken wrappers", () => {
  expect(classCodeInput("Class code: **００１２３４-ＡＢＣＤＥＦ**")).toBe(
    "001234ABCDEF",
  );
  expect(looksLikeClassCode("`001234ABCDEF`")).toBe(true);
  expect(looksLikeClassCode("`001234ABCDEF**")).toBe(false);
  expect(looksLikeClassCode("`001234` `ABCDEF`")).toBe(false);
});

it.each(["००१२३४", "০০১২৩৪", "๐๐๑๒๓๔", "𝟢𝟢𝟣𝟤𝟥𝟦"])(
  "normalizes mobile decimal digits across join and friend flows in %s",
  (digits) => {
    expect(parseInvitation("Game code： " + digits).code).toBe("001234");
    expect(
      linkInvitation("?pin=" + encodeURIComponent(digits) + "&pin=001234").code,
    ).toBe("001234");
    expect(friendCodeInput("AB" + digits + "CD")).toBe("AB001234CD");
    expect(
      parseInvitation("Game code: " + digits + " /join?pin=999999").conflict,
    ).toBe(true);
  },
);
it("does not treat superscripts or circled numbers as decimal game codes", () => {
  expect(linkInvitation("?pin=①②③④⑤⑥").error).toContain("invalid");
  expect(parseInvitation("Game code: ¹²³⁴⁵⁶").code).not.toMatch(/^[0-9]{6}$/);
});

it.each(["PIN", "Pin", "%70in", "%50%49%4E"])(
  "handles %s consistently for tapped and pasted invitations",
  (key) => {
    const query = "?source=chat&" + key + "=001234";
    expect(linkInvitation(query).code).toBe("001234");
    expect(parseInvitation("/join" + query).code).toBe("001234");
    expect(linkInvitation(query + "&pin=999999").code).toBe("");
    expect(parseInvitation("/join" + query + "&pin=999999").conflict).toBe(
      true,
    );
  },
);
it("ignores encoded pin text inside another parameter name", () => {
  expect(parseInvitation("/join?note%26pin=999999&pin=001234").code).toBe(
    "001234",
  );
});

it.each([
  "\u061c٠٠١\u200f٢٣٤",
  "\u2066001\u2069\u200e234",
  "00\u200b12\u206034\ufeff",
])(
  "accepts mobile chat formatting in pasted codes and encoded links (%j)",
  (digits) => {
    const message = "Game code: " + digits;
    expect(parseInvitation(message).code).toBe("001234");
    expect(linkInvitation("?pin=" + encodeURIComponent(digits))).toEqual({
      code: "001234",
      error: "",
    });
    expect(friendCodeInput("AB" + digits + "CD")).toBe("AB001234CD");
    expect(parseInvitation(message + " /join?pin=123456").conflict).toBe(true);
  },
);
it("rejects reordered digits and extra digits hidden behind invisible breaks", () => {
  for (const digits of ["001\u202e234\u202c", "001234\u200b5"]) {
    expect(parseInvitation("Game code: " + digits).code).not.toMatch(/^\d{6}$/);
    expect(
      linkInvitation("?pin=" + encodeURIComponent(digits)).error,
    ).toContain("invalid");
  }
});
