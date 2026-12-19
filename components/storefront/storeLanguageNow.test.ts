/* The store language picked in setup (components/Onboarding.tsx saveMyStoreLanguage), review of PR #47, 19 Dec 2026:
   on a live store it goes on the store's design and on the designer's draft he left, so the draft's Save does not put
   the old language back. */
import { beforeEach, describe, expect, it } from "vitest";

/* a stand-in for the browser's storage and window */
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

const { saveMyStoreLanguage } = await import("./storeLanguageNow");
const { defaultConfig } = await import("./config");
const read = (k: string) => JSON.parse(store.get(k) ?? "null") as Record<string, unknown> & { config?: { header?: Record<string, unknown> } };

beforeEach(() => store.clear());

describe("saveMyStoreLanguage", () => {
  it("a live store: the store's design and the draft he left both take the language; the draft keeps everything else", () => {
    store.set("seen-storefront", JSON.stringify(defaultConfig));
    const draftCfg = { ...defaultConfig, header: { ...defaultConfig.header, storeLanguage: "ar", showLanguage: false } };
    store.set("seen-design-draft", JSON.stringify({ config: draftCfg, identity: { name: "Mine" }, pageChanges: { put: [], gone: [] } }));
    expect(saveMyStoreLanguage("en")).toBe(true);
    expect((read("seen-storefront") as { header?: Record<string, unknown> }).header?.storeLanguage).toBe("en");
    const d = read("seen-design-draft");
    expect(d.config?.header?.storeLanguage).toBe("en");
    expect(d.config?.header?.showLanguage).toBe(false);
    expect(d.identity).toEqual({ name: "Mine" });
    expect(d.pageChanges).toEqual({ put: [], gone: [] });
  });
  it("a live store with no draft: none is made", () => {
    store.set("seen-storefront", JSON.stringify(defaultConfig));
    expect(saveMyStoreLanguage("both")).toBe(true);
    expect(store.has("seen-design-draft")).toBe(false);
  });
  it("a store not live yet: the language goes to the draft only", () => {
    expect(saveMyStoreLanguage("en")).toBe(true);
    expect(store.has("seen-storefront")).toBe(false);
    expect(read("seen-design-draft").config?.header?.storeLanguage).toBe("en");
  });
});
