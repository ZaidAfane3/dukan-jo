/* The Atyab theme (free, in the theme store): nothing in it is dead on a merchant's store, his own things stay when he puts
   it on, and it brings nothing of its sample store. */
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() },
  window: { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} },
});

const { atyabConfig, atyabProducts } = await import("./atyabTheme");
const { atyabPageId, atyabPages } = await import("./atyabPages");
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

describe("Atyab", () => {
  it.each(both)("every link leads to a block of the page, the footer, one of its pages or a category it fills (samples: %s)", (samples) => {
    const c = atyabConfig("en", { samples });
    const kinds = new Set(samples ? atyabProducts("en").map((p) => `cat:${p.category}`) : []);
    const places = new Set([...c.sections.map((s) => s.id), "footer"]);
    const pages = new Set<number>(Object.values(atyabPageId));
    for (const l of [...linksIn(c), ...linksIn(atyabPages())]) {
      const id = pageIdOf(l);
      expect(id === null ? places.has(l) || kinds.has(l) : pages.has(id), l).toBe(true);
    }
  });
  it.each(both)("every picture is a file of the project (samples: %s)", (samples) => {
    const all = [...picturesIn(atyabConfig("ar", { samples })), ...picturesIn(atyabPages()), ...picturesIn(atyabProducts("ar"))];
    expect(all.length).toBeGreaterThan(3);
    for (const p of all) expect(existsSync(path.join(process.cwd(), "public", p)), p).toBe(true);
  });
  it("passes the check every saved design goes through with nothing taken out (it only gives the menu links a key)", () => {
    const c = JSON.parse(JSON.stringify(atyabConfig("en", { samples: false })));
    const clean = JSON.parse(JSON.stringify(sanitizeDesign(c))) as Record<string, unknown>;
    for (const k of ["theme", "nav", "cards", "sections", "footer", "announcement"]) expect(clean[k], k).toMatchObject(c[k]);
  });
  it("gives a merchant neither made-up products nor made-up reviews", () => {
    const c = atyabConfig("en", { samples: false });
    for (const s of c.sections) {
      if (s.type === "collection") expect(s.settings.productIds).toEqual([]);
      if (s.type === "reviews") expect([s.settings.items, s.settings.source]).toEqual([[], "ratings"]);
      if (s.type === "faq") expect(s.settings.items.every((r) => !r.a.en && !r.a.ar)).toBe(true);
    }
  });
  it("never changes the default design", () => {
    const before = JSON.stringify(defaultConfig);
    atyabConfig("en", { samples: true }).sections.length = 0;
    expect(JSON.stringify(defaultConfig)).toBe(before);
  });
  it("keeps his own menu, contact details and pages when he puts it on, and leaves no sample page behind", () => {
    const cur = JSON.parse(JSON.stringify(defaultConfig)) as typeof defaultConfig;
    cur.nav.links = [{ en: "Wholesale", ar: "جملة", to: "page:77" }];
    cur.footer.email = "shop@example.com";
    const page = (id: number, en: string, ar: string) => ({ id, type: 0 as const, published: true, footer: true, title: { en, ar }, content: { en: "x", ar: "x" }, created: 1 });
    const mine = [page(77, "Wholesale", "جملة"), page(78, "Contact us", "تواصل معنا")];
    const built = atyabConfig("en", { samples: false });
    for (const out of [composeDesign(cur, lookOf(built), mine), adoptTheme(cur, built, mine)]) {
      expect(out.nav.links.map((l) => l.en)).toEqual(["Wholesale"]);
      expect(out.footer.email).toBe("shop@example.com");
      const links = linksIn(out);
      expect(links.some((l) => samplePageId(pageIdOf(l) ?? 0))).toBe(false);
      expect(links).toContain("page:78");
      expect(out.theme.primary).toBe(built.theme.primary);
    }
  });
  it("gives a merchant no picture of a sample bottle", () => {
    for (const p of picturesIn(atyabConfig("en", { samples: false }))) expect(p).toMatch(/\/(cover-(smoke|night)|banner-peony|band-frankincense|soft-hydrangea|fresh-lavender|green|mint|t-(rose|amber|citrus|petals|incense|orange))\.jpg$/);
  });
  it("shows only its own products in its tabs and picks", () => {
    const ids = new Set(atyabProducts("en").map((p) => p.id));
    const picked = [...JSON.stringify([atyabConfig("en", { samples: true }).sections, atyabPages()]).matchAll(/"productIds":\[([^\]]*)\]/g)].flatMap((m) => m[1].split(",").map(Number));
    expect(picked.length).toBeGreaterThan(8);
    for (const id of picked) expect(ids.has(id), String(id)).toBe(true);
  });
  it("gives each burner two pictures and the rest one, all files, and counts its sizes", () => {
    for (const p of atyabProducts("ar")) {
      expect(p.images, p.name).toHaveLength(/burner-/.test(p.image ?? "") ? 2 : 1);
      for (const src of p.images ?? []) expect(existsSync(path.join(process.cwd(), "public", src)), src).toBe(true);
      if (p.sizes) expect(p.quantity).toBe(p.sizes.reduce((n, c) => n + c.quantity, 0));
    }
  });
  it("never puts a photo and a drawing in the same picked row", () => {
    const photo = new Set(atyabProducts("en").filter((p) => /\/burner-/.test(p.image ?? "")).map((p) => p.id));
    expect(photo.size).toBe(5);
    for (const m of JSON.stringify([atyabConfig("en", { samples: true }).sections, atyabPages()]).matchAll(/"productIds":\[([^\]]+)\]/g)) expect(new Set(m[1].split(",").map((id) => photo.has(Number(id)))).size, m[1]).toBe(1);
    expect(atyabProducts("en").filter((p) => p.sale && photo.has(p.id))).toEqual([]);
  });
  it("fills every category of its row, with notes, a description and a sensible sale price", () => {
    for (const lang of ["en", "ar"] as const) {
      const list = atyabProducts(lang);
      const kinds = atyabConfig(lang, { samples: true }).sections.flatMap((s) => (s.id === "categories" && s.type === "tiles" ? s.settings.items : []));
      expect(kinds).toHaveLength(8);
      for (const k of kinds) expect(list.some((p) => `cat:${p.category}` === k.link), k.link).toBe(true);
      for (const p of list) {
        expect(!!p.notes && !!p.description, p.name).toBe(true);
        if (p.sale) expect(p.sale / (p.price ?? 1), p.name).toBeGreaterThan(0.7);
      }
    }
  });
});
