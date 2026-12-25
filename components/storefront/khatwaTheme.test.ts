/* The Khatwa theme: nothing in it is dead on a merchant's store, his own things stay when he puts it on, and it brings
   nothing of its sample store. It reads the theme's own files, so it does not need the theme to be in the theme store. */
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() },
  window: { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} },
});

const { khatwaConfig, khatwaProducts } = await import("./khatwaTheme");
const { khatwaPageId, khatwaPages } = await import("./khatwaPages");
const { defaultConfig, pageIdOf, samplePageId } = await import("./config");
const { adoptTheme, composeDesign, lookOf } = await import("../themes");
const { sanitizeDesign } = await import("../safeDesign");

const linksIn = (v: unknown): string[] => {
  if (Array.isArray(v)) return v.flatMap(linksIn);
  if (!v || typeof v !== "object") return [];
  return Object.entries(v).flatMap(([k, x]) => ((k === "link" || k === "link2" || k === "to") && typeof x === "string" && x ? [x] : linksIn(x)));
};
const picturesIn = (v: unknown): string[] => [...JSON.stringify(v).matchAll(/"(\/(?:demo|themes)\/[^"]+)"/g)].map((m) => m[1]);
/* every text of the design that is written in two languages */
const textsIn = (v: unknown): { en: string; ar: string }[] => {
  if (Array.isArray(v)) return v.flatMap(textsIn);
  if (!v || typeof v !== "object") return [];
  const o = v as Record<string, unknown>;
  return [...(typeof o.en === "string" && typeof o.ar === "string" ? [{ en: o.en, ar: o.ar }] : []), ...Object.values(o).flatMap(textsIn)];
};
const both = [true, false] as const;

