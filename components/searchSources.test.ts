/* The dashboard search listed Bastah's three policies as this store's published pages when it had saved none; its
   policies start empty, so picking one opened nothing (23 Dec 2026) */
import { afterEach, describe, expect, it } from "vitest";
import { load, starterPages } from "./infoPagesStore";
import { readInfoPages } from "./searchSources";
import { clearSlots, putSlot } from "./store/now";
import { readKind } from "./store/kinds";

afterEach(clearSlots);

describe("readInfoPages", () => {
  it("no pages saved: none, as the pages list and his store's preview", () => {
    expect(readInfoPages()).toEqual([]);
    expect(load()).toEqual([]);
    expect(starterPages()).toEqual([]);
  });
  it("his saved pages are listed, broken ones are none", () => {
    const has = (text: string) => putSlot("pages", { state: "ready", value: readKind("pages", text) as never });
    has(JSON.stringify([{ id: 2, type: 2, published: false, footer: true, created: 1, title: { en: "Terms", ar: "" }, content: { en: "x", ar: "" } }]));
    expect(readInfoPages()).toMatchObject([{ id: 2, published: false, title: { en: "Terms" } }]);
    has("{");
    expect(readInfoPages()).toEqual([]);
  });
});
