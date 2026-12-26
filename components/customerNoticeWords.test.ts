/* The word buttons of "Customer notifications": where the word lands (components/orderNoticeRules.ts withWord) */
import { describe, expect, it } from "vitest";
import { NOTICE_DEFAULTS, NOTICE_STEPS, NOTICE_TOKENS, withWord } from "./orderNoticeRules";

describe("a word button", () => {
  it("in an empty box adds the word after the ready text, never stuck to its start", () => {
    for (const step of NOTICE_STEPS)
      for (const l of ["ar", "en"] as const)
        for (const f of ["subject", "body"] as const) {
          const ready = NOTICE_DEFAULTS[step][l][f];
          const r = withWord("", ready, 0, NOTICE_TOKENS.name[l]);
          expect(r.text).toBe(`${ready.trimEnd()} ${NOTICE_TOKENS.name[l]}`);
          expect(r.at).toBe(r.text.length);
        }
  });
  it("in his own text goes at the cursor, and the next word after it", () => {
    const one = withWord("Hi , ready", "x", 3, "{name}");
    expect(one).toEqual({ text: "Hi {name}, ready", at: 9 });
    expect(withWord(one.text, "x", one.at, "{order}").text).toBe("Hi {name}{order}, ready");
    expect(withWord("Hi", "x", 99, "{name}").text).toBe("Hi{name}");
  });
});
