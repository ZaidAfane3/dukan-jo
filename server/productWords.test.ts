/* A product's name and description in the store's other language (components/productWords.ts): kept beside the main words,
   shown to customers reading that language, in a store in both languages or in that one only, and never on the merchant's
   own side. */
import { describe, expect, it, vi } from "vitest";
import { cleanProduct, PRODUCT_MAX } from "@/components/records";
import { knownLabel, lineName, missingWords, otherLang, productInLang, unusedWords, wordsInOnly } from "@/components/productWords";
import { productJsonLd } from "@/components/jsonLd";
import { demoSeed } from "@/components/demoData";
import { priceCart } from "@/components/safeOrder";
import { searchIndex, searchProducts } from "@/components/storefront/search";
import type { PublicStoreOpen } from "@/components/publicStore";

vi.mock("./settings", () => ({
  readSetting: async () => ({ on: true }),
  readSettings: async (keys: string[]) => Object.fromEntries(keys.map((k) => [k, { on: true }])),
}));
const { catalogOf } = await import("./storeOrders");
const { orderForEmail } = await import("./orderEmailData");
const { shapePublicStore } = await import("./publicStore");
const { buildStoreData } = await import("@/components/storefront/useStoreData");

const old = { id: 1, name: "حقيبة", description: "حقيبة جلد", price: 10, quantity: 5 };
const both = { ...old, id: 2, nameEn: "Bag", descriptionEn: "A leather bag" };

describe("the words themselves", () => {
  it("shows the other language's words, and the main ones where they are missing", () => {
    expect(productInLang(both, "en")).toMatchObject({ name: "Bag", description: "A leather bag", mainName: "حقيبة" });
    expect(productInLang(both, "ar")).toBe(both);
    expect(productInLang(old, "en")).toBe(old);
    expect(productInLang({ ...old, nameEn: "Bag" }, "en")).toMatchObject({ name: "Bag", description: "حقيبة جلد" });
    expect(productInLang({ ...old, nameEn: "  " }, "en").name).toBe("حقيبة");
  });

  it("asks for the language the main words are not in", () => {
    expect(otherLang(old, "name")).toBe("en");
    expect(otherLang({ name: "Bag" }, "name")).toBe("ar");
    /* an empty description goes by the name; nothing written yet: by the dashboard's language */
    expect(otherLang({ name: "Bag", description: "" }, "description")).toBe("ar");
    expect(otherLang({ name: "" }, "name", "en")).toBe("ar");
  });

  it("a main name moved into the language of the other one: customers see the new name, the other box asks the opposite language, and the old words are said", () => {
    const p = { name: "حذاء نايك إير", nameAr: "حذاء نايك" };
    expect(otherLang(p, "name")).toBe("en");
    expect(missingWords(p)).toEqual([{ field: "name", lang: "en" }]);
    expect(unusedWords(p)).toEqual([{ field: "name", lang: "ar", text: "حذاء نايك" }]);
    expect(productInLang(p, "ar").name).toBe("حذاء نايك إير");
    expect(cleanProduct({ ...old, ...p })?.nameAr).toBeUndefined();
    /* both boxes filled while he edits: the opposite language's stays */
    expect(cleanProduct({ ...old, ...p, nameEn: "Nike Air" })).toMatchObject({ name: "حذاء نايك إير", nameEn: "Nike Air" });
    expect(productInLang({ name: "Bag", nameEn: "Old bag" }, "en").name).toBe("Bag");
    expect(unusedWords({ name: "Bag", description: "New", descriptionEn: "Old" })).toEqual([{ field: "description", lang: "en", text: "Old" }]);
    /* the same words are no loss */
    expect(unusedWords({ name: "Bag", nameEn: "Bag" })).toEqual([]);
    expect(unusedWords(both)).toEqual([]);
  });

  it("a name in both scripts: Arabic when it starts in Arabic; mostly English with an Arabic word keeps the words he wrote", () => {
    expect(otherLang({ name: "سماعة JBL" }, "name")).toBe("en");
    expect(otherLang({ name: "سماعة JBL Flip Essential", nameAr: "سماعة" }, "name")).toBe("en");
    expect(productInLang({ name: "سماعة JBL", nameEn: "JBL speaker" }, "en").name).toBe("JBL speaker");
    expect(productInLang({ name: "JBL", nameAr: "سماعة جي بي إل" }, "ar").name).toBe("سماعة جي بي إل");
    const oil = { name: "Oil", description: "Perfume oil with عود from Taif", descriptionAr: "زيت عطري بالعود" };
    expect(cleanProduct({ ...old, ...oil })?.descriptionAr).toBe("زيت عطري بالعود");
    expect(productInLang(oil, "ar").description).toBe("زيت عطري بالعود");
    expect(unusedWords(oil)).toEqual([]);
    /* no letters: any language's words stay */
    for (const k of ["nameAr", "nameEn"]) expect(unusedWords({ name: "501", [k]: "X" })).toEqual([]);
  });

  it("says what is missing, and nothing for a field with no main words", () => {
    expect(missingWords(old)).toEqual([{ field: "name", lang: "en" }, { field: "description", lang: "en" }]);
    expect(missingWords({ ...old, description: "", nameEn: "Bag" })).toEqual([]);
    expect(missingWords(both)).toEqual([]);
  });
});

