/* Review round 2 of PR #47 (19 Dec 2026): the designer's panels read his store's pages in the dashboard's language, so an
   English-only store edited in the Arabic designer lost its return policy (English title only) and the designer said
   the returns promise was hidden while his customers saw it. His pages are read in the language the store is shown in
   (useStoreData StoreShownIn). */
import { beforeEach, describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  },
  window: { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} },
});

const { putSlot } = await import("../store/now");
const { buildStoreData } = await import("./useStoreData");
const { sellsOf } = await import("./sections");
const { SETTING_DEFAULTS } = await import("../diwan/platformSettings");

const returnsEnOnly = { id: 1, type: 1, created: 1, legal: "returns", published: true, footer: true, title: { en: "Returns", ar: "" }, content: { en: "Within 7 days", ar: "" }, sections: [] };

beforeEach(() => {
  store.clear();
  putSlot("pages", { state: "ready", value: { list: [returnsEnOnly], saved: true } as never });
});

describe("his pages in the language his store is shown in", () => {
  it("an English store read by the Arabic designer: its English-only return policy is there, so the promise stays", () => {
    const d = buildStoreData("ar", false, null, undefined, "en");
    expect(d.pages.map((p) => p.id)).toEqual([1]);
    expect(sellsOf(SETTING_DEFAULTS, d).returns).toBe(1);
  });
  it("the same page in a store shown in Arabic is not there (no Arabic title)", () => {
    const d = buildStoreData("ar", false);
    expect(d.pages).toEqual([]);
    expect(sellsOf(SETTING_DEFAULTS, d).returns).toBeNull();
  });
});
