/* Edge cases of the input cleaners every form goes through (components/safe.ts, phone.ts, digits.ts, moneyText.ts):
   empty / missing / very long input, Arabic and Persian digits, Arabic text, emoji, invisible and direction marks,
   script-like input, odd numbers (zero, negative, huge, decimals) and invalid dates. */
import { describe, expect, it } from "vitest";
import { latin } from "./digits";
import { merchantMoney, moneyText, percentOf, roundFils } from "./moneyText";
import { anyPhone, isJordanMobile, jordanMobile, jordanNumber, savedMobile, typedAnyPhone, typedPhone } from "./phone";
import {
  cleanCount, cleanDate, cleanEmail, cleanFileName, cleanHandle, cleanLine, cleanLines, cleanMoney, cleanText, dashboardNext, emailOf, hasArabic,
  initialOf, isBlank, isNewSlug, isSlug, isWeakPassword, latinName, mayBeRude, normalizeHex, pageAccess, passwordProblem, safeColor, safeImage,
  safeStoredImage, safeUrl, slugProblem, typedSlug, visibleLength,
} from "./safe";

const NOTHING = [undefined, null, 0, 42, true, {}, [], () => "x"];

describe("text cleaners", () => {
  it("never crash on input that is not text, and give an empty result", () => {
    for (const v of NOTHING) {
      expect(cleanText(v)).toBe("");
      expect(cleanLine(v)).toBe("");
      expect(cleanLines(v)).toBe("");
      expect(cleanEmail(v)).toBe("");
      expect(emailOf(v)).toBe("");
      expect(safeUrl(v)).toBe("");
      expect(cleanHandle(v)).toBe("");
      expect(visibleLength(v)).toBe(0);
    }
  });

  it("cleanLine: trims, collapses spaces, drops angle brackets, control and direction-override characters", () => {
    expect(cleanLine("  Ahmad   Saleh  ")).toBe("Ahmad Saleh");
    expect(cleanLine("a\u202Eb\u200bc\u0000d")).toBe("abcd");
    expect(cleanLine("<script>alert(1)</script>")).toBe("scriptalert(1)/script");
    expect(cleanLine("\u200b \u200c ")).toBe("");
  });

  it("cleanLine keeps Arabic words and whole emoji (family emoji keeps its joiners)", () => {
    expect(cleanLine("متجر الورد 🌸")).toBe("متجر الورد 🌸");
    expect(cleanLine("👨‍👩‍👧 عائلة")).toBe("👨‍👩‍👧 عائلة");
  });

  it("cleanLine cuts very long input to its limit", () => {
    expect(cleanLine("a".repeat(100_000), 120)).toHaveLength(120);
    expect(cleanLine("ب".repeat(500), 40)).toHaveLength(40);
  });

  it("cleanLines keeps line breaks but at most one empty line between paragraphs", () => {
    expect(cleanLines("one\r\n\r\n\r\n\r\ntwo  \n  three")).toBe("one\n\ntwo\nthree");
  });

  it("visibleLength / isBlank: spaces and invisible marks don't count, emoji count once", () => {
    expect(isBlank("   \u200b\u200c\u200d ")).toBe(true);
    expect(visibleLength("🌸")).toBe(1);
    expect(visibleLength(" مرحبا ")).toBe(5);
  });

  it("initialOf: the first letter or emoji whole, never half of one", () => {
    expect(initialOf("🇯🇴 Jordan")).toBe("🇯🇴");
    expect(initialOf("ahmad")).toBe("A");
    expect(initialOf("أحمد")).toBe("أ");
    expect(initialOf("  ")).toBe("");
  });

  it("hasArabic and mayBeRude", () => {
    expect(hasArabic("Hello مرحبا")).toBe(true);
    expect(hasArabic("Hello")).toBe(false);
    expect(mayBeRude("bastard shop")).toBe(true);
    /* "بكس" (a pickup truck) is not the rude word inside it */
    expect(mayBeRude("بكس للبيع")).toBe(false);
    expect(mayBeRude("")).toBe(false);
  });

  it("cleanFileName drops the path and markup", () => {
    expect(cleanFileName("C:\\Users\\me\\<i>photo.png")).toBe("iphoto.png");
    expect(cleanFileName("../../etc/passwd")).toBe("passwd");
    expect(cleanFileName("")).toBe("file");
  });
});

