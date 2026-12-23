/* The words Bastah itself writes on a store's share card follow the store's language: a store in English only had «دينار»
   and «تسوّق الآن من متجرنا» on it. The card is caught before it is drawn. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { ReactNode } from "react";

const got = vi.hoisted(() => ({ card: null as unknown, store: {} as Record<string, unknown> }));
vi.mock("next/og", () => ({ ImageResponse: class { headers = new Headers(); constructor(card: unknown) { got.card = card; } } }));
vi.mock("@/server/auth", () => ({ tooMany: () => false }));
vi.mock("@/server/publicStore", () => ({ publicStore: async () => got.store }));
import { GET } from "./route";

/* the card's words in order, its small components drawn */
const words = (n: ReactNode): string[] => {
  if (typeof n === "string" || typeof n === "number") return [String(n)];
  if (Array.isArray(n)) return n.flatMap(words);
  if (!n || typeof n !== "object" || !("props" in n)) return [];
  const { type, props } = n as { type: unknown; props: { children?: ReactNode } };
  return words(typeof type === "function" ? (type as (p: unknown) => ReactNode)(props) : props.children);
};
const card = async (query = "") => {
  await GET(new NextRequest(`http://localhost/gifts/og.png${query}`), { params: Promise.resolve({ slug: "gifts" }) } as unknown as Parameters<typeof GET>[1]);
  return words(got.card as ReactNode).join(" ");
};
const store = (x: object = {}) => ({ status: "open", setup: { name: "Gifts", slug: "gifts", color: "#ae72ff" }, products: [{ id: 1, name: "Mug", price: 12.125 }], ...x });

describe("a share card's own words", () => {
  beforeEach(() => { got.card = null; got.store = store(); });
  it("English only: no Arabic, the price with its fils", async () => {
    got.store = store({ onlyLang: "en" });
    expect(await card()).toContain("Shop our store now");
    const p = await card("?p=1");
    expect(p).toContain("12.125 JOD");
    expect((await card()) + p).not.toMatch(/[؀-ۿ]/);
  });
  it("two languages: the shared page's, Arabic when none is named", async () => {
    expect(await card()).toContain("تسوّق");
    expect(await card("?p=1")).toContain("دينار");
    expect(await card("?p=1&lang=en")).toContain("JOD");
  });
  it("Arabic only stays Arabic, whatever the address says", async () => {
    got.store = store({ onlyLang: "ar" });
    expect(await card("?p=1&lang=en")).toContain("دينار");
  });
});
