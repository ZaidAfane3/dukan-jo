/* A theme Bastah's staff make in Diwan is a copy of a design. What was made up to show it (reviews, links to sample pages)
   must never reach a merchant's store, also from a theme saved before this was so; the merchant's own reviews stay. */
import { beforeEach, describe, expect, it } from "vitest";
import type { ListingRow } from "./themeListing";

const { applyTheme, customizeTheme, loadConfig, saveConfig, store } = await import("./themeFixture");

const { findTheme, setCatalog, themes } = await import("./themes");
const { sanitizeDesign } = await import("./safeDesign");
const { defaultConfig } = await import("./storefront/config");
type Config = ReturnType<typeof loadConfig>;

/** The theme as an older "New theme" saved it: copied with all its sample content */
const inDiwan = (id: string): ListingRow => ({
  id: "summer", source: "design", status: "live", name: { en: "Summer", ar: "صيف" }, tagline: { en: "A summer look", ar: "مظهر صيفي" }, about: null, features: null, tags: null, price: 0, sort: 1, featured: false, demo: null,
  design: sanitizeDesign(JSON.parse(JSON.stringify(themes.find((t) => t.id === id)!.build("en", { samples: true })))),
});
const reviews = (c: Config) => c.sections.flatMap((s) => (s.type === "reviews" ? [s.settings] : []));

beforeEach(async () => {
  await store.clear();
  await store.set("seen-setup", JSON.stringify({ name: "Zaytouna Test", slug: "zaytouna-test", done: [true, true, true, true, true, true] }));
  await store.set("seen-storefront", JSON.stringify(defaultConfig));
  await store.set("seen-themes", JSON.stringify({ owned: [{ id: "summer", at: 1, paid: 0 }], custom: [], active: "dukkan" }));
});

describe("a Diwan theme on a merchant's store", () => {
  it.each(themes.map((t) => t.id))("copied from %s: no made-up reviews and no link to a sample page", async (id) => {
    setCatalog([inDiwan(id)]);
    for (const put of [() => applyTheme(findTheme("summer")!, "ar"), async () => (await customizeTheme(findTheme("summer")!, "ar")) === "ok"]) {
      expect(await put()).toBe(true);
      const c = loadConfig();
      expect(c.sections.map((s) => s.id)).toEqual((findTheme("summer")!.build("ar", { samples: false }) as Config).sections.map((s) => s.id));
      for (const r of reviews(c)) expect(r.items).toEqual([]);
      expect(JSON.stringify(c).match(/page:9[1-6]\d\d/g)).toBeNull();
    }
  });

  it("the theme store's preview still shows it whole", () => {
    setCatalog([inDiwan("riwaq")]);
    expect(reviews(findTheme("summer")!.build("en", { samples: true }))[0].items).toHaveLength(3);
  });

  it("reviews the merchant typed stay, also after a trip to another theme", async () => {
    setCatalog([inDiwan("riwaq")]);
    await applyTheme(findTheme("summer")!, "en");
    const c = loadConfig();
    const mine = [{ name: "Rami", text: "Quick and kind.", stars: 5 }];
    await saveConfig({ ...c, sections: c.sections.map((s) => (s.type === "reviews" ? { ...s, settings: { ...s.settings, source: "typed", items: mine } } : s)) } as Config);
    expect(reviews(loadConfig())[0].items).toMatchObject(mine);
    await applyTheme(findTheme("mada")!, "en");
    await applyTheme(findTheme("summer")!, "en");
    expect(reviews(loadConfig())[0]).toMatchObject({ source: "typed", items: mine });
  });
});
