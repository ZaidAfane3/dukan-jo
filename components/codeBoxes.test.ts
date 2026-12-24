import { describe, expect, it } from "vitest";
import { codeDigits } from "./digits";
import { longCode, longReady } from "./LongCode";

describe("the code boxes take a code however it is typed or pasted", () => {
  it("6 digits, with spaces, dashes or Arabic digits around them", () => {
    for (const v of ["123456", " 123 456 ", "123-456", "123 - 456", " 1 2 3 4 5 6 ", "١٢٣٤٥٦", "1234567"]) expect(codeDigits(v)).toBe("123456");
    expect(codeDigits("12")).toBe("12");
  });
  it("a long code shows as in the email", () => {
    for (const v of ["ABCDE-FGHJK", "abcde-fghjk", " abcde - fghjk ", "abcde fghjk", "ABCDE--FGHJK", "abcde\u2013fghjk", "-abc de-fgh jk-", "ABCDEFGHJKL"]) {
      expect(longCode(v)).toBe("ABCDE-FGHJK");
      expect(longReady(longCode(v))).toBe(true);
    }
  });
  it("typing one letter at a time, with or without the dash", () => {
    for (const whole of ["abcde-fghjk", "abcdefghjk"]) expect([...whole].reduce((box, c) => longCode(box + c), "")).toBe("ABCDE-FGHJK");
    expect(longCode("ABCDE-")).toBe("ABCDE-");
  });
  it("6 digits still fit the long box", () => {
    expect(longCode(" 123 456 ")).toBe("123456");
    expect(longReady("123456")).toBe(true);
    expect(longReady("ABCDE")).toBe(false);
  });
});
