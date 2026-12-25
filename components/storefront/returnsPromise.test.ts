import { describe, expect, it } from "vitest";
import { emptyForCustomers, perkHiddenBy, sellsOf, type Sells } from "./sections";
import { samplePageId, type SectionConfig } from "./config";
import { pagesForShow, SETTING_DEFAULTS, starterLegalPages } from "../diwan/platformSettings";
import { returnDaysOf, returnsLine, returnsText, returnsTitle, returnsWords, withinDays } from "../returnsPromise";
import { invoiceWords } from "../ordersContent";
import { defaultTheme, themes } from "../themes";
import { buildStoreData } from "./useStoreData";
import type { PublicStoreOpen } from "../publicStore";

/* The store's returns promise («إرجاع سهل» / "Easy returns") follows its return policy (pages test 18 Dec 2026): shown
   only while customers can open a return policy, and the designer says why it is hidden */
const easy = { icon: "returns", title: { en: "Easy returns", ar: "إرجاع سهل" }, desc: { en: "Within 7 days", ar: "خلال 7 أيام" } };
const worded = { icon: "gift", title: { en: "", ar: "استبدال مجاني" }, desc: { en: "", ar: "خلال 14 يومًا" } };
const fast = { icon: "truck", title: { en: "Fast delivery", ar: "توصيل سريع" }, desc: { en: "Amman", ar: "عمّان" } };
const sells = (returns: number | null, delivers = true): Sells => ({ pays: ["cash"], delivers, returns });
const perks = (items: unknown[]): SectionConfig => ({ id: "perks", type: "perks", visible: true, settings: { items } }) as unknown as SectionConfig;
const data = { products: [], categories: [], catList: [], isDemo: false, ratings: undefined };

describe("returns promise", () => {
  it("is hidden with no return policy customers can open, and says why in the designer", () => {
    expect(perkHiddenBy(easy, "ar", sells(null))).toBe("returns");
    expect(perkHiddenBy(worded, "ar", sells(null))).toBe("returns");
    expect(perkHiddenBy(easy, "ar", sells(1))).toBeNull();
    expect(perkHiddenBy(fast, "en", sells(null))).toBeNull();
  });
  it("a delivery promise from a store that does not deliver still says delivery", () => {
    expect(perkHiddenBy(fast, "en", sells(null, false))).toBe("delivery");
  });
  it("a perks block with only the returns promise is empty for customers without the policy", () => {
    expect(emptyForCustomers(perks([easy]), data, "ar", sells(null), "")).toBe(true);
    expect(emptyForCustomers(perks([easy]), data, "ar", sells(3), "")).toBe(false);
  });
  it("a store whose pages are not known keeps the promise (returns left out)", () => {
    expect(perkHiddenBy(easy, "ar", { pays: ["cash"], delivers: true })).toBeNull();
  });
  it("sellsOf finds the published return policy among the store's pages", () => {
    const platform = SETTING_DEFAULTS;
    const page = (id: number, legal?: "returns" | "terms") => ({ id, title: "x", content: "y", sections: [], ...(legal ? { legal } : {}) });
    expect(sellsOf(platform, { shipMode: null, ownFee: null, pages: [page(2, "terms"), page(1, "returns")] }).returns).toBe(1);
    expect(sellsOf(platform, { shipMode: null, ownFee: null, pages: [page(2, "terms")] }).returns).toBeNull();
  });
});

