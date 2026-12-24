/* The store language picked in setup (components/Onboarding.tsx saveMyStoreLanguage), review of PR #47, 19 Dec 2026:
   on a live store it goes on the store's design and on the designer's draft he left, so the draft's Save does not put
   the old language back. */
import { beforeEach, describe, expect, it } from "vitest";
import { guestStore } from "../guestFixture";

const store = new Map<string, string>();
const kept = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear(), key: () => null, length: 0 };
Object.assign(globalThis, { localStorage: kept, sessionStorage: { ...kept, getItem: () => null }, document: Object.assign(new EventTarget(), { visibilityState: "visible" }), window: Object.assign(new EventTarget(), { localStorage: kept, location: new URL("https://x.test/onboarding") }) });

const { saveMyStoreLanguage, myDesignLanguage } = await import("./storeLanguageNow");
const { pendingDraftLanguage } = await import("./storage");
const { defaultConfig } = await import("./config");
const { reload } = await import("../store/memory");
const KINDS = ["design", "draft", "themes", "pages", "setup"] as const;
/* as the browser has it, read by the page */
const has = async (o: Record<string, object> = {}) => {
  store.clear();
  Object.entries(o).forEach(([k, v]) => guestStore().set(k, JSON.stringify(v)));
  await reload(KINDS);
};
type Head = { header?: Record<string, unknown> };
const design = () => JSON.parse(guestStore().get("seen-storefront") ?? "null") as Head | null;
const draft = () => JSON.parse(guestStore().get("seen-design-draft") ?? "null") as { kept?: { config?: Head; setupWhatsapp?: string } | null; work?: { config?: Head } | null; language?: string | null } | null;
const said = (l: "ar" | "en" | "both") => saveMyStoreLanguage(l).then((r) => r.result);

beforeEach(() => has());

describe("saveMyStoreLanguage", () => {
  it("a live store: the store's design and the work he left both take the language; the work keeps everything else", async () => {
    await has({ "seen-storefront": defaultConfig, "seen-design-draft": { work: { config: { ...defaultConfig, header: { ...defaultConfig.header, storeLanguage: "ar", showLanguage: false } } } } });
    expect(await said("en")).toBe("ok");
    expect(design()?.header?.storeLanguage).toBe("en");
    expect(draft()?.work?.config?.header).toMatchObject({ storeLanguage: "en", showLanguage: false });
  });
  it("a live store with no work left: none is made", async () => {
    await has({ "seen-storefront": defaultConfig });
    expect(await said("both")).toBe("ok");
    expect(design()?.header?.storeLanguage).toBe("both");
    expect(draft()?.work ?? null).toBeNull();
  });
  /* review round 2 of PR #47: no whole design is made here before Diwan's starter template has come (a new device): the
     draft keeps the language alone, and the designer puts it on the design it makes (Designer.tsx initial) */
  it("a store not live yet with no design made: the draft keeps only the language", async () => {
    expect(await said("en")).toBe("ok");
    expect(design()).toBeNull();
    expect([draft()?.kept ?? null, draft()?.language]).toEqual([null, "en"]);
    expect([myDesignLanguage(), pendingDraftLanguage()]).toEqual(["en", "en"]);
  });
  it("a store not live yet with a design in its draft: the draft's design takes the language", async () => {
    await has({ "seen-design-draft": { kept: { config: defaultConfig, setupWhatsapp: "0790000001" } } });
    expect(await said("en")).toBe("ok");
    expect(draft()?.kept).toMatchObject({ config: { header: { storeLanguage: "en" } }, setupWhatsapp: "0790000001" });
    expect(pendingDraftLanguage()).toBeNull();
    expect(myDesignLanguage()).toBe("en");
  });
  it("unsaved work does not change the language", async () => {
    await has({ "seen-design-draft": { kept: { config: defaultConfig }, work: { config: { ...defaultConfig, header: { ...defaultConfig.header, storeLanguage: "both" } } } } });
    expect(myDesignLanguage()).toBe("ar");
  });
  it("a live store: a language left alone in an old draft does not count", async () => {
    await has({ "seen-storefront": defaultConfig, "seen-design-draft": { language: "en" } });
    expect(pendingDraftLanguage()).toBeNull();
    expect(myDesignLanguage()).toBe("ar");
  });
});
