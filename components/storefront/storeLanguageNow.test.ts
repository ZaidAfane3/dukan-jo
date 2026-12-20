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

const { saveMyStoreLanguage, myDesignLanguage } = await import("./storeLanguageNow");
const { saveDesignDraft, pendingDraftLanguage } = await import("./storage");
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
  /* review round 2 of PR #47: no whole design is made here before Diwan's starter template has come (a new device): the
     draft keeps the language alone, and the designer puts it on the design it makes (Designer.tsx initial) */
  it("a store not live yet with no design made: the draft keeps only the language", () => {
    store.set("seen-design-draft", JSON.stringify({ identity: { name: "Mine" } }));
    expect(saveMyStoreLanguage("en")).toBe(true);
    expect(store.has("seen-storefront")).toBe(false);
    const d = read("seen-design-draft");
    expect(d.config).toBeUndefined();
    expect(d.language).toBe("en");
    expect(d.identity).toEqual({ name: "Mine" });
    expect(myDesignLanguage()).toBe("en");
    expect(pendingDraftLanguage()).toBe("en");
  });
  it("a store not live yet with a design in its draft: the draft's design takes the language", () => {
    store.set("seen-design-draft", JSON.stringify({ config: defaultConfig, identity: { name: "Mine" } }));
    expect(saveMyStoreLanguage("en")).toBe(true);
    expect(read("seen-design-draft").config?.header?.storeLanguage).toBe("en");
    expect(pendingDraftLanguage()).toBeNull();
  });
  it("a design put in a draft that kept only the language takes it, and the language alone goes", () => {
    expect(saveMyStoreLanguage("both")).toBe(true);
    expect(saveDesignDraft(defaultConfig)).toBe(true);
    const d = read("seen-design-draft");
    expect(d.config?.header?.storeLanguage).toBe("both");
    expect(d.language).toBeUndefined();
    expect(myDesignLanguage()).toBe("both");
  });
  it("a live store: a language left alone in an old draft does not count", () => {
    store.set("seen-storefront", JSON.stringify(defaultConfig));
    store.set("seen-design-draft", JSON.stringify({ language: "en" }));
    expect(pendingDraftLanguage()).toBeNull();
    expect(myDesignLanguage()).toBe("ar");
  });
});
