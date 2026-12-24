/* "Use it now" at the end of the theme store's checkout, and "Use this theme" in My themes (themeUse.ts) */
import { beforeEach, describe, expect, it } from "vitest";

const store = new Map<string, string>();
const events: string[] = [];
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear(), key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size; } },
  window: { dispatchEvent: (e: Event) => { events.push(e.type); return true; }, addEventListener: () => {}, removeEventListener: () => {}, setTimeout: () => 0 },
});

const { applyTheme, buyTheme, defaultTheme, loadThemeState, savedThemeInfo, themes } = await import("./themes");
const { customizeOn, inUse, putThemeOn } = await import("./themeUse");
const { runUndo } = await import("./undo");
const { THEME_NOT_BOUGHT } = await import("./serverSync");
const { loadDesignDraft, saveDesignDraft } = await import("./storefront/storage");

const [paid] = themes.filter((t) => t.price > 0 && t.inStore !== false);

beforeEach(() => {
  store.clear();
  events.length = 0;
});

describe("putting a theme on the store", () => {
  it("a paid theme he has not bought is refused, and nothing changes", () => {
    expect(putThemeOn(paid, "en", () => {})).toBe("held");
    expect(events).toContain(THEME_NOT_BOUGHT);
    expect(store.size).toBe(0);
  });

  it("a theme he just got goes to the draft while the store is not live; the undo takes it off and it stays his", async () => {
    expect((await buyTheme(paid)).ok).toBe(true);
    let shownAgain = 0;
    expect(putThemeOn(paid, "ar", () => void shownAgain++)).toBe("appliedDraft");
    expect(loadThemeState().active).toBe(paid.id);
    expect(loadDesignDraft()).not.toBeNull();
    expect(await runUndo()).toBe(true);
    expect(shownAgain).toBe(1);
    expect(loadThemeState().active).toBe("");
    expect(loadDesignDraft()).toBeNull();
    expect(loadThemeState().owned.map((o) => o.id)).toEqual([paid.id]);
  });
});

describe("Customize", () => {
  const none = () => {};
  const customize = (t: (typeof themes)[number]) => customizeOn(t, loadThemeState(), "en", none);
  /** He changes his design in the designer: one block gone */
  const edit = () => {
    const d = loadDesignDraft();
    if (!d) throw new Error("no draft");
    saveDesignDraft({ ...d, sections: d.sections.slice(1) });
  };

  it.each(themes.map((t) => [t.id, t] as const))("%s in use: his design stays as it is, with no copy", async (_id, t) => {
    if (t.price > 0) await buyTheme(t);
    expect(applyTheme(t, "en")).toBe(true);
    edit();
    const before = new Map(store);
    expect(customize(t)).toBe("open");
    expect(store).toEqual(before);
  });

  it("the default design of a new store: it opens as it is", () => {
    expect(customize(defaultTheme)).toBe("open");
    expect(store.size).toBe(0);
  });

  it("his version in use: both cards open what he has; another theme's card does not", async () => {
    await buyTheme(paid);
    applyTheme(paid, "en");
    edit();
    applyTheme(defaultTheme, "en");
    applyTheme(paid, "en");
    const s = loadThemeState();
    const [mine] = s.custom;
    expect(s.active).toBe(mine.id);
    edit();
    const before = new Map(store);
    expect(customize(paid)).toBe("open");
    expect(customize(savedThemeInfo(mine))).toBe("open");
    expect(store).toEqual(before);
    expect(inUse(defaultTheme, s)).toBe(false);
  });

  it("a theme not in use goes on, and the undo brings back the design he had", async () => {
    await buyTheme(paid);
    applyTheme(defaultTheme, "en");
    edit();
    const before = new Map(store);
    expect(customize(paid)).toBe("applied");
    expect(inUse(paid, loadThemeState())).toBe(true);
    expect(await runUndo()).toBe(true);
    expect(store).toEqual(before);
  });

  it("a paid theme he has not bought is refused", () => {
    expect(customize(paid)).toBe("held");
    expect(store.size).toBe(0);
  });
});