describe("the label on the picture", () => {
  it("is said in the reader's language: his own words, else a common label's", () => {
    expect(productInLang({ ...old, badge: "صنع يدوي", badgeEn: "Handmade" }, "en").badge).toBe("Handmade");
    expect(productInLang({ ...old, badge: "جديد" }, "en").badge).toBe("New");
    expect(productInLang({ ...old, badge: "جديد", badgeEn: "Just in" }, "en").badge).toBe("Just in");
    expect(productInLang({ ...old, badge: "جديد" }, "ar").badge).toBe("جديد");
    expect(productInLang({ name: "Bag", badge: "NEW!" }, "ar").badge).toBe("جديد");
    expect(productInLang({ ...old, badge: "صنع يدوي" }, "en").badge).toBe("صنع يدوي");
    expect(knownLabel("الاكثر مبيعا", "en")).toBe("Best seller");
    expect(knownLabel("", "en")).toBe("");
  });

  it("is missing only when no words are known for it", () => {
    const badge = (b: string, more = {}) => missingWords({ badge: b, ...more });
    expect(badge("صنع يدوي")).toEqual([{ field: "badge", lang: "en" }]);
    expect(badge("صنع يدوي", { badgeEn: "Handmade" })).toEqual([]);
    for (const b of ["جديد", "New", "-20%", ""]) expect(badge(b)).toEqual([]);
  });

  it("is saved and sent beside the main one, and in its place in a store in that language only", () => {
    const p = { ...old, badge: "صنع يدوي", badgeEn: ` ${"x".repeat(60)}`, badgeAr: "قديم" };
    expect(cleanProduct(p)?.badgeEn).toHaveLength(PRODUCT_MAX.badge);
    expect(cleanProduct(p)?.badgeAr).toBeUndefined();
    expect(wordsInOnly(p, "ar")).toMatchObject({ badge: "صنع يدوي", badgeEn: undefined });
    expect(wordsInOnly({ ...old, badge: "صنع يدوي", badgeEn: "Handmade" }, "en")).toMatchObject({ badge: "Handmade", badgeEn: undefined });
    expect(wordsInOnly({ ...old, badge: "جديد" }, "en").badge).toBe("New");
  });
});

describe("the short line under the name", () => {
  it("is said, saved and asked for in the other language", () => {
    const p = { ...old, notes: "ورد ومسك", notesEn: "Rose and musk" };
    expect(productInLang(p, "en").notes).toBe("Rose and musk");
    expect(productInLang(p, "ar").notes).toBe("ورد ومسك");
    expect(cleanProduct(p)).toMatchObject({ notes: "ورد ومسك", notesEn: "Rose and musk" });
    expect(wordsInOnly(p, "en")).toMatchObject({ notes: "Rose and musk", notesEn: undefined });
    expect(wordsInOnly(p, "ar")).toMatchObject({ notes: "ورد ومسك", notesEn: undefined });
    expect(missingWords({ notes: "ورد ومسك" })).toEqual([{ field: "notes", lang: "en" }]);
    expect(missingWords({ notes: "50 × 70" })).toEqual([]);
    expect(unusedWords({ notes: "Rose", notesEn: "Old rose" })).toEqual([{ field: "notes", lang: "en", text: "Old rose" }]);
  });
});