describe("email", () => {
  it("emailOf: the address in lower case, or '' (never repaired)", () => {
    expect(emailOf("  Sara@Example.COM ")).toBe("sara@example.com");
    for (const bad of ["", "a@b", "a@@b.co", "<a>@b.co", "a\u200b@b.co", "x@y.c0", "a b@c.co", `${"a".repeat(65)}@b.co`, `a@${"b".repeat(250)}.co`]) expect(emailOf(bad), bad).toBe("");
  });
  it("cleanEmail removes markup before checking (the older, looser rule)", () => {
    expect(cleanEmail("<a>@b.co")).toBe("a@b.co");
    expect(cleanEmail("a@b")).toBe("");
  });
});

describe("links and colours", () => {
  it("safeUrl: only http(s), never javascript:, data:, credentials or a bare host", () => {
    for (const bad of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "java\tscript:alert(1)", "data:text/html,<script>", "file:///etc/passwd", "localhost:3000", "http://user:pass@shop.com", "   "]) {
      expect(safeUrl(bad), bad).toBe("");
    }
    expect(safeUrl("shop.com")).toBe("https://shop.com/");
    expect(safeUrl("//evil.com")).toBe("https://evil.com/");
    /* an Arabic domain is kept, in the form browsers use */
    expect(safeUrl("https://متجر.com")).toBe("https://xn--pgbep1f.com/");
  });

  it("safeColor / normalizeHex: only a colour code, so no CSS can be smuggled in", () => {
    expect(safeColor("#AE72FF")).toBe("#AE72FF");
    expect(safeColor("0af")).toBe("#00aaff");
    expect(safeColor("red; background:url(x)", "#000000")).toBe("#000000");
    expect(normalizeHex("#12345")).toBeNull();
    expect(normalizeHex(123456)).toBeNull();
  });

  it("safeImage / safeStoredImage: picture data or the site's own files only", () => {
    expect(safeImage("data:image/png;base64,AAAA")).toBe("data:image/png;base64,AAAA");
    expect(safeImage("data:image/svg+xml;base64,AAAA")).toBe("");
    expect(safeStoredImage("/demo/a.png")).toBe("/demo/a.png");
    for (const bad of ["//evil.com/a.png", "https://evil.com/a.png", "/demo/../../secret", "javascript:alert(1)"]) expect(safeStoredImage(bad), bad).toBe("");
  });
});

