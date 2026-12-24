/* A copy of a theme made in Diwan keeps its link to it: opened before the theme store's list is here, a save used to drop
   it for good, and the copy could be deleted (review of PR #52, 23 Dec 2026). */
import { beforeEach, describe, expect, it } from "vitest";
import { guestStore } from "./guestFixture";
import type { ListingRow } from "./themeListing";

const kept = new Map<string, string>();
const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k), clear: () => kept.clear(), key: () => null, length: 0 } as Storage;
Object.assign(globalThis, { localStorage: store, sessionStorage: store, document: Object.assign(new EventTarget(), { visibilityState: "visible" }), window: Object.assign(new EventTarget(), { localStorage: store, sessionStorage: store, location: new URL("https://x.test/themes") }) });
const t = await import("./themes");
const { reload } = await import("./store/memory");
const row = (id: string) => ({ id, source: "design", status: "live", price: 0, sort: 1, featured: false, name: { en: id, ar: id }, design: { sections: [] } }) as unknown as ListingRow;
const saved = () => (JSON.parse(guestStore().get("seen-themes") ?? "") as { custom: { id: string; from?: string }[] }).custom;

/* the first test runs before any list is given (setCatalog) */
beforeEach(async () => {
  kept.clear();
  const look = t.lookOf(t.madaTheme.build("en", { samples: false }));
  guestStore().set("seen-themes", JSON.stringify({ owned: [], active: "", custom: [{ id: "mine-1", name: "Mine", at: 1, look, from: "winter" }, { id: "mine-2", name: "Own", at: 2, look }] }));
  await reload(["themes", "design", "draft", "pages", "setup"]);
});

describe("a copy of a Diwan theme", () => {
  it("before the list is known: its link is kept in every save, and it is not his to delete", async () => {
    expect(t.isOwnMade(t.loadThemeState().custom[0])).toBe(false);
    expect(t.baseTheme("mine-1")).toBe("winter");
    expect(await t.renameTheme("mine-1", "New name")).toMatchObject({ result: "ok" });
    expect(await t.saveDesignAsTheme(t.newThemeId(), "Another")).toMatchObject({ result: "ok" });
    expect(await t.deleteSavedTheme("mine-1", "en")).toMatchObject({ result: "refused" });
    expect(saved().map((c) => c.from).sort()).toEqual(["winter", undefined, undefined]);
  });
  it("the list has it: the customized copy of that theme", () => {
    t.setCatalog([row("winter")]);
    const [c, own] = t.loadThemeState().custom;
    expect(t.isOwnMade(c)).toBe(false);
    expect(t.savedThemeInfo(c).from).toBe("winter");
    expect(t.isOwnMade(own)).toBe(true);
  });
  it("the list no longer has it: his own design, deletable, but the link stays saved for when it comes back", async () => {
    t.setCatalog([]);
    const [c] = t.loadThemeState().custom;
    expect(t.isOwnMade(c)).toBe(true);
    expect(t.savedThemeInfo(c).from).toBeUndefined();
    expect(t.baseTheme("mine-1")).toBe("mine-1");
    await t.renameTheme("mine-1", "New name");
    expect(saved()[0].from).toBe("winter");
    t.setCatalog([row("winter")]);
    expect(t.isOwnMade(t.loadThemeState().custom[0])).toBe(false);
    t.setCatalog([]);
    expect(await t.deleteSavedTheme("mine-1", "en")).toMatchObject({ result: "ok" });
    expect(saved().map((x) => x.id)).toEqual(["mine-2"]);
  });
});