describe("cleaning", () => {
  it("leaves an older product without the new fields as it was", () => {
    const p = cleanProduct(old);
    expect(p?.name).toBe("حقيبة");
    expect(Object.keys(p ?? {}).filter((k) => /(Ar|En)$/.test(k))).toEqual([]);
  });

  it("cleans and cuts them like the main words, and keeps one other language a field", () => {
    const p = cleanProduct({ ...old, nameEn: ` ${"x".repeat(300)}\n`, descriptionEn: "y".repeat(5000), nameAr: "شنطة" });
    expect(p?.nameEn).toHaveLength(PRODUCT_MAX.name);
    expect(p?.descriptionEn).toHaveLength(PRODUCT_MAX.description);
    expect(p?.nameAr).toBeUndefined();
    expect(cleanProduct({ ...old, nameEn: 5, descriptionEn: {} })).toEqual(cleanProduct(old));
  });
});

describe("the public store", () => {
  const shop = { account_id: "1", name: "S", slug: "s-shop", color: "#ae72ff", status: "active", paused: false, published: true };
  const open = async (storeLanguage: string, products: unknown[] = [old, both]) => {
    const data = new Map([["seen-products", JSON.stringify(products)], ["seen-storefront", JSON.stringify({ header: { storeLanguage, showLanguage: storeLanguage === "both" } })]]);
    return (await shapePublicStore(shop, data, async () => null)) as PublicStoreOpen;
  };

  it("sends both languages in a store in both, and each reader sees his", async () => {
    const store = await open("both");
    expect(store.products[1]).toMatchObject({ name: "حقيبة", nameEn: "Bag", descriptionEn: "A leather bag" });
    expect(buildStoreData("en", false, store).products.map((p) => [p.name, p.description])).toEqual([["حقيبة", "حقيبة جلد"], ["Bag", "A leather bag"]]);
    expect(buildStoreData("ar", false, store).products.map((p) => p.name)).toEqual(["حقيبة", "حقيبة"]);
  });

  it("a store in one language says each product in it, the main words where it has none, and sends no others", async () => {
    const arabic = await open("ar");
    expect(JSON.stringify(arabic.products)).not.toMatch(/Bag|leather|nameEn|descriptionEn/);
    expect(buildStoreData("ar", false, arabic).products.map((p) => p.name)).toEqual(["حقيبة", "حقيبة"]);
    const english = await open("en");
    expect(english.products[1]).toMatchObject({ name: "Bag", description: "A leather bag" });
    expect(JSON.stringify(english.products[1])).not.toMatch(/حقيبة|mainName|nameEn|descriptionEn/);
    expect(buildStoreData("en", false, english).products.map((p) => p.name)).toEqual(["حقيبة", "Bag"]);
    expect(searchProducts(searchIndex(buildStoreData("en", false, english).products), "bag").map((p) => p.id)).toEqual([2]);
    expect(JSON.stringify(productJsonLd({ slug: "s-shop", name: "S" }, productInLang(english.products[1], "en"), ""))).toContain('"name":"Bag"');
  });

  it("an Arabic store whose main words are English shows the Arabic ones, and switching the language back and forth loses nothing", async () => {
    const p = { id: 3, name: "Bag", nameAr: "حقيبة", description: "A leather bag", descriptionAr: "حقيبة جلد", notes: "Hand made", notesAr: "صناعة يدوية", badge: "New", price: 10, quantity: 5 };
    const kept = JSON.stringify(p);
    const see = async (l: "ar" | "en" | "both", reader: "ar" | "en") => {
      const x = buildStoreData(reader, false, await open(l, [p])).products[0];
      return [x.name, x.description, x.notes, x.badge];
    };
    const ar = ["حقيبة", "حقيبة جلد", "صناعة يدوية", "جديد"];
    const en = ["Bag", "A leather bag", "Hand made", "New"];
    expect(await see("ar", "ar")).toEqual(ar);
    expect(await see("en", "en")).toEqual(en);
    expect(await see("both", "ar")).toEqual(ar);
    expect(await see("both", "en")).toEqual(en);
    expect(await see("ar", "ar")).toEqual(ar);
    expect(JSON.stringify(p)).toBe(kept);
  });

  it("finds a product by either name, and names it in the reader's language for search engines", async () => {
    const store = await open("both");
    const index = searchIndex(buildStoreData("en", false, store).products);
    expect(searchProducts(index, "bag").map((p) => p.id)).toEqual([2]);
    expect(searchProducts(index, "حقيبة").map((p) => p.id)).toEqual([1, 2]);
    expect(JSON.stringify(productJsonLd({ slug: "s-shop", name: "S" }, productInLang(store.products[1], "en"), ""))).toContain('"name":"Bag"');
  });
});

