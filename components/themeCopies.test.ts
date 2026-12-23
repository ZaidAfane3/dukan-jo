/* A copy of a theme made in Diwan keeps its link to it: opened before the theme store's list is here, a save used to drop
   it for good, and the copy could be deleted (review of PR #52, 23 Dec 2026). */
import { beforeEach, describe, expect, it } from "vitest";
import type { ListingRow } from "./themeListing";

const kept = new Map<string, string>();
const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k), clear: () => kept.clear(), key: () => null, length: 0 } as Storage;
Object.assign(globalThis, { localStorage: store, sessionStorage: store });
const t = await import("./themes");
const row = (id: string) => ({ id, source: "design", status: "live", price: 0, sort: 1, featured: false, name: { en: id, ar: id }, design: { sections: [] } }) as unknown as ListingRow;
const saved = () => (JSON.parse(kept.get("seen-themes") ?? "") as { custom: { id: string; from?: string }[] }).custom;

/* the first test runs before any list is given (setCatalog) */
beforeEach(() => {
  kept.clear();
  const look = t.lookOf(t.madaTheme.build("en", { samples: false }));
  kept.set("seen-themes", JSON.stringify({ owned: [], active: "", custom: [{ id: "mine-1", name: "Mine", at: 1, look, from: "winter" }, { id: "mine-2", name: "Own", at: 2, look }] }));
});

describe("a copy of a Diwan theme", () => {
  it("before the list is known: its link is kept in every save, and it is not his to delete", () => {
    expect(t.isOwnMade(t.loadThemeState().custom[0])).toBe(false);
    expect(t.baseTheme("mine-1")).toBe("winter");
    t.renameTheme("mine-1", "New name");
    expect(t.saveDesignAsTheme("Another")).toBe("ok");
    expect(t.deleteSavedTheme("mine-1", "en")).toBe("failed");
    expect(saved().map((c) => c.from)).toEqual(["winter", undefined, undefined]);
  });
  it("the list has it: the customized copy of that theme", () => {
    t.setCatalog([row("winter")]);
    const [c, own] = t.loadThemeState().custom;
    expect(t.isOwnMade(c)).toBe(false);
    expect(t.savedThemeInfo(c).from).toBe("winter");
    expect(t.isOwnMade(own)).toBe(true);
  });
  it("the list no longer has it: his own design, deletable, but the link stays saved for when it comes back", () => {
    t.setCatalog([]);
    const [c] = t.loadThemeState().custom;
    expect(t.isOwnMade(c)).toBe(true);
    expect(t.savedThemeInfo(c).from).toBeUndefined();
    expect(t.baseTheme("mine-1")).toBe("mine-1");
    t.renameTheme("mine-1", "New name");
    expect(saved()[0].from).toBe("winter");
    t.setCatalog([row("winter")]);
    expect(t.isOwnMade(t.loadThemeState().custom[0])).toBe(false);
    t.setCatalog([]);
    expect(t.deleteSavedTheme("mine-1", "en")).toBe("ok");
    expect(saved().map((x) => x.id)).toEqual(["mine-2"]);
  });
});