describe("numbers and dates", () => {
  it("cleanMoney: at most 3 decimals, never negative, never above the limit, never an exponent", () => {
    expect(cleanMoney("1.50")).toBe("1.5");
    expect(cleanMoney(" 0.005 ")).toBe("0.005");
    expect(cleanMoney(".5")).toBe("0.5");
    expect(cleanMoney(0)).toBe("0");
    for (const bad of ["", "-5", -5, "1e9", 1e21, "1.2.3", "0.0001", "abc", "١٠", NaN, Infinity, "1000001"]) expect(cleanMoney(bad), String(bad)).toBe("");
    expect(cleanMoney("1000000")).toBe("1000000");
  });

  it("cleanCount: whole numbers 0..max only", () => {
    expect(cleanCount("12")).toBe(12);
    expect(cleanCount(0)).toBe(0);
    for (const bad of ["-1", "1.5", "1e3", "", "abc", 2_000_000]) expect(cleanCount(bad), String(bad)).toBeNull();
  });

  it("cleanDate: only real yyyy-mm-dd days", () => {
    expect(cleanDate("2028-02-29")).toBe("2028-02-29");
    for (const bad of ["2026-02-29", "2026-02-30", "2026-13-01", "2026-2-3", "17/12/2026", "", "2026-12-17T00:00", null]) expect(cleanDate(bad), String(bad)).toBe("");
    expect(cleanDate("2026-12-17", "2027-01-01")).toBe("");
  });

  it("roundFils: half a fils goes up, both signs, no binary noise", () => {
    expect(roundFils(0.5025)).toBe(0.503);
    expect(roundFils(-0.5025)).toBe(-0.503);
    expect(roundFils(0.1 + 0.2)).toBe(0.3);
    expect(roundFils(-0.0004)).toBe(0);
    expect(Number.isNaN(roundFils(NaN))).toBe(true);
  });

  it("percentOf: 0 for negative / empty / not-a-number, exact fils otherwise", () => {
    expect(percentOf(-5, 10)).toBe(0);
    expect(percentOf(10, -5)).toBe(0);
    expect(percentOf(NaN, 10)).toBe(0);
    expect(percentOf(9.995, 10)).toBe(1);
    expect(percentOf(0.333, 50)).toBe(0.167);
    expect(percentOf(1_000_000, 33.333)).toBe(333_330);
  });

  it("moneyText: one way to write amounts (never NaN on screen)", () => {
    expect(moneyText(22)).toBe("22");
    expect(moneyText(18.5)).toBe("18.50");
    expect(moneyText(14.475)).toBe("14.475");
    expect(moneyText(1250.5)).toBe("1,250.50");
    expect(moneyText(NaN)).toBe("0");
    expect(moneyText(Infinity)).toBe("0");
    expect(moneyText(-3.2)).toBe("-3.20");
    expect(merchantMoney(22)).toBe("22.00");
  });

  it("latin: Arabic-Indic and Persian digits and the Arabic decimal / thousands signs", () => {
    expect(latin("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    expect(latin("۰۱۲۳۴۵۶۷۸۹")).toBe("0123456789");
    expect(latin("١٬٢٥٠٫٥")).toBe("1250.5");
    expect(latin("")).toBe("");
  });
});

describe("phone numbers", () => {
  it("jordanMobile reads a Jordan mobile however it is typed or pasted", () => {
    for (const v of ["0791234567", "791234567", "+962 79 123 4567", "00962791234567", "962791234567", "٠٧٩١٢٣٤٥٦٧", "۰۷۹۱۲۳۴۵۶۷", "\u200f0791234567\u200f", "\u2066079 123 4567\u2069", "07-9123-4567", "(079) 123 4567"]) {
      expect(jordanMobile(v), v).toBe("791234567");
    }
  });

  it("refuses what is not one: too short, too long, letters, a landline, empty", () => {
    for (const v of ["", "   ", "79123456", "07912345678", "0791234567 ext 5", "0612345678", "06 123 4567", "+1 555 123 4567", "07912345٦٧x", "🙂"]) {
      expect(jordanMobile(v), v).toBe("");
    }
    expect(isJordanMobile("0791234567")).toBe(true);
  });

  it("jordanNumber also takes landlines (06 123 4567)", () => {
    expect(jordanNumber("06 123 4567")).toBe("61234567");
    expect(jordanNumber("+962 6 1234567")).toBe("61234567");
    expect(jordanNumber("08 123 4567")).toBe("");
  });

  it("savedMobile: the one saved form +9627XXXXXXXX", () => {
    expect(savedMobile("٠٧٩١٢٣٤٥٦٧")).toBe("+962791234567");
    expect(savedMobile("123")).toBe("");
  });

  it("anyPhone: foreign numbers too, 7 to 15 digits, no letters", () => {
    expect(anyPhone("+1 (555) 123-4567")).toBe("+1 (555) 123-4567");
    expect(anyPhone("")).toBe("");
    expect(anyPhone("   ")).toBe("");
    for (const bad of ["123", "1234567890123456", "+44++123456789", "call me", "<script>", "1".repeat(100)]) expect(anyPhone(bad), bad).toBeNull();
  });

  it("reads a 0 kept after the country code, pasted or typed key by key, and never changes a local number", () => {
    /* what a +962 field ends up with when a text is pasted, and when it is typed one key at a time */
    const pasted = (s: string) => typedPhone(s);
    const typed = (s: string) => [...s].reduce((now, k) => typedPhone(now + k), "");
    const code = ["+962 079 123 4567", "+962 (0)79 123 4567", "+962 (0) 79 123 4567", "00962 079 123 4567", "00962 0 79 123 4567", "962 0791234567", "+962 79 123 4567", "9620791234567"];
    const local = ["0791234567", "791234567", "079 123 4567", "7 9 1 2 3 4 5 6 7", "0771234567", "0781234567"];
    for (const s of [...code, ...local]) {
      const want = s.includes("77") ? "771234567" : s.includes("78") ? "781234567" : "791234567";
      for (const way of [(x: string) => x, pasted, typed]) expect(jordanMobile(way(s)), s).toBe(want);
      expect(savedMobile(s), s).toBe(`+962${want}`);
    }
    for (const s of ["06 123 4567", "061234567", "+962 6 123 4567", "+962 06 123 4567", "+962 (0)6 123 4567", "00962 06 123 4567", "962 06 123 4567", "96261234567"])
      for (const way of [(x: string) => x, pasted, typed, typedAnyPhone]) expect(jordanNumber(way(s)), s).toBe("61234567");
    /* one digit short or over is still not a number, with the code or without */
    for (const s of ["962 079 123 456", "962 079 123 45678", "+962 00 79 123 4567", "96279123456", "962791234"]) expect(jordanNumber(s), s).toBe("");
  });

  it("typing filters keep digits only (and one leading +)", () => {
    expect(typedPhone("+962 ٧٩ abc 123")).toBe("962 79  123");
    expect(typedPhone("00791234567")).toBe("791234567");
    expect(typedAnyPhone("++1-555+0")).toBe("+15550");
    expect(typedAnyPhone("9".repeat(50))).toHaveLength(20);
  });
});

describe("passwords", () => {
  it("passwordProblem: short, long, blank, common", () => {
    expect(passwordProblem(undefined)).toBe("short");
    expect(passwordProblem("1234567")).toBe("short");
    expect(passwordProblem("x".repeat(129))).toBe("long");
    expect(passwordProblem("         ")).toBe("blank");
    for (const weak of ["Password123!", "p@ssw0rd", "12345678", "abcdefgh", "qwertyui", "aaaaaaaa", "Bastah2026", "abcabcabc"]) expect(passwordProblem(weak), weak).toBe("common");
    expect(passwordProblem("correct horse battery")).toBeNull();
    expect(passwordProblem("كلمة سر طويلة")).toBeNull();
    expect(passwordProblem("🔑🔑🦄🌙🌟🍀✨")).toBeNull();
  });
  it("isWeakPassword never crashes on odd text", () => {
    expect(() => isWeakPassword("\u0000".repeat(200))).not.toThrow();
  });
});

describe("store links (slugs)", () => {
  it("typedSlug keeps a-z, 0-9 and dashes, Arabic is dropped", () => {
    expect(typedSlug("My Shop!")).toBe("my-shop");
    expect(typedSlug("متجر")).toBe("");
    expect(typedSlug("a".repeat(100))).toHaveLength(30);
    expect(typedSlug(5)).toBe("");
  });
  it("latinName spells Arabic in Latin letters for a suggested link", () => {
    expect(latinName("متجر الورد")).toBe("mtjr alwrd");
    expect(latinName("٢٠٢٦")).toBe("2026");
  });
  it("slugProblem / isNewSlug: length, reserved, rude, look-alike and dashes", () => {
    expect(slugProblem("ab")).toBe("short");
    expect(slugProblem("a".repeat(31))).toBe("long");
    expect(slugProblem("admin")).toBe("reserved");
    expect(slugProblem("wallet")).toBe("reserved");
    expect(slugProblem("my-fuck-shop")).toBe("reserved");
    expect(slugProblem("secure-login")).toBe("reserved");
    expect(slugProblem("dukkan-team")).toBe("reserved");
    expect(slugProblem("-abc")).toBe("dash-end");
    expect(slugProblem("ab--cd")).toBe("double-dash");
    expect(slugProblem("glass")).toBeNull();
    expect(slugProblem("dukkan-ali")).toBeNull();
    expect(isNewSlug("ab--cd")).toBe(false);
    /* a store that already has a later-reserved name keeps it */
    expect(isSlug("wallet")).toBe(true);
    expect(isSlug("admin")).toBe(false);
  });
});

describe("who may open a page, and where sign-in sends back", () => {
  it("pageAccess: dashboard pages are merchant-only; staff previews; files are public", () => {
    expect(pageAccess("/dashboard", "")).toBe("merchant");
    expect(pageAccess("/products/12", "")).toBe("merchant");
    expect(pageAccess("/design", "?template=1")).toBe("staff");
    expect(pageAccess("/store", "?original=1")).toBe("staff");
    expect(pageAccess("/store", "?theme=lamma")).toBe("anyone");
    expect(pageAccess("/themes/lamma.w480.webp", "")).toBe("anyone");
    expect(pageAccess("/some-store", "")).toBe("anyone");
    expect(pageAccess("/", "")).toBe("anyone");
  });
  it("dashboardNext: only this site's dashboard pages (no open redirect)", () => {
    expect(dashboardNext("/dashboard")).toBe("/dashboard");
    expect(dashboardNext("/orders?id=5#top")).toBe("/orders?id=5#top");
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "/%2F%2Fevil.com", "/dashboard/../signup", "/products\u0000", "/diwan", "/some-store", "", null, undefined, `/${"a".repeat(3000)}`]) {
      expect(dashboardNext(bad), String(bad)).toBeNull();
    }
  });
});
