/* The Souq theme (free, in the theme store): nothing in it is dead on a merchant's store, his own things stay when he puts
   it on, and it brings nothing of its sample store. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() },
  window: { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} },
});

const { souqConfig, souqProducts } = await import("./souqTheme");
const { souqPageId, souqPages } = await import("./souqPages");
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
/* SOURCES.md, one part for each kind of licence: the names of our files each part lists */
const parts = readFileSync(path.join(process.cwd(), "public/demo/souq/SOURCES.md"), "utf8").split(/^## /m);
const part = (start: string) => parts.find((p) => p.startsWith(start)) ?? "";
const listed = (start: string) => new Set([...part(start).matchAll(/^\| (`.*?) \| /gm)].flatMap((m) => [...m[1].matchAll(/`([^`]+)`/g)].map((x) => x[1])));
const free = listed("Public domain"), sampleOnly = listed("Shopify");
const nameOf = (p: string) => path.basename(p, ".jpg");

describe("Souq", () => {
  it.each(both)("every link leads to a block of the page, the footer, one of its pages or a category it fills (samples: %s)", (samples) => {
    const c = souqConfig("en", { samples });
    const kinds = new Set(samples ? souqProducts("en").map((p) => `cat:${p.category}`) : []);
    const places = new Set([...c.sections.map((s) => s.id), "footer"]);
    const pages = new Set<number>(Object.values(souqPageId));
    for (const l of [...linksIn(c), ...linksIn(souqPages())]) {
      const id = pageIdOf(l);
      expect(id === null ? places.has(l) || kinds.has(l) : pages.has(id), l).toBe(true);
    }
  });
  it.each(both)("every picture is a file of the project (samples: %s)", (samples) => {
    const all = [...picturesIn(souqConfig("ar", { samples })), ...picturesIn(souqPages()), ...picturesIn(souqProducts("ar"))];
    expect(all.length).toBeGreaterThan(3);
    for (const p of all) expect(existsSync(path.join(process.cwd(), "public", p)), p).toBe(true);
  });
  it("passes the check every saved design goes through with nothing taken out (it only gives the menu links a key)", () => {
    const c = JSON.parse(JSON.stringify(souqConfig("en", { samples: false })));
    const clean = JSON.parse(JSON.stringify(sanitizeDesign(c))) as Record<string, unknown>;
    for (const k of ["theme", "nav", "cards", "sections", "footer", "announcement"]) expect(clean[k], k).toMatchObject(c[k]);
  });
  it("gives a merchant neither made-up products nor made-up reviews", () => {
    const c = souqConfig("en", { samples: false });
    for (const s of c.sections) {
      if (s.type === "collection") expect(s.settings.productIds).toEqual([]);
      if (s.type === "reviews") expect([s.settings.items, s.settings.source]).toEqual([[], "ratings"]);
      if (s.type === "faq") expect(s.settings.items.every((r) => !r.a.en && !r.a.ar)).toBe(true);
    }
  });
  it("never changes the default design", () => {
    const before = JSON.stringify(defaultConfig);
    souqConfig("en", { samples: true }).sections.length = 0;
    expect(JSON.stringify(defaultConfig)).toBe(before);
  });
  it("keeps his own menu, contact details and pages when he puts it on, and leaves no sample page behind", () => {
    const cur = JSON.parse(JSON.stringify(defaultConfig)) as typeof defaultConfig;
    cur.nav.links = [{ en: "Wholesale", ar: "جملة", to: "page:77" }];
    cur.footer.email = "shop@example.com";
    const page = (id: number, en: string, ar: string) => ({ id, type: 0 as const, published: true, footer: true, title: { en, ar }, content: { en: "x", ar: "x" }, created: 1 });
    const mine = [page(77, "Wholesale", "جملة"), page(78, "Contact us", "تواصل معنا")];
    const built = souqConfig("en", { samples: false });
    for (const out of [composeDesign(cur, lookOf(built), mine), adoptTheme(cur, built, mine)]) {
      expect(out.nav.links.map((l) => l.en)).toEqual(["Wholesale"]);
      expect(out.footer.email).toBe("shop@example.com");
      const links = linksIn(out);
      expect(links.some((l) => samplePageId(pageIdOf(l) ?? 0))).toBe(false);
      expect(links).toContain("page:78");
      expect(out.theme.primary).toBe(built.theme.primary);
    }
  });
  it("gives a merchant only public domain photos, and no picture of a sample product", () => {
    const products = new Set(souqProducts("en").flatMap((p) => p.images ?? []));
    const his = picturesIn(souqConfig("en", { samples: false }));
    expect(his.length).toBeGreaterThan(3);
    for (const p of his) {
      expect(free.has(nameOf(p)) && !sampleOnly.has(nameOf(p)), p).toBe(true);
      expect(products.has(p), p).toBe(false);
    }
  });
  it("shows only photos that SOURCES.md lists with an author, a page and a licence, or as made by AI, and none of the old drawings", () => {
    const ai = new Set([...part("Made by AI").matchAll(/`([a-z0-9-]+)`/g)].map((m) => m[1]));
    for (const lang of ["en", "ar"] as const)
      for (const p of [...picturesIn(souqConfig(lang, { samples: true })), ...picturesIn(souqProducts(lang)), ...picturesIn(souqPages())]) expect(free.has(nameOf(p)) || sampleOnly.has(nameOf(p)) || ai.has(nameOf(p)), p).toBe(true);
    for (const row of [...(part("Public domain") + part("Shopify")).matchAll(/^\| `.*$/gm)].map((m) => m[0].split(" | "))) {
      expect(row).toHaveLength(5);
      expect(row.every((c) => c.trim().length > 1) && /https:\/\//.test(row[4]), row[1]).toBe(true);
    }
    for (const row of part("Public domain").matchAll(/^\| `.*$/gm)) expect(row[0]).toMatch(/CC0/);
  });
  it("shows only its own products in its tabs and picks", () => {
    const ids = new Set(souqProducts("en").map((p) => p.id));
    const picked = [...JSON.stringify([souqConfig("en", { samples: true }).sections, souqPages()]).matchAll(/"productIds":\[([^\]]*)\]/g)].flatMap((m) => m[1].split(",").map(Number));
    expect(picked.length).toBeGreaterThan(8);
    for (const id of picked) expect(ids.has(id), String(id)).toBe(true);
  });
  it("gives each product two pictures, and a stock that is the sum of its sizes", () => {
    for (const p of souqProducts("ar")) {
      expect(p.images, p.name).toHaveLength(2);
      for (const src of [...(p.images ?? []), ...(p.colours ?? []).flatMap((c) => c.images ?? [])]) expect(existsSync(path.join(process.cwd(), "public", src)), src).toBe(true);
      if (p.sizes) expect(p.quantity).toBe(p.sizes.reduce((n, c) => n + (c.quantity ?? 0), 0));
      if (p.colours) expect(p.quantity).toBe(p.colours.reduce((n, c) => n + c.quantity, 0));
    }
  });
  it("sells at least two products of every kind, with specs, a description and a sensible sale price", () => {
    for (const lang of ["en", "ar"] as const) {
      const list = souqProducts(lang);
      const kinds = souqConfig(lang, { samples: true }).sections.flatMap((s) => (s.id === "categories" && s.type === "tiles" ? s.settings.items : []));
      expect(kinds).toHaveLength(6);
      for (const k of kinds) expect(list.filter((p) => `cat:${p.category}` === k.link).length, k.link).toBeGreaterThanOrEqual(2);
      for (const p of list) {
        expect(!!p.notes && !!p.description, p.name).toBe(true);
        if (p.sale) expect(p.sale / (p.price ?? 1), p.name).toBeGreaterThan(0.7);
      }
    }
  });
});
