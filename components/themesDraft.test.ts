/* While a store is not live its design is the designer's draft: My themes saves and shows that one, not the starter
   design (review of PR #52, 23 Dec 2026) */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { guestStore } from "./guestFixture";

const kept = new Map<string, string>();
const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k), clear: () => kept.clear(), key: () => null, length: 0 } as Storage;
Object.assign(globalThis, { localStorage: store, sessionStorage: store, document: Object.assign(new EventTarget(), { visibilityState: "visible" }), window: Object.assign(new EventTarget(), { localStorage: store, sessionStorage: store, location: new URL("https://x.test/themes") }) });
const tour = vi.hoisted(() => ({ on: false }));
vi.mock("./demoSandbox", async (real) => ({ ...(await real<typeof import("./demoSandbox")>()), demoActive: () => tour.on }));
const t = await import("./themes");
const { reload } = await import("./store/memory");
const { defaultConfig } = await import("./storefront/config");

const own = (logo: string, extra: object[] = []) => ({
  ...defaultConfig,
  identity: { ...defaultConfig.identity, logo: { kind: "image", image: logo }, showLogo: true },
  sections: [...extra, { id: "faq-his", type: "faq", visible: true, settings: { title: { en: logo, ar: logo }, items: [] } }],
}) as unknown as typeof defaultConfig;
const draft = own("/media/draft.png");
const live = own("/media/live.png");
/* put in the browser, and read again by the page */
const put = async (k: string, v: object) => {
  guestStore().set(k, JSON.stringify(v));
  await reload(["themes", "design", "draft", "pages", "setup"]);
};
const save = async (name: string) => {
  const id = t.newThemeId();
  expect(await t.saveDesignAsTheme(id, name)).toMatchObject({ result: "ok" });
  return t.loadThemeState().custom.find((c) => c.id === id)!;
};
const custom = () => t.loadThemeState().custom;
const titles = (c: { sections: { type: string; settings: unknown }[] }) => c.sections.map((s) => (s.type === "faq" ? (s.settings as { title: { en: string } }).title.en : s.type));
const logoOf = (c: typeof defaultConfig) => c.identity.logo.image;

beforeEach(async () => {
  kept.clear();
  tour.on = false;
  await reload(["themes", "design", "draft", "pages", "setup"]);
});

describe("a design kept in My themes", () => {
  it("before the store is live: the draft, which comes back whole after another theme", async () => {
    await put("seen-design-draft", { kept: { config: draft } });
    const mine = await save("Mine");
    expect(titles(mine.look)).toEqual(["/media/draft.png"]);
    expect(await t.applyTheme(t.madaTheme, "en")).toMatchObject({ result: "ok" });
    expect(await t.applyTheme(t.savedThemeInfo(mine), "en")).toMatchObject({ result: "ok" });
    expect(titles(JSON.parse(guestStore().get("seen-design-draft")!).kept.config)).toEqual(["/media/draft.png"]);
  });
  it("a live store, and the tour: the store's design, whatever the draft holds", async () => {
    await put("seen-design-draft", { kept: { config: draft } });
    await put("seen-storefront", live);
    expect(titles((await save("Live")).look)).toEqual(["/media/live.png"]);
    tour.on = true;
    expect(titles((await save("Tour")).look)).toEqual(["/media/live.png"]);
  });
  it("nothing made yet (signed out too): the starter design", async () => {
    expect((await save("Starter")).look.sections.map((s) => s.type)).toEqual(defaultConfig.sections.map((s) => s.type));
  });
  it("never holds a look of a paid theme he has not bought", async () => {
    const pop = { id: "bn", type: "banners", visible: true, settings: { items: [{ variant: "card", image: "", title: { en: "a", ar: "a" }, text: { en: "", ar: "" }, button: { en: "", ar: "" }, link: "" }] } };
    const variant = async () => ((await save("Mine")).look.sections[0].settings as { items: { variant?: string }[] }).items[0].variant;
    await put("seen-design-draft", { kept: { config: own("/media/draft.png", [pop]) } });
    expect(await variant()).toBe("photo");
    await put("seen-themes", { owned: [{ id: "lamma", at: 1, paid: 1 }], active: "", custom: [] });
    expect(await variant()).toBe("card");
  });
});

describe("a saved design's preview", () => {
  it("has the draft's logo before the store is live, and the store's once it is or in the tour", async () => {
    await put("seen-design-draft", { kept: { config: draft } });
    await save("Mine");
    const shown = () => logoOf(t.savedThemeInfo(custom()[0]).build("en", { samples: false }));
    expect(shown()).toBe("/media/draft.png");
    expect(logoOf(t.onHisStore(custom()[0].look))).toBe("/media/draft.png");
    await put("seen-storefront", live);
    expect(shown()).toBe("/media/live.png");
    tour.on = true;
    expect(shown()).toBe("/media/live.png");
  });
});
