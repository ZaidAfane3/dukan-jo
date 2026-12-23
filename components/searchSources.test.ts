/* The dashboard search listed Bastah's three policies as this store's published pages when it had saved none; its
   policies start empty, so picking one opened nothing (23 Dec 2026) */
import { afterEach, describe, expect, it, vi } from "vitest";
import { load, starterPages } from "./InfoPages";
import { readInfoPages } from "./searchSources";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
afterEach(() => store.clear());

describe("readInfoPages", () => {
  it("no pages saved: none, as the pages list and his store's preview", () => {
    expect(readInfoPages()).toEqual([]);
    expect(load()).toEqual([]);
    expect(starterPages()).toEqual([]);
  });
  it("his saved pages are listed, broken storage is none", () => {
    store.set("seen-pages", JSON.stringify([{ id: 2, type: 2, published: false, title: { en: "Terms", ar: "" }, content: { en: "x", ar: "" } }]));
    expect(readInfoPages()).toMatchObject([{ id: 2, published: false, title: { en: "Terms" } }]);
    store.set("seen-pages", "{");
    expect(readInfoPages()).toEqual([]);
  });
});