describe("Khatwa", () => {
  it.each(both)("every link leads to a block of the page, the footer or one of its pages (samples: %s)", (samples) => {
    const c = khatwaConfig("en", { samples });
    /* (a link to a category names one the sample products are in) */
    const places = new Set([...c.sections.map((s) => s.id), "footer", ...(samples ? khatwaProducts("en").map((p) => `cat:${p.category}`) : [])]);
    const pages = new Set<number>(Object.values(khatwaPageId));
    for (const l of [...linksIn(c), ...linksIn(khatwaPages())]) {
      const id = pageIdOf(l);
      expect(id === null ? places.has(l) : pages.has(id), l).toBe(true);
    }
  });
  it("has a page for each of its ids, in its own range, and each can be reached from another place", () => {
    const pages = khatwaPages();
    expect(pages.map((p) => p.id).sort()).toEqual(Object.values(khatwaPageId).sort());
    const links = new Set([...linksIn(khatwaConfig("en", { samples: true })), ...linksIn(pages)]);
    for (const p of pages) {
      expect(p.id >= 9260 && p.id <= 9269).toBe(true);
      expect(links.has(`page:${p.id}`), p.title.en).toBe(true);
    }
  });
  it("without samples the menu, the cover and the blocks stay on the home page", () => {
    const c = khatwaConfig("en", { samples: false });
    expect(linksIn([c.nav, c.sections]).filter((l) => pageIdOf(l) !== null)).toEqual([]);
    expect(c.pageBlocks?.product ?? []).toEqual([]);
  });
  it.each(both)("every picture is a file of the project (samples: %s)", (samples) => {
    const all = [...picturesIn(khatwaConfig("ar", { samples })), ...picturesIn(khatwaPages()), ...picturesIn(khatwaProducts("ar"))];
    expect(all.length).toBeGreaterThan(3);
    for (const p of all) expect(existsSync(path.join(process.cwd(), "public", p)), p).toBe(true);
  });
  it("every product its tabs name is one of its products, and the stock of a product with sizes is that of its sizes", () => {
    const ids = new Set(khatwaProducts("en").map((p) => p.id));
    for (const s of khatwaConfig("en", { samples: true }).sections)
      if (s.type === "products") for (const t of [s.settings, ...(s.settings.tabs ?? [])]) for (const id of t.productIds ?? []) expect(ids.has(id), String(id)).toBe(true);
    for (const p of khatwaProducts("en").filter((x) => x.sizes)) expect((p.sizes ?? []).reduce((a, s) => a + s.quantity, 0), p.name).toBe(p.quantity);
  });
  it.each(both)("passes the check every saved design goes through with nothing taken out (samples: %s)", (samples) => {
    const c = JSON.parse(JSON.stringify(khatwaConfig("en", { samples })));
    const clean = JSON.parse(JSON.stringify(sanitizeDesign(c))) as Record<string, unknown>;
    /* (it only gives the menu links a key) */
    for (const k of ["theme", "nav", "cards", "sections", "footer", "announcement", ...(samples ? ["pageBlocks"] : [])]) expect(clean[k], k).toMatchObject(c[k]);
  });
  it("gives a merchant neither made-up products nor made-up reviews, and no words that name shoes or numbers", () => {
    const c = khatwaConfig("en", { samples: false });
    for (const s of c.sections) {
      if (s.type === "collection") expect(s.settings.productIds).toEqual([]);
      if (s.type === "tiles") expect(s.settings.items).toEqual([]);
      if (s.type === "reviews") expect([s.settings.items, s.settings.source]).toEqual([[], "ratings"]);
      if (s.type === "faq") expect(s.settings.items.every((r) => !r.a.en && !r.a.ar)).toBe(true);
    }
    for (const t of textsIn([c.nav, c.announcement, c.sections, c.footer])) {
      expect(t.en).not.toMatch(/shoe|pair|\bsole|canvas|leather|\d/i);
      expect(t.ar).not.toMatch(/حذاء|أحذية|جلد|[\d٠-٩]/);
    }
  });
  it.each(both)("every text is written in both languages (samples: %s)", (samples) => {
    for (const t of textsIn([khatwaConfig("en", { samples }).nav, khatwaConfig("en", { samples }).sections, khatwaPages()])) expect(!!t.en.trim(), JSON.stringify(t)).toBe(!!t.ar.trim());
  });
  it("has nothing left of a road counted in kilometers", () => {
    const all = JSON.stringify([khatwaConfig("en", { samples: true }), khatwaConfig("en", { samples: false }), khatwaPages(), khatwaProducts("en"), khatwaProducts("ar")]);
    expect(all).not.toMatch(/\bkm\b|kilomet|كيلو/i);
  });
  it("never changes the default design", () => {
    const before = JSON.stringify(defaultConfig);
    khatwaConfig("en", { samples: true }).sections.length = 0;
    expect(JSON.stringify(defaultConfig)).toBe(before);
  });
  it("keeps his own menu, contact details and pages when he puts it on, and leaves no sample page behind", () => {
    const cur = JSON.parse(JSON.stringify(defaultConfig)) as typeof defaultConfig;
    cur.nav.links = [{ en: "Wholesale", ar: "جملة", to: "page:77" }];
    cur.footer.email = "shop@example.com";
    const page = (id: number, en: string, ar: string) => ({ id, type: 0 as const, published: true, footer: true, title: { en, ar }, content: { en: "x", ar: "x" }, created: 1 });
    const mine = [page(77, "Wholesale", "جملة"), page(78, "Contact us", "تواصل معنا")];
    const built = khatwaConfig("en", { samples: false });
    for (const out of [composeDesign(cur, lookOf(built), mine), adoptTheme(cur, built, mine)]) {
      expect(out.nav.links.map((l) => l.en)).toEqual(["Wholesale"]);
      expect(out.footer.email).toBe("shop@example.com");
      const links = linksIn(out);
      expect(links.some((l) => samplePageId(pageIdOf(l) ?? 0))).toBe(false);
      expect(links).toContain("page:78");
      expect(out.theme.primary).toBe(built.theme.primary);
    }
  });
});
