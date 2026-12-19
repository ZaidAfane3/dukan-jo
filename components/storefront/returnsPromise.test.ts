import { describe, expect, it } from "vitest";
import { emptyForCustomers, perkHiddenBy, sellsOf, type Sells } from "./sections";
import type { SectionConfig } from "./config";
import { SETTING_DEFAULTS } from "../diwan/platformSettings";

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
