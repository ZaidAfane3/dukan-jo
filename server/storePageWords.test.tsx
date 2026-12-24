/* The store page's words for search engines and shared links are the page's own language: the category of a product's
   structured data (and its place in the store), and the share card's address */
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const got = vi.hoisted(() => ({ store: {} as Record<string, unknown>, cookie: "ar" }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: got.cookie }) }), headers: async () => new Headers() }));
vi.mock("@/server/publicStore", () => ({ storeRows: async () => null, storeLoadingLook: async () => null, publicStore: async () => got.store, returnsWhilePaused: async () => null }));
vi.mock("@/server/slugHolds", () => ({ movedStore: async () => null }));
vi.mock("@/app/[slug]/PublicStore", () => ({ PublicStore: () => null }));
import StorePage, { generateMetadata } from "@/app/[slug]/page";

const store = (x: object = {}) => ({
  status: "open", setup: { name: "Gifts", slug: "gifts" }, pages: null, onlyLang: null,
  categories: [{ id: "c1", ar: "هوديات", en: "Hoodies" }],
  products: [{ id: 1, name: "Lemon tee", nameAr: "تيشيرت", price: 5, quantity: 3, category: "هوديات" }, { id: 2, name: "Mug", price: 5, quantity: 3, category: "" }],
  ...x,
});
type Json = { "@graph": Record<string, unknown>[] };
const props = (q: Record<string, string>) => ({ params: Promise.resolve({ slug: "gifts" }), searchParams: Promise.resolve(q) });
const data = async (q: Record<string, string>): Promise<Json> => {
  /* (its font's links, then the store) */
  const body = ((await StorePage(props(q))) as ReactElement<{ children: ReactElement<object>[] }>).props.children[1];
  const page = (await (body.type as (p: object) => Promise<ReactElement<{ children: unknown[] }>>)(body.props)).props.children;
  return page.map((c) => (c as ReactElement<{ data?: Json }> | null)?.props?.data).find(Boolean)!;
};
const crumbs = (d: Json) => d["@graph"][1].itemListElement as { name: string; item: string }[];
const card = async (q: Record<string, string>) => {
  const m = await generateMetadata(props(q));
  return JSON.stringify(m.openGraph?.images);
};

beforeEach(() => { got.store = store(); got.cookie = "ar"; });

describe("a product's category for search engines", () => {
  it("is named as the page names it, in each language and in a store of one", async () => {
    for (const [only, q, name] of [[null, { p: "1", lang: "en" }, "Hoodies"], [null, { p: "1" }, "هوديات"], ["en", { p: "1" }, "Hoodies"]] as const) {
      got.store = store({ onlyLang: only });
      const d = await data(q as Record<string, string>);
      expect(d["@graph"][0].category).toBe(name);
      expect(crumbs(d)[1]).toMatchObject({ name, item: expect.stringContaining(`?category=${encodeURIComponent(name)}`) });
    }
  });
  it("none for a product with none", async () => {
    const d = await data({ p: "2", lang: "en" });
    expect(d["@graph"][0]).not.toHaveProperty("category");
    expect(crumbs(d)).toHaveLength(2);
  });
});

describe("the share card is asked for in the page's language", () => {
  it("a product with the same name in both, and the store itself", async () => {
    expect(await card({ p: "1", lang: "en" })).toContain("/gifts/og.png?p=1&lang=en");
    expect(await card({ p: "1" })).toContain("/gifts/og.png?p=1&lang=ar");
    expect(await card({ lang: "en" })).toContain("/gifts/og.png?lang=en");
  });
  it("a store in one language needs none", async () => {
    got.store = store({ onlyLang: "en" });
    expect(await card({ p: "1" })).toContain('/gifts/og.png?p=1"');
  });
});
