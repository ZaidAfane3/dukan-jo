/* The Ghosn theme (oils, balms and skin care): nothing in it is dead on a merchant's store, his own things stay when he puts it
   on, and it brings nothing of its sample store. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() },
  window: { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} },
});

const { ghosnConfig, ghosnProducts } = await import("./ghosnTheme");
const { ghosnPageId, ghosnPages } = await import("./ghosnPages");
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

describe("Ghosn", () => {
  it.each(both)("every link leads to a block of the page, the footer, one of its pages or a category it fills (samples: %s)", (samples) => {
    const c = ghosnConfig("en", { samples });
    const kinds = new Set(samples ? ghosnProducts("en").map((p) => `cat:${p.category}`) : []);
    const places = new Set([...c.sections.map((s) => s.id), "footer"]);
    const pages = new Set<number>(Object.values(ghosnPageId));
    for (const l of [...linksIn(c), ...linksIn(ghosnPages())]) {
      const id = pageIdOf(l);
      expect(id === null ? places.has(l) || kinds.has(l) : pages.has(id), l).toBe(true);
    }
  });
  it.each(both)("every picture is a file of the project (samples: %s)", (samples) => {
    const all = [...picturesIn(ghosnConfig("ar", { samples })), ...picturesIn(ghosnPages()), ...picturesIn(ghosnProducts("ar"))];
    expect(all.length).toBeGreaterThan(3);
    for (const p of all) expect(existsSync(path.join(process.cwd(), "public", p)), p).toBe(true);
  });
  it("passes the check every saved design goes through with nothing taken out (it only gives the menu links a key)", () => {
    const c = JSON.parse(JSON.stringify(ghosnConfig("en", { samples: false })));
    const clean = JSON.parse(JSON.stringify(sanitizeDesign(c))) as Record<string, unknown>;
    for (const k of ["theme", "nav", "cards", "sections", "footer", "announcement"]) expect(clean[k], k).toMatchObject(c[k]);
  });
  it("gives a merchant neither made-up products nor made-up reviews", () => {
    const c = ghosnConfig("en", { samples: false });
    for (const s of c.sections) {
      if (s.type === "collection") expect(s.settings.productIds).toEqual([]);
      if (s.type === "reviews") expect([s.settings.items, s.settings.source]).toEqual([[], "ratings"]);
      if (s.type === "faq") expect(s.settings.items.every((r) => !r.a.en && !r.a.ar)).toBe(true);
    }
  });
  it("never changes the default design", () => {
    const before = JSON.stringify(defaultConfig);
    ghosnConfig("en", { samples: true }).sections.length = 0;
    expect(JSON.stringify(defaultConfig)).toBe(before);
  });
  it("keeps his own menu, contact details and pages when he puts it on, and leaves no sample page behind", () => {
    const cur = JSON.parse(JSON.stringify(defaultConfig)) as typeof defaultConfig;
    cur.nav.links = [{ en: "Wholesale", ar: "جملة", to: "page:77" }];
    cur.footer.email = "shop@example.com";
    const page = (id: number, en: string, ar: string) => ({ id, type: 0 as const, published: true, footer: true, title: { en, ar }, content: { en: "x", ar: "x" }, created: 1 });
    const mine = [page(77, "Wholesale", "جملة"), page(78, "Contact us", "تواصل معنا")];
    const built = ghosnConfig("en", { samples: false });
    for (const out of [composeDesign(cur, lookOf(built), mine), adoptTheme(cur, built, mine)]) {
      expect(out.nav.links.map((l) => l.en)).toEqual(["Wholesale"]);
      expect(out.footer.email).toBe("shop@example.com");
      const links = linksIn(out);
      expect(links.some((l) => samplePageId(pageIdOf(l) ?? 0))).toBe(false);
      expect(links).toContain("page:78");
      expect(out.theme.primary).toBe(built.theme.primary);
    }
  });
  it("gives a merchant only photos in the public domain, with no sample product in them", () => {
    const list = readFileSync(path.join(process.cwd(), "public/demo/ghosn/SOURCES.md"), "utf8").split("\n");
    const rowOf = (name: string) => list.find((l) => l.startsWith("|") && l.includes(`\`${name}\``)) ?? "";
    for (const lang of ["en", "ar"] as const)
      for (const p of picturesIn(ghosnConfig(lang, { samples: false }))) {
        expect(p).toMatch(/\/(cover-leaves(-two)?|dark-[a-z]+|light-branches)\.jpg$/);
        expect(rowOf(path.basename(p, ".jpg")), p).toMatch(/\| CC0/);
      }
  });
  it("names the photographer and the licence of every photo it shows", () => {
    const list = readFileSync(path.join(process.cwd(), "public/demo/ghosn/SOURCES.md"), "utf8");
    const all = [...picturesIn(both.map((samples) => (["en", "ar"] as const).map((l) => ghosnConfig(l, { samples })))), ...picturesIn(ghosnPages()), ...picturesIn(ghosnProducts("en"))];
    for (const p of new Set(all)) if (p.endsWith(".jpg")) expect(list, p).toContain(`\`${path.basename(p, ".jpg")}\``);
  });
  it("on a merchant's store the menu and the blocks stay on the home page", () => {
    const c = ghosnConfig("en", { samples: false });
    expect([...linksIn(c.nav), ...linksIn(c.sections)].filter((l) => pageIdOf(l) !== null)).toEqual([]);
  });
  it("has its pages, each with its own number in its range", () => {
    const ids = ghosnPages().map((p) => p.id);
    expect([...ids].sort()).toEqual(Object.values(ghosnPageId).sort());
    expect(ids.every((id) => id >= 9340 && id <= 9349 && samplePageId(id))).toBe(true);
  });
  it("shows only its own products in its lists and picks", () => {
    const ids = new Set(ghosnProducts("en").map((p) => p.id));
    const picked = [...JSON.stringify([ghosnConfig("en", { samples: true }).sections, ghosnPages()]).matchAll(/"productIds":\[([^\]]*)\]/g)].flatMap((m) => m[1].split(",").map(Number));
    expect(picked.length).toBeGreaterThan(8);
    for (const id of picked) expect(ids.has(id), String(id)).toBe(true);
  });
  it("sells at least two products of every kind, each with two pictures, a size, its ingredients and a sensible sale price", () => {
    for (const lang of ["en", "ar"] as const) {
      const list = ghosnProducts(lang);
      const kinds = ghosnConfig(lang, { samples: true }).sections.flatMap((s) => (s.id === "categories" && s.type === "tiles" ? s.settings.items : []));
      expect(kinds).toHaveLength(6);
      const own = kinds.filter((k) => k.link !== "products");
      expect(own).toHaveLength(4);
      for (const k of own) expect(list.filter((p) => `cat:${p.category}` === k.link).length, k.link).toBeGreaterThanOrEqual(2);
      for (const p of list) {
        expect(p.images, p.name).toHaveLength(2);
        expect(!!p.notes && !!p.description, p.name).toBe(true);
        if (p.sale) expect(p.sale / (p.price ?? 1), p.name).toBeGreaterThan(0.7);
      }
    }
  });
  it("promises no cure in any of its words", () => {
    const said = JSON.stringify([(["en", "ar"] as const).map((l) => [ghosnConfig(l, { samples: true }), ghosnConfig(l, { samples: false }), ghosnProducts(l)]), ghosnPages()]);
    expect(said).not.toMatch(/\b(cures?|heals?|treats?|anti-?aging)\b|يشفي|يعالج|شفاء|علاج فعال/i);
  });
});