describe("an order", () => {
  it("keeps both names from the store's saved product, never one the browser sent", () => {
    const { catalog } = catalogOf([old, both]);
    const sent = [{ id: 2, qty: 1, name: "Fake", nameEn: "Fake", nameAr: "Fake" }, { id: 1, qty: 1 }];
    expect(priceCart(sent, catalog).items).toEqual([
      { id: 2, name: "حقيبة", nameEn: "Bag", qty: 1, price: 10 },
      { id: 1, name: "حقيبة", qty: 1, price: 10 },
    ]);
  });

  it("keeps both names in a store in one language too, so its order reads in the store's language now and after a switch", () => {
    const [line] = priceCart([{ id: 2, qty: 1 }], catalogOf([both]).catalog).items;
    expect([lineName(line, "en"), lineName(line, "ar")]).toEqual(["Bag", "حقيبة"]);
    const [arabic] = priceCart([{ id: 4, qty: 1 }], catalogOf([{ ...old, id: 4, name: "Bag", nameAr: "حقيبة" }]).catalog).items;
    expect([lineName(arabic, "ar"), arabic.name]).toEqual(["حقيبة", "Bag"]);
  });

  it("is named in the customer's language in his emails, and by its main name in the merchant's", async () => {
    /* the store's design (its language) is asked for apart from the order */
    const row = (lang: string | null, store = "both") => ({ query: async (sql: string) => ({ rows: sql.includes("store_data") ? [{ key: "seen-storefront", value: JSON.stringify({ header: { storeLanguage: store } }) }] : [{ number: 1, created_at: "2026-12-22", lang, items: [{ id: 2, name: "حقيبة", nameEn: "Bag", qty: 1, price: 10 }] }] }) });
    const name = async (lang: string | null, reader?: "customer") => (await orderForEmail(row(lang), "1", { id: "1" }, "S", reader))?.items[0].name;
    expect(await name("en", "customer")).toBe("Bag");
    expect(await name("ar", "customer")).toBe("حقيبة");
    expect(await name(null, "customer")).toBe("حقيبة");
    expect(await name("en")).toBe("حقيبة");
    /* a store in Arabic only writes in Arabic, whatever page the order came from */
    expect(await orderForEmail(row("en", "ar"), "1", { id: "1" }, "S", "customer")).toMatchObject({ lang: "ar", items: [{ name: "حقيبة" }] });
    expect(lineName({ name: "قديم" }, "en")).toBe("قديم");
  });
});

describe("the tour's sample store", () => {
  it("has every product in both languages", () => {
    for (const l of ["ar", "en"] as const) {
      const list = JSON.parse(demoSeed(l).values["seen-products"]) as Record<string, unknown>[];
      expect(list.length).toBeGreaterThan(5);
      expect(list.flatMap((p) => missingWords(p))).toEqual([]);
    }
  });
});
