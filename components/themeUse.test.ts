/* "Use it now" at the end of the theme store's checkout, and "Use this theme" and "Customize" in My themes (themeUse.ts) */
import { beforeEach, describe, expect, it } from "vitest";

const { applyTheme, loadConfig, saveConfig, store } = await import("./themeFixture");
const { buyTheme, defaultTheme, loadThemeState, savedThemeInfo, themes } = await import("./themes");
const { customizeOn, heldTheme, inUse, putThemeOn } = await import("./themeUse");
const { runUndo } = await import("./undo");
const { defaultConfig } = await import("./storefront/config");
const { loadDesignDraft } = await import("./storefront/storage");

const [paid] = themes.filter((t) => t.price > 0 && t.inStore !== false);
const none = () => {};
const values = () => ["seen-themes", "seen-storefront", "seen-design-draft"].map((k) => store.get(k));

beforeEach(async () => {
  await store.clear();
});

describe("putting a theme on the store", () => {
  it("a paid theme he has not bought is refused, and nothing changes", async () => {
    const before = values();
    expect(await putThemeOn(paid, "en", none)).toBe("held");
    expect(values()).toEqual(before);
  });

  it("a theme he just got goes to the draft while the store is not live; the undo takes it off and it stays his", async () => {
    expect((await buyTheme(paid)).ok).toBe(true);
    let pressed = 0;
    expect(await putThemeOn(paid, "ar", () => void pressed++)).toBe("appliedDraft");
    expect(loadThemeState().active).toBe(paid.id);
    expect(loadDesignDraft()).not.toBeNull();
    expect(await runUndo()).toBe(true);
    expect(pressed).toBe(1);
    expect(loadThemeState().active).toBe("");
    expect(loadDesignDraft()).toBeNull();
    expect(loadThemeState().owned.map((o) => o.id)).toEqual([paid.id]);
  });

  it("the undo leaves a design he changed since as it is", async () => {
    await live();
    expect(await putThemeOn(defaultTheme, "en", none)).toBe("applied");
    await edit();
    const now = loadConfig();
    expect(await runUndo()).not.toBe(true);
    expect(loadConfig()).toEqual(now);
  });
});

/** A live store that has every theme */
const live = () => store.put({
  "seen-setup": { name: "Zaytouna Test", slug: "zaytouna-test", done: [true, true, true, true, true, true] },
  "seen-storefront": defaultConfig,
  "seen-themes": { owned: themes.map((t) => ({ id: t.id, at: 1, paid: 0 })), custom: [], active: "" },
});
/** He changes his design in the designer: one block gone */
const edit = async () => {
  const c = loadConfig();
  expect(await saveConfig({ ...c, sections: c.sections.slice(1) })).toBe(true);
};

describe("Customize", () => {
  beforeEach(live);

  it.each(themes.map((t) => [t.id, t] as const))("%s in use, and changed: its card opens it as it is", async (_id, t) => {
    expect(await applyTheme(t, "en")).toBe(true);
    await edit();
    expect(inUse(t, loadThemeState())).toBe(true);
    expect(loadThemeState().custom).toEqual([]);
  });

  it("the default design of a new store is the one in use", () => {
    expect(inUse(defaultTheme, loadThemeState())).toBe(true);
  });

  it("his version in use: both cards open what he has; another theme's card does not", async () => {
    await applyTheme(paid, "en");
    await edit();
    await applyTheme(defaultTheme, "en");
    await applyTheme(paid, "en");
    const s = loadThemeState();
    const [mine] = s.custom;
    expect(s.active).toBe(mine.id);
    expect([paid, savedThemeInfo(mine), defaultTheme].map((t) => inUse(t, s))).toEqual([true, true, false]);
  });

  it("a theme not in use goes on, and the undo brings back the design he had", async () => {
    await applyTheme(defaultTheme, "en");
    await edit();
    const before = [loadConfig(), loadThemeState()];
    expect(await customizeOn(paid, "en", none)).toMatchObject({ result: "ok" });
    expect(inUse(paid, loadThemeState())).toBe(true);
    /* (the design he left was kept, in the same change) */
    expect(loadThemeState().custom.map((c) => c.from).sort()).toEqual([defaultTheme.id, paid.id].sort());
    expect(await runUndo()).toBe(true);
    expect([loadConfig(), loadThemeState()]).toEqual(before);
  });

  it("a paid theme he has not bought is refused", async () => {
    await store.put({ "seen-themes": { owned: [], custom: [], active: "" } });
    expect(heldTheme(paid)).toBe(true);
    expect(await customizeOn(paid, "en", none)).toMatchObject({ result: "refused", code: "theme-not-bought" });
  });
});
