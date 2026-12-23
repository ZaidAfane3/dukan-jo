/* While a store is not live its design is the designer's draft: My themes saves and shows that one, not the starter
   design (review of PR #52, 23 Dec 2026) */
import { beforeEach, describe, expect, it, vi } from "vitest";

const kept = new Map<string, string>();
const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k), clear: () => kept.clear(), key: () => null, length: 0 } as Storage;
Object.assign(globalThis, { localStorage: store, sessionStorage: store });
const tour = vi.hoisted(() => ({ on: false }));
vi.mock("./demoSandbox", async (real) => ({ ...(await real<typeof import("./demoSandbox")>()), demoActive: () => tour.on }));
const t = await import("./themes");
const { defaultConfig } = await import("./storefront/config");

const own = (logo: string, extra: object[] = []) => ({
  ...defaultConfig,
  identity: { ...defaultConfig.identity, logo: { kind: "image", image: logo }, showLogo: true },
  sections: [...extra, { id: "faq-his", type: "faq", visible: true, settings: { title: { en: logo, ar: logo }, items: [] } }],
}) as unknown as typeof defaultConfig;
const draft = own("/media/draft.png");
const live = own("/media/live.png");
const put = (k: string, v: object) => kept.set(k, JSON.stringify(v));
const custom = () => t.loadThemeState().custom;
const titles = (c: { sections: { type: string; settings: unknown }[] }) => c.sections.map((s) => (s.type === "faq" ? (s.settings as { title: { en: string } }).title.en : s.type));
const logoOf = (c: typeof defaultConfig) => c.identity.logo.image;

beforeEach(() => {
  kept.clear();
  tour.on = false;
});

describe("a design kept in My themes", () => {
  it("before the store is live: the draft, which comes back whole after another theme", () => {
    put("seen-design-draft", { config: draft });
    expect(t.saveDesignAsTheme("Mine")).toBe("ok");
    expect(titles(custom()[0].look)).toEqual(["/media/draft.png"]);
    expect(t.applyTheme(t.madaTheme, "en")).toBe(true);
    expect(t.applyTheme(t.savedThemeInfo(custom()[0]), "en")).toBe(true);
    expect(titles(JSON.parse(kept.get("seen-design-draft")!).config)).toEqual(["/media/draft.png"]);
  });
  it("a live store, and the tour: the store's design, whatever the draft holds", () => {
    put("seen-design-draft", { config: draft });
    put("seen-storefront", live);
    t.saveDesignAsTheme("Live");
    expect(titles(custom()[0].look)).toEqual(["/media/live.png"]);
    tour.on = true;
    t.saveDesignAsTheme("Tour");
    expect(titles(custom()[1].look)).toEqual(["/media/live.png"]);
  });
  it("nothing made yet (signed out too): the starter design", () => {
    t.saveDesignAsTheme("Starter");
    expect(custom()[0].look.sections.map((s) => s.type)).toEqual(defaultConfig.sections.map((s) => s.type));
  });
  it("never holds a look of a paid theme he has not bought", () => {
    const pop = { id: "bn", type: "banners", visible: true, settings: { items: [{ variant: "card", image: "", title: { en: "a", ar: "a" }, text: { en: "", ar: "" }, button: { en: "", ar: "" }, link: "" }] } };
    const variant = () => (custom()[0].look.sections[0].settings as { items: { variant?: string }[] }).items[0].variant;
    put("seen-design-draft", { config: own("/media/draft.png", [pop]) });
    t.saveDesignAsTheme("Mine");
    expect(variant()).toBe("photo");
    put("seen-themes", { owned: [{ id: "lamma", at: 1, paid: 1 }], active: "", custom: [] });
    t.saveDesignAsTheme("Mine");
    expect(variant()).toBe("card");
  });
});

describe("a saved design's preview", () => {
  it("has the draft's logo before the store is live, and the store's once it is or in the tour", () => {
    put("seen-design-draft", { config: draft });
    t.saveDesignAsTheme("Mine");
    const shown = () => logoOf(t.savedThemeInfo(custom()[0]).build("en", { samples: false }));
    expect(shown()).toBe("/media/draft.png");
    expect(logoOf(t.onHisStore(custom()[0].look))).toBe("/media/draft.png");
    put("seen-storefront", live);
    expect(shown()).toBe("/media/live.png");
    tour.on = true;
    expect(shown()).toBe("/media/live.png");
  });
});
