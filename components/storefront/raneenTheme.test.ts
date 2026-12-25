/* The Raneen theme (free, in the theme store): nothing in it is dead on a merchant's store, his own things stay when he puts
   it on, and it brings nothing of its sample store. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() },
  window: { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} },
});

const { raneenConfig, raneenProducts } = await import("./raneenTheme");
const { raneenPageId, raneenPages } = await import("./raneenPages");
const { defaultConfig, pageIdOf, samplePageId } = await import("./config");
const { adoptTheme, composeDesign, lookOf } = await import("../themes");
const { sanitizeDesign } = await import("../safeDesign");

const linksIn = (v: unknown): string[] => {
  if (Array.isArray(v)) return v.flatMap(linksIn);
  if (!v || typeof v !== "object") return [];
  return Object.entries(v).flatMap(([k, x]) => ((k === "link" || k === "link2" || k === "to") && typeof x === "string" && x ? [x] : linksIn(x)));
};
const picturesIn = (v: unknown): string[] => [...JSON.stringify(v).matchAll(/"(\/(?:demo|themes)\/[^"]+)"/g)].map((m) => m[1]);
const both = [true, false] as const;

describe("Raneen", () => {
  it.each(both)("every link leads to a block of the page, the footer, one of its pages or a category it fills (samples: %s)", (samples) => {
    const c = raneenConfig("en", { samples });
    const kinds = new Set(samples ? raneenProducts("en").map((p) => `cat:${p.category}`) : []);
    const places = new Set([...c.sections.map((s) => s.id), "footer"]);
    const pages = new Set<number>(Object.values(raneenPageId));
    for (const l of [...linksIn(c), ...linksIn(raneenPages())]) {
      const id = pageIdOf(l);
      expect(id === null ? places.has(l) || kinds.has(l) : pages.has(id), l).toBe(true);
    }
  });
  it.each(both)("every picture is a file of the project (samples: %s)", (samples) => {
    const all = [...picturesIn(raneenConfig("ar", { samples })), ...picturesIn(raneenPages()), ...picturesIn(raneenProducts("ar"))];
    expect(all.length).toBeGreaterThan(3);
    for (const p of all) expect(existsSync(path.join(process.cwd(), "public", p)), p).toBe(true);
  });
  it("passes the check every saved design goes through with nothing taken out (it only gives the menu links a key)", () => {
    const c = JSON.parse(JSON.stringify(raneenConfig("en", { samples: false })));
    const clean = JSON.parse(JSON.stringify(sanitizeDesign(c))) as Record<string, unknown>;
    for (const k of ["theme", "nav", "cards", "sections", "footer", "announcement"]) expect(clean[k], k).toMatchObject(c[k]);
  });
  it("gives a merchant neither made-up products nor made-up reviews", () => {
    const c = raneenConfig("en", { samples: false });
    for (const s of c.sections) {
      if (s.type === "collection") expect(s.settings.productIds).toEqual([]);
      if (s.type === "reviews") expect([s.settings.items, s.settings.source]).toEqual([[], "ratings"]);
      if (s.type === "faq") expect(s.settings.items.every((r) => !r.a.en && !r.a.ar)).toBe(true);
    }
  });
  it("the collections follow his own categories, and a list of every product stays on the page", () => {
    const c = raneenConfig("en", { samples: false });
    const block = c.sections.find((s) => s.id === "collections");
    expect(block?.type === "tiles" && [block.settings.style, block.settings.auto, block.settings.items]).toEqual(["showcase", true, []]);
    const all = c.sections.find((s) => s.type === "products");
    expect([all?.id, all?.type === "products" && (all.settings.source ?? "all")]).toEqual(["products", "all"]);
  });
  it("never changes the default design", () => {
    const before = JSON.stringify(defaultConfig);
    raneenConfig("en", { samples: true }).sections.length = 0;
    expect(JSON.stringify(defaultConfig)).toBe(before);
  });
  it("keeps his own menu, contact details and pages when he puts it on, and leaves no sample page behind", () => {
    const cur = JSON.parse(JSON.stringify(defaultConfig)) as typeof defaultConfig;
    cur.nav.links = [{ en: "Wholesale", ar: "جملة", to: "page:77" }];
    cur.footer.email = "shop@example.com";
    const page = (id: number, en: string, ar: string) => ({ id, type: 0 as const, published: true, footer: true, title: { en, ar }, content: { en: "x", ar: "x" }, created: 1 });
    const mine = [page(77, "Wholesale", "جملة"), page(78, "Contact us", "تواصل معنا")];
    const built = raneenConfig("en", { samples: false });
    for (const out of [composeDesign(cur, lookOf(built), mine), adoptTheme(cur, built, mine)]) {
      expect(out.nav.links.map((l) => l.en)).toEqual(["Wholesale"]);
      expect(out.footer.email).toBe("shop@example.com");
      const links = linksIn(out);
      expect(links.some((l) => samplePageId(pageIdOf(l) ?? 0))).toBe(false);
      expect(links).toContain("page:78");
      expect(out.theme.primary).toBe(built.theme.primary);
    }
  });
  it("a merchant gets only CC0 photos without a product, and every sample picture is listed with its source", () => {
    const text = readFileSync(path.join(process.cwd(), "public/demo/raneen/SOURCES.md"), "utf8");
    const part = (title: string) => text.split(`## ${title}`)[1].split("\n## ")[0].split("\n").filter((l) => l.startsWith("| `"));
    const free = part("On a merchant's store");
    const sample = part("In the sample store only");
    const rowOf = (rows: string[], picture: string) => rows.find((r) => r.split("|")[1].includes(`\`${path.basename(picture, ".jpg")}\``));
    const his = picturesIn((["en", "ar"] as const).map((l) => raneenConfig(l, { samples: false })));
    expect(new Set(his).size).toBeGreaterThan(8);
    for (const p of his) {
      expect(p).toMatch(/\/free-[a-z0-9-]+\.jpg$/);
      expect(rowOf(free, p)?.split("|")[4].trim(), p).toMatch(/^CC0 1\.0 /);
      expect(rowOf(sample, p), p).toBeUndefined();
    }
    for (const p of picturesIn([raneenConfig("en", { samples: true }), raneenPages(), raneenProducts("en")])) {
      expect(p).toMatch(/\/(real|brand)-[a-z0-9-]+\.jpg$/);
      expect(rowOf(sample, p)?.split("|")[4].trim(), p).toMatch(/^(CC0 1\.0 |Burst "Shopify some rights reserved"|ours)/);
    }
  });
  it("shows only its own products in its tabs and picks", () => {
    const ids = new Set(raneenProducts("en").map((p) => p.id));
    const picked = [...JSON.stringify([raneenConfig("en", { samples: true }).sections, raneenPages()]).matchAll(/"productIds":\[([^\]]*)\]/g)].flatMap((m) => m[1].split(",").map(Number));
    expect(picked.length).toBeGreaterThan(8);
    for (const id of picked) expect(ids.has(id), String(id)).toBe(true);
  });
  it("gives each product a second picture, and every product and color picture is a file", () => {
    for (const p of raneenProducts("ar")) {
      expect(p.images, p.name).toHaveLength(2);
      for (const src of [...(p.images ?? []), ...(p.colours ?? []).flatMap((c) => c.images ?? [])]) expect(existsSync(path.join(process.cwd(), "public", src)), src).toBe(true);
      if (p.colours) expect(p.quantity).toBe(p.colours.reduce((n, c) => n + c.quantity, 0));
    }
  });
  it("shows a card for every type it sells, with a described product behind it and a sensible sale price", () => {
    for (const lang of ["en", "ar"] as const) {
      const list = raneenProducts(lang);
      const cards = raneenConfig(lang, { samples: true }).sections.flatMap((s) => (s.id === "types" && s.type === "tiles" ? s.settings.items : []));
      expect(cards).toHaveLength(6);
      expect(new Set(cards.map((k) => k.link))).toEqual(new Set([...list.map((p) => `cat:${p.category}`), "deals"]));
      for (const p of list) {
        expect(!!p.description, p.name).toBe(true);
        if (p.sale) expect(p.sale / (p.price ?? 1), p.name).toBeGreaterThan(0.7);
      }
    }
  });
});