/* the days a store takes returns for, in everything Bastah wrote (components/returnsPromise.ts) */
describe("the days promised are the store's own", () => {
  const free = { icon: "returns", title: { en: "Free returns", ar: "إرجاع مجاني" }, desc: { en: "Within 14 days", ar: "خلال ١٤ يوماً" } };
  it("counts in both languages", () => {
    expect([1, 2, 3, 10, 11, 14, 30, 60].map((n) => withinDays(n, "ar"))).toEqual(["خلال يوم واحد", "خلال يومين", "خلال 3 أيام", "خلال 10 أيام", "خلال 11 يومًا", "خلال 14 يومًا", "خلال 30 يومًا", "خلال 60 يومًا"]);
    expect([1, 2, 30].map((n) => withinDays(n, "en"))).toEqual(["within 1 day", "within 2 days", "within 30 days"]);
  });
  it("no days when returns are off or customers can't ask", () => {
    expect(returnDaysOf({ on: true, ask: true, days: 5 })).toBe(5);
    expect(returnDaysOf({ on: false, ask: true, days: 5 })).toBeNull();
    expect(returnDaysOf({ on: true, ask: false, days: 5 })).toBeNull();
  });
  it("a saved stock box follows them, never promises a free return, and goes when customers can't ask", () => {
    for (const p of [easy, free]) {
      expect([returnsTitle(p, "en"), returnsLine(p, "en", 3)]).toEqual(["Easy returns", "Within 3 days"]);
      expect([returnsTitle(p, "ar"), returnsLine(p, "ar", 2)]).toEqual(["إرجاع سهل", "خلال يومين"]);
      expect(perkHiddenBy(p, "ar", { ...sells(1), returnDays: null })).toBe("asks");
      expect(emptyForCustomers(perks([p]), data, "en", { ...sells(1), returnDays: null }, "")).toBe(true);
      expect(perkHiddenBy(p, "ar", { ...sells(1), returnDays: 30 })).toBeNull();
    }
  });
  it("his own words stay", () => {
    const own = { icon: "returns", title: { en: "Free returns", ar: "إرجاع مجاني" }, desc: { en: "Within 20 days, in our shop", ar: "خلال 20 يومًا في محلنا" } };
    for (const days of [3, null]) {
      expect([returnsTitle(own, "en"), returnsLine(own, "en", days)]).toEqual(["Free returns", "Within 20 days, in our shop"]);
      expect(returnsLine(worded, "ar", days)).toBe("خلال 14 يومًا");
      expect(returnsWords("Returns in our shop within 14 days", "en", days)).toBe("Returns in our shop within 14 days");
    }
  });
  it("the bar and the words strip, an older message holding two too", () => {
    expect(returnsWords("Returns within 14 days", "en", 1)).toBe("Returns within 1 day");
    expect(returnsWords("إرجاع خلال ١٤ يوماً", "ar", 7)).toBe("إرجاع خلال 7 أيام");
    expect(returnsWords("Free shipping on orders over 30 JOD · Returns within 14 days", "en", null)).toBe("Free shipping on orders over 30 JOD");
    expect(returnsWords("شحن مجاني · إرجاع خلال ١٤ يوماً", "ar", 2)).toBe("شحن مجاني · إرجاع خلال يومين");
    expect(returnsWords("إرجاع سهل", "ar", null)).toBe("");
    expect(returnsWords("Easy returns", "en", 3)).toBe("Easy returns");
  });
  it("the automatic policy and the invoice's sample", () => {
    const t = SETTING_DEFAULTS.store_legal_templates;
    const page = (auto: boolean, content = { en: "", ar: "" }) => ({ ...starterLegalPages(t)[0], auto, content });
    const show = (p: ReturnType<typeof page>, days: number | null) => pagesForShow([p], t, SETTING_DEFAULTS.info_pages, days)[0].content;
    expect(show(page(true), 14).en).toBe(t.returns.body.en.replace("7 days", "14 days"));
    expect(show(page(true), 2).ar).toBe(t.returns.body.ar.replace("7 أيام", "يومين"));
    expect(show(page(true), null).en).not.toMatch(/within|days/);
    expect(show(page(true), null).en).toContain("To start a return");
    expect(show(page(true), null).ar).not.toContain("خلال");
    /* the copy an older store was given, and his own page */
    expect(show(page(false, { ...t.returns.body }), 3).en).toContain("within 3 days");
    expect(show(page(false, { en: "Returns within 7 days", ar: "إرجاع خلال 7 أيام" }), 3)).toEqual({ en: "Returns within 7 days", ar: "إرجاع خلال 7 أيام" });
    expect(returnsText(invoiceWords.en.returnsText, "en", 1)).toContain("within 1 day of");
    expect(returnsText(invoiceWords.ar.returnsText, "ar", 30)).toContain("خلال 30 يومًا");
    expect(returnsText(invoiceWords.ar.returnsText, "ar", null)).toBe("");
    /* money and working days are not the period */
    expect(returnsText("Return it to us. We refund within 3 days.", "en", 9)).toBe("Return it to us. We refund within 3 days.");
    expect(returnsText("نرد على طلب الإرجاع خلال 3 أيام عمل", "ar", 9)).toBe("نرد على طلب الإرجاع خلال 3 أيام عمل");
  });
  it("the public store: the server's days, and none when it sent none", () => {
    const store = (x: object) => ({ status: "open", setup: { name: "S" }, products: [], pages: undefined, ...x }) as unknown as PublicStoreOpen;
    const t = SETTING_DEFAULTS.store_legal_templates;
    const at = (x: object) => buildStoreData("en", false, store(x), t);
    expect(at({ returns: true, returnDays: 5 }).returnDays).toBe(5);
    expect(at({ returns: true, returnDays: 5 }).pages[0].content).toContain("within 5 days");
    expect(at({}).returnDays).toBeNull();
    expect(at({}).pages[0].content).not.toContain("within 7 days");
  });
  it("no theme promises a free return or days the rule does not know", () => {
    /* what a merchant gets with it: a theme's sample pages and the words of its made-up store are never put in his */
    for (const th of [defaultTheme, ...themes])
      for (const samples of [false]) {
        const pages = (th.pages?.() ?? []).filter((p) => !samplePageId(p.id));
        const c = th.build("en", { samples });
        const seen: string[] = [];
        for (const lang of ["en", "ar"] as const) {
          for (const m of c.announcement.messages) seen.push(returnsWords(m.text[lang] ?? "", lang, 3));
          for (const s of [...c.sections, ...pages.flatMap((p) => p.sections ?? [])]) {
            if (s.type === "perks") for (const p of s.settings.items) seen.push(`${returnsTitle(p, lang)} ${returnsLine(p, lang, 3)}`);
            if (s.type === "ribbon") for (const w of s.settings.items) seen.push(returnsWords(w[lang] ?? "", lang, 3));
            if (s.type === "text") seen.push(s.settings.body?.[lang] ?? "");
          }
          for (const p of pages) seen.push(p.content[lang] ?? "");
        }
        for (const w of seen.filter((x) => /return|exchang|إرجاع|استبدال|تبديل/i.test(x))) expect(w).not.toMatch(/free|مجاني|\b(7|14) days|١٤|(7|14) (أيام|يوم)/i);
      }
  });
});
