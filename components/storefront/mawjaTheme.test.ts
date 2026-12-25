/* The Mawja theme (a home electronics and audio store): nothing in it is dead, his own things stay when he puts it on, and it brings
   nothing of its sample store. */
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() },
  window: { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} },
});

const { mawjaConfig, mawjaProducts } = await import("./mawjaTheme");
const { mawjaPageId, mawjaPages } = await import("./mawjaPages");
const { defaultConfig, pageIdOf, samplePageId } = await import("./config");
const { adoptTheme, composeDesign, lookOf } = await import("../themes");
const { sanitizeDesign, sanitizePages } = await import("../safeDesign");

const linksIn = (v: unknown): string[] => {
  if (Array.isArray(v)) return v.flatMap(linksIn);
  if (!v || typeof v !== "object") return [];
  return Object.entries(v).flatMap(([k, x]) => ((k === "link" || k === "link2" || k === "to") && typeof x === "string" && x ? [x] : linksIn(x)));
};
const picturesIn = (v: unknown): string[] => [...JSON.stringify(v).matchAll(/"(\/demo\/[^"]+)"/g)].map((m) => m[1]);
/* texts written in one language only */
const halfWritten = (v: unknown): unknown[] => {
  if (Array.isArray(v)) return v.flatMap(halfWritten);
  if (!v || typeof v !== "object") return [];
  const o = v as Record<string, unknown>;
  if (typeof o.en === "string" && typeof o.ar === "string") return !!o.en.trim() === !!o.ar.trim() ? [] : [o];
  return Object.values(o).flatMap(halfWritten);
};
const linkOrder = (s: { type: string; settings: unknown }) => (s.settings as { items: { link: string }[] }).items.map((t) => t.link);
const both = [true, false] as const;

