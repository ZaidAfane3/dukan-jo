/* The Safra theme (trips and travel services): nothing in it is dead, his own things stay when he puts it on, and it brings
   nothing of its sample store. */
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() },
  window: { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} },
});

const { safraConfig, safraProducts } = await import("./safraTheme");
const { safraPageId, safraPages } = await import("./safraPages");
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
const both = [true, false] as const;

describe("Safra", () => {
  it.each(both)("every link leads to a block of the page, the footer or one of its pages (samples: %s)", (samples) => {
    const c = safraConfig("en", { samples });
    const places = new Set([...c.sections.map((s) => s.id), "footer", ...(samples ? safraProducts("en").map((p) => `cat:${p.category}`) : [])]);
    const pages = new Set<number>(Object.values(safraPageId));
    for (const l of [...linksIn(c), ...linksIn(safraPages())]) {
      const id = pageIdOf(l);
      expect(id === null ? places.has(l) : pages.has(id), l).toBe(true);
    }
  });
  it("on a merchant's store the menu and the blocks stay on the home page", () => {
    const c = safraConfig("en", { samples: false });
    expect([...linksIn(c.nav), ...linksIn(c.sections)].filter((l) => pageIdOf(l) !== null)).toEqual([]);
  });
  it("has its pages, each with its own number in its range", () => {
    const ids = safraPages().map((p) => p.id);
    expect([...ids].sort()).toEqual(Object.values(safraPageId).sort());
    expect(ids.every((id) => id >= 9450 && id <= 9459 && samplePageId(id))).toBe(true);
  });
  it.each(both)("every picture is a file of the project (samples: %s)", (samples) => {
    const all = [...picturesIn(safraConfig("ar", { samples })), ...picturesIn(safraPages()), ...picturesIn(safraProducts("ar"))];
    expect(all.length).toBeGreaterThan(3);
    for (const p of all) expect(existsSync(path.join(process.cwd(), "public", p)), p).toBe(true);
  });
  it("every sample trip says where and how long, what it includes, and has a price and a place in one of its kinds", () => {
    for (const lang of ["en", "ar"] as const) {
      const kinds = new Set(safraConfig(lang, { samples: true }).nav.links.map((l) => l.to));
      for (const p of safraProducts(lang)) {
        expect(!!p.notes && !!p.description && (p.price ?? 0) > 0, p.name).toBe(true);
        expect(kinds.has(`cat:${p.category}`), p.name).toBe(true);
      }
    }
  });
  it("shows only trips it has in its rows and tabs", () => {
    const has = new Set(safraProducts("en").map((p) => p.id));
    const ids = safraConfig("en", { samples: true }).sections.flatMap((s) => (s.type === "collection" ? s.settings.productIds : s.type === "products" ? [...(s.settings.productIds ?? []), ...(s.settings.tabs ?? []).flatMap((x) => x.productIds ?? [])] : []));
    expect(ids.length).toBeGreaterThan(20);
    expect(ids.filter((id) => !has.has(id))).toEqual([]);
  });
  it.each(both)("is written in both languages (samples: %s)", (samples) => {
    expect(halfWritten([safraConfig("en", { samples }), safraPages()])).toEqual([]);
  });
  it.each(both)("passes the check every saved design goes through with nothing taken out (samples: %s)", (samples) => {
    const c = JSON.parse(JSON.stringify(safraConfig("en", { samples })));
    const clean = JSON.parse(JSON.stringify(sanitizeDesign(c))) as Record<string, unknown>;
    for (const k of ["theme", "nav", "header", "cards", "cart", "productPage", "categoryPage", "sections", "footer", "announcement"]) expect(clean[k], k).toMatchObject(c[k]);
  });
  it("its pages pass the check of saved pages with every block kept", () => {
    const pages = JSON.parse(JSON.stringify(safraPages())) as { sections: unknown[] }[];
    const clean = JSON.parse(JSON.stringify(sanitizePages(pages))) as { sections?: unknown[] }[];
    expect(clean.map((p) => p.sections?.length ?? 0)).toEqual(pages.map((p) => p.sections.length));
  });
  it("gives a merchant neither made-up products nor made-up reviews", () => {
    for (const s of safraConfig("en", { samples: false }).sections) {
      if (s.type === "collection") expect(s.settings.productIds).toEqual([]);
      if (s.type === "products") expect(s.settings.tabs).toBeUndefined();
      if (s.type === "tiles") expect(s.settings.items).toEqual([]);
      /* boxes, questions and opening hours would be made up: they are his to write */
      expect(["perks", "faq", "reviews"], s.id).not.toContain(s.type);
    }
  });
  it("never changes the default design", () => {
    const before = JSON.stringify(defaultConfig);
    safraConfig("en", { samples: true }).sections.length = 0;
    expect(JSON.stringify(defaultConfig)).toBe(before);
  });
  it("keeps his own menu and contact details when he puts it on", () => {
    const cur = JSON.parse(JSON.stringify(defaultConfig)) as typeof defaultConfig;
    cur.nav.links = [{ en: "Wholesale", ar: "جملة", to: "page:77" }];
    cur.footer.email = "shop@example.com";
    const page = (id: number, en: string, ar: string) => ({ id, type: 0 as const, published: true, footer: true, title: { en, ar }, content: { en: "x", ar: "x" }, created: 1 });
    const mine = [page(77, "Wholesale", "جملة"), page(78, "Contact us", "تواصل معنا")];
    const built = safraConfig("en", { samples: false });
    for (const out of [composeDesign(cur, lookOf(built), mine), adoptTheme(cur, built, mine)]) {
      expect(out.nav.links.map((l) => l.en)).toEqual(["Wholesale"]);
      expect(out.footer.email).toBe("shop@example.com");
      expect(out.theme.primary).toBe(built.theme.primary);
      expect(linksIn(out.sections).some((l) => samplePageId(pageIdOf(l) ?? 0))).toBe(false);
    }
  });
});
