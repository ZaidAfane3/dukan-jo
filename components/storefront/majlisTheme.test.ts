/* The Majlis theme (free, in the theme store): nothing in it is dead on a merchant's store, his own things stay when he puts
   it on, and it brings nothing of its sample store. */
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() },
  window: { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} },
});

const { majlisConfig, majlisProducts } = await import("./majlisTheme");
const { majlisPageId, majlisPages } = await import("./majlisPages");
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

describe("Majlis", () => {
  it.each(both)("every link leads to a block of the page, the footer or one of its pages (samples: %s)", (samples) => {
    const c = majlisConfig("en", { samples });
    const places = new Set([...c.sections.map((s) => s.id), "footer"]);
    const pages = new Set<number>(Object.values(majlisPageId));
    for (const l of [...linksIn(c), ...linksIn(majlisPages())]) {
      const id = pageIdOf(l);
      expect(l.startsWith("cat:") ? samples : id === null ? places.has(l) : pages.has(id), l).toBe(true);
    }
  });
  it.each(both)("every picture is a file of the project (samples: %s)", (samples) => {
    const all = [...picturesIn(majlisConfig("ar", { samples })), ...picturesIn(majlisPages()), ...picturesIn(majlisProducts("ar"))];
    expect(all.length).toBeGreaterThan(3);
    for (const p of all) expect(existsSync(path.join(process.cwd(), "public", p)), p).toBe(true);
  });
  it("passes the check every saved design goes through with nothing taken out (it only gives the menu links a key)", () => {
    const c = JSON.parse(JSON.stringify(majlisConfig("en", { samples: false })));
    const clean = JSON.parse(JSON.stringify(sanitizeDesign(c))) as Record<string, unknown>;
    for (const k of ["theme", "nav", "cards", "sections", "footer", "announcement"]) expect(clean[k], k).toMatchObject(c[k]);
  });
  it("gives a merchant neither made-up products nor made-up reviews", () => {
    const c = majlisConfig("en", { samples: false });
    for (const s of c.sections) {
      if (s.type === "collection") expect(s.settings.productIds).toEqual([]);
      if (s.type === "reviews") expect([s.settings.items, s.settings.source]).toEqual([[], "ratings"]);
      if (s.type === "faq") expect(s.settings.items.every((r) => !r.a.en && !r.a.ar)).toBe(true);
    }
  });
  it("never changes the default design", () => {
    const before = JSON.stringify(defaultConfig);
    majlisConfig("en", { samples: true }).sections.length = 0;
    expect(JSON.stringify(defaultConfig)).toBe(before);
  });
  it("keeps his own menu, contact details and pages when he puts it on, and leaves no sample page behind", () => {
    const cur = JSON.parse(JSON.stringify(defaultConfig)) as typeof defaultConfig;
    cur.nav.links = [{ en: "Wholesale", ar: "جملة", to: "page:77" }];
    cur.footer.email = "shop@example.com";
    const page = (id: number, en: string, ar: string) => ({ id, type: 0 as const, published: true, footer: true, title: { en, ar }, content: { en: "x", ar: "x" }, created: 1 });
    const mine = [page(77, "Wholesale", "جملة"), page(78, "Contact us", "تواصل معنا")];
    const built = majlisConfig("en", { samples: false });
    for (const out of [composeDesign(cur, lookOf(built), mine), adoptTheme(cur, built, mine)]) {
      expect(out.nav.links.map((l) => l.en)).toEqual(["Wholesale"]);
      expect(out.footer.email).toBe("shop@example.com");
      const links = linksIn(out);
      expect(links.some((l) => samplePageId(pageIdOf(l) ?? 0))).toBe(false);
      expect(links).toContain("page:78");
      expect(out.theme.primary).toBe(built.theme.primary);
    }
  });
  it("has a sample product in every category its links name, in both languages", () => {
    for (const lang of ["en", "ar"] as const) {
      const has = new Set(majlisProducts(lang).map((p) => `cat:${p.category}`));
      const named = linksIn(majlisConfig(lang, { samples: true })).filter((l) => l.startsWith("cat:"));
      expect(named.length).toBeGreaterThan(5);
      for (const l of named) expect(has.has(l), l).toBe(true);
    }
  });
  it("names no furniture in a merchant's own words, whatever he sells", () => {
    /* the names of the theme looks (cartTable) are not his words */
    const c = majlisConfig("en", { samples: false });
    expect(JSON.stringify({ ...c, theme: { ...c.theme, fx: [] } })).not.toMatch(/sofa|chair|furniture|table|lamp|كنب|كرسي|أثاث|طاول|مصباح/i);
  });
});
