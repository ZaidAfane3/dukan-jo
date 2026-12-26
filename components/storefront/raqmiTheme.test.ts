/* The Raqmi theme (a store for digital cards): nothing in it is dead, his own things stay when he puts it on, and it brings
   nothing of its sample store. */
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() },
  window: { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} },
});

const { raqmiConfig, raqmiProducts } = await import("./raqmiTheme");
const { raqmiPageId, raqmiPages } = await import("./raqmiPages");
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

describe("Raqmi", () => {
  it.each(both)("every link leads to a block of the page, the footer or one of its pages (samples: %s)", (samples) => {
    const c = raqmiConfig("en", { samples });
    const places = new Set([...c.sections.map((s) => s.id), "footer", ...(samples ? raqmiProducts("en").map((p) => `cat:${p.category}`) : [])]);
    const pages = new Set<number>(Object.values(raqmiPageId));
    for (const l of [...linksIn(c), ...linksIn(raqmiPages())]) {
      const id = pageIdOf(l);
      expect(id === null ? places.has(l) : pages.has(id), l).toBe(true);
    }
  });
  it("on a merchant's store the menu and the blocks stay on the home page", () => {
    const c = raqmiConfig("en", { samples: false });
    expect([...linksIn(c.nav), ...linksIn(c.sections)].filter((l) => pageIdOf(l) !== null)).toEqual([]);
  });
  it("has its pages, each with its own number in its range", () => {
    const ids = raqmiPages().map((p) => p.id);
    expect([...ids].sort()).toEqual(Object.values(raqmiPageId).sort());
    expect(ids.every((id) => id >= 9440 && id <= 9449 && samplePageId(id))).toBe(true);
  });
  it.each(both)("every picture is a file of the project (samples: %s)", (samples) => {
    const all = [...picturesIn(raqmiConfig("ar", { samples })), ...picturesIn(raqmiPages()), ...picturesIn(raqmiProducts("ar"))];
    expect(all.length).toBeGreaterThan(3);
    for (const p of all) expect(existsSync(path.join(process.cwd(), "public", p)), p).toBe(true);
  });
  it("every sample card has a second picture for its page, and the small cards keep still", () => {
    expect(raqmiConfig("en", { samples: true }).cards.hoverImage).toBe(false);
    for (const p of raqmiProducts("en")) expect(p.images).toEqual([p.image, String(p.image).replace(".jpg", "-near.jpg")]);
  });
  it("the sample shop opens with its kinds of cards, each with something in it, in both languages", () => {
    for (const lang of ["en", "ar"] as const) {
      const [types] = raqmiConfig(lang, { samples: true }).sections.filter((s) => s.id === "types");
      const has = new Set(raqmiProducts(lang).map((p) => `cat:${p.category}`));
      expect(types.type === "tiles" && types.settings.items.map((t) => t.link)).toEqual([...has].sort((a, b) => linkOrder(types).indexOf(a) - linkOrder(types).indexOf(b)));
    }
  });
  it("every sample card says what it is and has some in stock", () => {
    for (const p of raqmiProducts("ar")) {
      expect(!!p.notes && !!p.description, p.name).toBe(true);
      expect(p.quantity).toBeGreaterThan(0);
    }
  });
  it("shows only products it has in its tabs and picks", () => {
    const has = new Set(raqmiProducts("en").map((p) => p.id));
    for (const s of raqmiConfig("en", { samples: true }).sections) {
      const ids = s.type === "hero" ? (s.settings.cardIds ?? []) : s.type === "products" ? (s.settings.tabs ?? []).flatMap((t) => t.productIds ?? []) : s.type === "collection" ? s.settings.productIds : [];
      expect(ids.filter((id) => !has.has(id))).toEqual([]);
    }
  });
  it.each(both)("is written in both languages (samples: %s)", (samples) => {
    expect(halfWritten([raqmiConfig("en", { samples }), raqmiPages()])).toEqual([]);
  });
  it.each(both)("passes the check every saved design goes through with nothing taken out (samples: %s)", (samples) => {
    const c = JSON.parse(JSON.stringify(raqmiConfig("en", { samples })));
    const clean = JSON.parse(JSON.stringify(sanitizeDesign(c))) as Record<string, unknown>;
    for (const k of ["theme", "nav", "header", "cards", "cart", "productPage", "categoryPage", "sections", "footer", "announcement"]) expect(clean[k], k).toMatchObject(c[k]);
  });
  it("its pages pass the check of saved pages with every block kept", () => {
    const pages = JSON.parse(JSON.stringify(raqmiPages())) as { sections: unknown[] }[];
    const clean = JSON.parse(JSON.stringify(sanitizePages(pages))) as { sections?: unknown[] }[];
    expect(clean.map((p) => p.sections?.length ?? 0)).toEqual(pages.map((p) => p.sections.length));
  });
  it("gives a merchant neither made-up products nor made-up reviews", () => {
    for (const s of raqmiConfig("en", { samples: false }).sections) {
      if (s.type === "collection") expect(s.settings.productIds).toEqual([]);
      if (s.type === "products") expect(s.settings.tabs).toBeUndefined();
      if (s.type === "tiles") expect(s.settings.items).toEqual([]);
      if (s.type === "hero") expect(s.settings.cardIds).toBeUndefined();
      if (s.type === "reviews") expect([s.settings.items, s.settings.source]).toEqual([[], "ratings"]);
    }
  });
  it("keeps the blocks with made-up facts to the sample store", () => {
    const ids = raqmiConfig("en", { samples: false }).sections.map((x) => x.id);
    for (const id of ["types", "posters", "numbers", "note", "squares", "latest", "longer"]) expect(ids).not.toContain(id);
    const faq = raqmiConfig("en", { samples: false }).sections.find((x) => x.type === "faq");
    expect(faq?.type === "faq" && faq.settings.items).toEqual([]);
  });
  it("never changes the default design", () => {
    const before = JSON.stringify(defaultConfig);
    raqmiConfig("en", { samples: true }).sections.length = 0;
    expect(JSON.stringify(defaultConfig)).toBe(before);
  });
  it("keeps his own menu and contact details when he puts it on", () => {
    const cur = JSON.parse(JSON.stringify(defaultConfig)) as typeof defaultConfig;
    cur.nav.links = [{ en: "Wholesale", ar: "جملة", to: "page:77" }];
    cur.footer.email = "shop@example.com";
    const page = (id: number, en: string, ar: string) => ({ id, type: 0 as const, published: true, footer: true, title: { en, ar }, content: { en: "x", ar: "x" }, created: 1 });
    const mine = [page(77, "Wholesale", "جملة"), page(78, "Contact us", "تواصل معنا")];
    const built = raqmiConfig("en", { samples: false });
    for (const out of [composeDesign(cur, lookOf(built), mine), adoptTheme(cur, built, mine)]) {
      expect(out.nav.links.map((l) => l.en)).toEqual(["Wholesale"]);
      expect(out.footer.email).toBe("shop@example.com");
      expect(out.theme.primary).toBe(built.theme.primary);
      expect(linksIn(out.sections).some((l) => samplePageId(pageIdOf(l) ?? 0))).toBe(false);
    }
  });
});
