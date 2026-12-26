/* The Hadiya theme (flowers and gifts): nothing in it is dead, the words on its rose can be read, a merchant's own things stay
   when he puts it on, and it brings nothing of its sample shop. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() },
  window: { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} },
});

const { HADIYA_BLUSH, HADIYA_ROSE, hadiyaConfig, hadiyaProducts } = await import("./hadiyaTheme");
const { hadiyaPageId, hadiyaPages } = await import("./hadiyaPages");
const { onColor } = await import("./parts");
const { inkOnFill } = await import("./sectionBase");
const { defaultConfig, pageIdOf, samplePageId } = await import("./config");
const { adoptTheme, composeDesign, lookOf } = await import("../themes");
const { sanitizeDesign, sanitizePages } = await import("../safeDesign");

const linksIn = (v: unknown): string[] => {
  if (Array.isArray(v)) return v.flatMap(linksIn);
  if (!v || typeof v !== "object") return [];
  return Object.entries(v).flatMap(([k, x]) => ((k === "link" || k === "to") && typeof x === "string" && x ? [x] : linksIn(x)));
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
const langs = ["en", "ar"] as const;

describe("Hadiya", () => {
  it.each([...langs.flatMap((l) => both.map((s) => [l, s] as const))])("every link leads to a block, a category, the footer or one of its pages (%s, samples: %s)", (lang, samples) => {
    const c = hadiyaConfig(lang, { samples });
    const things = samples ? hadiyaProducts(lang).flatMap((p) => (p.categories ?? []).map((x) => `cat:${x}`)) : [];
    const places = new Set([...c.sections.map((s) => s.id), "footer", ...things]);
    const pages = new Set<number>(Object.values(hadiyaPageId));
    for (const l of [...linksIn(c), ...linksIn(hadiyaPages())]) {
      const id = pageIdOf(l);
      expect(id === null ? places.has(l) : pages.has(id), l).toBe(true);
    }
  });
  it("on a merchant's store the menu and the blocks stay on the home page", () => {
    const c = hadiyaConfig("en", { samples: false });
    expect([...linksIn(c.nav), ...linksIn(c.sections)].filter((l) => pageIdOf(l) !== null)).toEqual([]);
  });
  it("opens with a picture that has no words, and white words can be read on its rose", () => {
    const [line, cover] = hadiyaConfig("ar", { samples: false }).sections;
    expect(line.type).toBe("ribbon");
    expect(cover.type === "hero" && [cover.settings.title.ar, cover.settings.button.ar, cover.settings.backgrounds.length]).toEqual(["", "", 1]);
    expect(inkOnFill(hadiyaConfig("ar", { samples: false }).theme, HADIYA_ROSE)).toBe("#ffffff");
    expect(onColor(HADIYA_BLUSH)).not.toBe("#ffffff");
  });
  it("has its pages, each with its own number in its range", () => {
    const ids = hadiyaPages().map((p) => p.id);
    expect([...ids].sort()).toEqual(Object.values(hadiyaPageId).sort());
    expect(ids.every((id) => id >= 9310 && id <= 9319 && samplePageId(id))).toBe(true);
  });
  it.each(both)("every picture is a file of the project (samples: %s)", (samples) => {
    const all = [...picturesIn(hadiyaConfig("ar", { samples })), ...picturesIn(hadiyaPages()), ...picturesIn(hadiyaProducts("ar"))];
    for (const p of all) expect(existsSync(path.join(process.cwd(), "public", p)), p).toBe(true);
  });
  it("lists where every picture of the sample shop comes from, and gives a merchant none of them", () => {
    const listed = readFileSync(path.join(process.cwd(), "public/demo/hadiya/SOURCES.md"), "utf8").split("\n").filter((l) => l.includes("CC0") || l.includes("made by AI"));
    const shown = [...picturesIn(hadiyaConfig("ar", { samples: true })), ...picturesIn(hadiyaPages()), ...picturesIn(hadiyaProducts("ar"))];
    for (const p of shown) expect(listed.some((l) => l.includes(`\`${path.basename(p)}\``)), p).toBe(true);
    expect(picturesIn(hadiyaConfig("ar", { samples: false })).filter((p) => shown.includes(p))).toEqual([]);
  });
  it("every category and occasion of the sample shop has something in it", () => {
    for (const lang of langs) {
      const has = new Set(hadiyaProducts(lang).flatMap((p) => (p.categories ?? []).map((x) => `cat:${x}`)));
      const tiles = hadiyaConfig(lang, { samples: true }).sections.flatMap((s) => (s.type === "tiles" ? s.settings.items.map((t) => t.link) : []));
      expect(new Set(tiles)).toEqual(has);
    }
  });
  it("shows only products it has in its rows and tabs, and what an offer says is the product's own price", () => {
    const products = hadiyaProducts("en");
    const has = new Set(products.map((p) => p.id));
    for (const s of hadiyaConfig("en", { samples: true }).sections) {
      const ids = s.type === "collection" ? s.settings.productIds : s.type === "products" ? [...(s.settings.productIds ?? []), ...(s.settings.tabs ?? []).flatMap((t) => t.productIds ?? [])] : [];
      expect(ids.filter((id) => !has.has(id))).toEqual([]);
      if (s.type !== "text" || !s.id.startsWith("offer-")) continue;
      const p = products.find((x) => (x.images ?? []).includes(s.settings.image ?? ""));
      expect(`cat:${p?.category}`).toBe(s.settings.link);
      expect(s.settings.body.en).toContain(`${p?.sale} JOD instead of ${p?.price}`);
    }
  });
  it("the tab of discounted products holds only discounted ones", () => {
    const tabs = hadiyaConfig("en", { samples: true }).sections.find((s) => s.id === "tabs");
    const sale = new Set(hadiyaProducts("en").filter((p) => p.sale).map((p) => p.id));
    expect(tabs?.type === "products" && new Set(tabs.settings.tabs?.[0].productIds)).toEqual(sale);
  });
  it.each(both)("is written in both languages (samples: %s)", (samples) => {
    expect(halfWritten([hadiyaConfig("en", { samples }), hadiyaPages()])).toEqual([]);
  });
  it.each(both)("passes the check every saved design goes through with nothing taken out (samples: %s)", (samples) => {
    const c = JSON.parse(JSON.stringify(hadiyaConfig("en", { samples })));
    const clean = JSON.parse(JSON.stringify(sanitizeDesign(c))) as Record<string, unknown>;
    for (const k of ["theme", "nav", "header", "cards", "cart", "productPage", "categoryPage", "sections", "footer", "announcement"]) expect(clean[k], k).toMatchObject(c[k]);
  });
  it("its pages pass the check of saved pages with every block kept", () => {
    const pages = JSON.parse(JSON.stringify(hadiyaPages())) as { sections: unknown[] }[];
    const clean = JSON.parse(JSON.stringify(sanitizePages(pages))) as { sections?: unknown[] }[];
    expect(clean.map((p) => p.sections?.length ?? 0)).toEqual(pages.map((p) => p.sections.length));
  });
  it("gives a merchant no made-up products, categories, numbers or names", () => {
    const c = hadiyaConfig("ar", { samples: false });
    for (const s of c.sections) {
      if (s.type === "collection") expect([s.settings.productIds, s.settings.source]).toEqual([[], "pinned"]);
      if (s.type === "products") expect(s.settings.tabs).toBeUndefined();
      if (s.type === "tiles") expect(s.settings.items).toEqual([]);
    }
    expect(JSON.stringify([c.sections, c.nav, c.footer.about])).not.toMatch(/\d ?(JOD|دينار)|٪|هدية"|Hadiya"/);
  });
  it("never changes the default design", () => {
    const before = JSON.stringify(defaultConfig);
    hadiyaConfig("en", { samples: true }).sections.length = 0;
    expect(JSON.stringify(defaultConfig)).toBe(before);
  });
  it("keeps his own menu and contact details when he puts it on", () => {
    const cur = JSON.parse(JSON.stringify(defaultConfig)) as typeof defaultConfig;
    cur.nav.links = [{ en: "Wholesale", ar: "جملة", to: "page:77" }];
    cur.footer.email = "shop@example.com";
    const page = (id: number, en: string, ar: string) => ({ id, type: 0 as const, published: true, footer: true, title: { en, ar }, content: { en: "x", ar: "x" }, created: 1 });
    const mine = [page(77, "Wholesale", "جملة"), page(78, "Contact us", "تواصل معنا")];
    const built = hadiyaConfig("en", { samples: false });
    for (const out of [composeDesign(cur, lookOf(built), mine), adoptTheme(cur, built, mine)]) {
      expect(out.nav.links.map((l) => l.en)).toEqual(["Wholesale"]);
      expect(out.footer.email).toBe("shop@example.com");
      expect(out.theme.primary).toBe(HADIYA_ROSE);
      expect(linksIn(out.sections).some((l) => samplePageId(pageIdOf(l) ?? 0))).toBe(false);
    }
  });
});