describe("Mawja", () => {
  it.each(both)("every link leads to a block of the page, the footer or one of its pages (samples: %s)", (samples) => {
    const c = mawjaConfig("en", { samples });
    const places = new Set([...c.sections.map((s) => s.id), "footer", ...(samples ? mawjaProducts("en").map((p) => `cat:${p.category}`) : [])]);
    const pages = new Set<number>(Object.values(mawjaPageId));
    for (const l of [...linksIn(c), ...linksIn(mawjaPages())]) {
      const id = pageIdOf(l);
      expect(id === null ? places.has(l) : pages.has(id), l).toBe(true);
    }
  });
  it("on a merchant's store the menu and the blocks stay on the home page", () => {
    const c = mawjaConfig("en", { samples: false });
    expect([...linksIn(c.nav), ...linksIn(c.sections)].filter((l) => pageIdOf(l) !== null)).toEqual([]);
  });
  it("has its pages, each with its own number in its range", () => {
    const ids = mawjaPages().map((p) => p.id);
    expect([...ids].sort()).toEqual(Object.values(mawjaPageId).sort());
    expect(ids.every((id) => id >= 9470 && id <= 9479 && samplePageId(id))).toBe(true);
  });
  it.each(both)("every picture is a file of the project (samples: %s)", (samples) => {
    const all = [...picturesIn(mawjaConfig("ar", { samples })), ...picturesIn(mawjaConfig("en", { samples })), ...picturesIn(mawjaPages()), ...picturesIn(mawjaProducts("ar"))];
    expect(all.length).toBeGreaterThan(3);
    for (const p of all) expect(existsSync(path.join(process.cwd(), "public", p)), p).toBe(true);
  });
  it("shows one picture of each sample product", () => {
    for (const p of mawjaProducts("en")) expect(p.images).toEqual([p.image]);
  });
  it("the sample shop opens with its categories, each with something in it, in both languages", () => {
    for (const lang of ["en", "ar"] as const) {
      const [types] = mawjaConfig(lang, { samples: true }).sections.filter((s) => s.id === "types");
      const has = new Set(mawjaProducts(lang).map((p) => `cat:${p.category}`));
      expect(types.type === "tiles" && types.settings.items.map((t) => t.link)).toEqual([...has].sort((a, b) => linkOrder(types).indexOf(a) - linkOrder(types).indexOf(b)));
    }
  });
  it("every sample product has its short line, its text and its maker", () => {
    for (const p of mawjaProducts("ar")) {
      expect(!!p.notes && !!p.description && !!p.brand, p.name).toBe(true);
    }
  });
  it("shows only products it has in its rows", () => {
    const has = new Set(mawjaProducts("en").map((p) => p.id));
    for (const s of mawjaConfig("en", { samples: true }).sections) {
      const ids = s.type === "collection" || s.type === "featured" ? (s.settings.productIds ?? []) : [];
      expect(ids.filter((id) => !has.has(id))).toEqual([]);
    }
  });
  it.each(both)("is written in both languages (samples: %s)", (samples) => {
    expect(halfWritten([mawjaConfig("en", { samples }), mawjaPages()])).toEqual([]);
  });
  it.each(both)("passes the check every saved design goes through with nothing taken out (samples: %s)", (samples) => {
    const c = JSON.parse(JSON.stringify(mawjaConfig("en", { samples })));
    const clean = JSON.parse(JSON.stringify(sanitizeDesign(c))) as Record<string, unknown>;
    for (const k of ["theme", "nav", "header", "cards", "cart", "productPage", "categoryPage", "sections", "footer", "announcement"]) expect(clean[k], k).toMatchObject(c[k]);
  });
  it("its pages pass the check of saved pages with every block kept", () => {
    const pages = JSON.parse(JSON.stringify(mawjaPages())) as { sections: unknown[] }[];
    const clean = JSON.parse(JSON.stringify(sanitizePages(pages))) as { sections?: unknown[] }[];
    expect(clean.map((p) => p.sections?.length ?? 0)).toEqual(pages.map((p) => p.sections.length));
  });
  it("gives a merchant neither made-up products nor made-up reviews", () => {
    for (const s of mawjaConfig("en", { samples: false }).sections) {
      if (s.type === "collection") expect(s.settings.productIds).toEqual([]);
      if (s.type === "featured") expect([s.settings.productIds, s.settings.source]).toEqual([undefined, "pinned"]);
      if (s.type === "tiles") expect(s.settings.items).toEqual([]);
      if (s.type === "reviews") expect([s.settings.items, s.settings.source]).toEqual([[], "ratings"]);
    }
  });
  it("says how many sample products each category has, and that is how many there are", () => {
    const [types] = mawjaConfig("en", { samples: true }).sections.filter((s) => s.id === "types");
    const list = mawjaProducts("en");
    for (const t of types.type === "tiles" ? types.settings.items : []) expect(parseInt(t.text?.en ?? "", 10), t.label.en).toBe(list.filter((p) => `cat:${p.category}` === t.link).length);
  });
  it("promises nothing on a merchant's store", () => {
    const c = mawjaConfig("en", { samples: false });
    expect(c.sections.map((s) => s.id).filter((id) => ["numbers", "faq", "articles", "makers", "points", "deals"].includes(id))).toEqual([]);
    expect(JSON.stringify(c.sections)).not.toMatch(/warranty|days|free|refund|%|ضمان|أيام|مجان|يومًا/i);
  });
  it("never changes the default design", () => {
    const before = JSON.stringify(defaultConfig);
    mawjaConfig("en", { samples: true }).sections.length = 0;
    expect(JSON.stringify(defaultConfig)).toBe(before);
  });
  it("keeps his own menu and contact details when he puts it on", () => {
    const cur = JSON.parse(JSON.stringify(defaultConfig)) as typeof defaultConfig;
    cur.nav.links = [{ en: "Wholesale", ar: "جملة", to: "page:77" }];
    cur.footer.email = "shop@example.com";
    const page = (id: number, en: string, ar: string) => ({ id, type: 0 as const, published: true, footer: true, title: { en, ar }, content: { en: "x", ar: "x" }, created: 1 });
    const mine = [page(77, "Wholesale", "جملة"), page(78, "Contact us", "تواصل معنا")];
    const built = mawjaConfig("en", { samples: false });
    for (const out of [composeDesign(cur, lookOf(built), mine), adoptTheme(cur, built, mine)]) {
      expect(out.nav.links.map((l) => l.en)).toEqual(["Wholesale"]);
      expect(out.footer.email).toBe("shop@example.com");
      expect(out.theme.primary).toBe(built.theme.primary);
      expect(linksIn(out.sections).some((l) => samplePageId(pageIdOf(l) ?? 0))).toBe(false);
    }
  });
});
