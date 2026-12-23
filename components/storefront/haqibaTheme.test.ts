/* The Haqiba theme (a bag store): nothing in it is dead, his own things stay when he puts it on, and it brings
   nothing of its sample store. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() },
  window: { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} },
});

const { haqibaConfig, haqibaProducts } = await import("./haqibaTheme");
const { haqibaPageId, haqibaPages } = await import("./haqibaPages");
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

describe("Haqiba", () => {
  it.each(both)("every link leads to a block of the page, the footer or one of its pages (samples: %s)", (samples) => {
    const c = haqibaConfig("en", { samples });
    const places = new Set([...c.sections.map((s) => s.id), "footer", ...(samples ? haqibaProducts("en").map((p) => `cat:${p.category}`) : [])]);
    const pages = new Set<number>(Object.values(haqibaPageId));
    for (const l of [...linksIn(c), ...linksIn(haqibaPages())]) {
      const id = pageIdOf(l);
      expect(id === null ? places.has(l) : pages.has(id), l).toBe(true);
    }
  });
  it("on a merchant's store the menu and the blocks stay on the home page", () => {
    const c = haqibaConfig("en", { samples: false });
    expect([...linksIn(c.nav), ...linksIn(c.sections)].filter((l) => pageIdOf(l) !== null)).toEqual([]);
  });
  it("has its pages, each with its own number in its range", () => {
    const ids = haqibaPages().map((p) => p.id);
    expect([...ids].sort()).toEqual(Object.values(haqibaPageId).sort());
    expect(ids.every((id) => id >= 9390 && id <= 9399 && samplePageId(id))).toBe(true);
  });
  it.each(both)("every picture is a file of the project (samples: %s)", (samples) => {
    const all = [...picturesIn(haqibaConfig("ar", { samples })), ...picturesIn(haqibaPages()), ...picturesIn(haqibaProducts("ar"))];
    expect(all.length).toBeGreaterThan(3);
    for (const p of all) expect(existsSync(path.join(process.cwd(), "public", p)), p).toBe(true);
  });
  it("shows each sample piece closer under the cursor", () => {
    expect(haqibaConfig("en", { samples: true }).cards.hoverImage).toBe(true);
    for (const p of haqibaProducts("en")) expect(p.images).toEqual([p.image, String(p.image).replace(".jpg", "-2.jpg")]);
  });
  it("names the author, page and licence of every photo, and gives a merchant only the public domain ones", () => {
    const text = readFileSync(path.join(process.cwd(), "public/demo/haqiba/SOURCES.md"), "utf8");
    const rows = new Map<string, { author: string; page: string; licence: string; use: string }>(
      text
        .split(/\r?\n/)
        .filter((l) => /^\| [\w-]+\.jpg \|/.test(l))
        .map((l) => l.split("|").map((x) => x.trim()))
        .map(([, file, , author, page, licence, use]) => [`/demo/haqiba/${file}`, { author, page, licence, use }] as const),
    );
    const shown = (["en", "ar"] as const).flatMap((l) => picturesIn([haqibaConfig(l, { samples: true }), haqibaProducts(l), haqibaPages()]));
    const given = (["en", "ar"] as const).flatMap((l) => picturesIn(haqibaConfig(l, { samples: false })));
    expect(given.length).toBeGreaterThan(8);
    for (const p of [...shown, ...given]) {
      const row = rows.get(p);
      expect(row, p).toBeDefined();
      expect(row?.author && row.page.startsWith("https://") && row.licence, p).toBeTruthy();
      expect(["merchants", "sample only"], p).toContain(row?.use);
    }
    for (const p of given) expect(rows.get(p)?.use, p).toBe("merchants");
    for (const [p, row] of rows) if (row.use === "merchants") expect(row.licence.startsWith("CC0"), p).toBe(true);
  });
  it("claims no leather for a bag whose photo does not say so", () => {
    expect(JSON.stringify([haqibaProducts("en"), haqibaProducts("ar"), haqibaConfig("en", { samples: true }), haqibaPages()])).not.toMatch(/leather|جلد/i);
  });
  it("every category the sample shop shows has products, in both languages", () => {
    for (const lang of ["en", "ar"] as const) {
      const has = new Set(haqibaProducts(lang).map((p) => `cat:${p.category}`));
      const shown = haqibaConfig(lang, { samples: true }).sections.flatMap((s) => (s.type === "tiles" ? linkOrder(s) : []));
      expect(shown.length).toBe(7);
      expect(new Set(shown)).toEqual(has);
    }
  });
  it("every sample piece has its short line and its description", () => {
    for (const p of haqibaProducts("ar")) expect(!!p.notes && !!p.description, p.name).toBe(true);
  });
  it("shows only products it has in its tabs and rows", () => {
    const has = new Set(haqibaProducts("en").map((p) => p.id));
    for (const s of haqibaConfig("en", { samples: true }).sections) {
      const ids = s.type === "collection" ? s.settings.productIds : s.type === "products" ? (s.settings.tabs ?? []).flatMap((t) => t.productIds ?? []) : [];
      expect(ids.filter((id) => !has.has(id))).toEqual([]);
    }
  });
  it.each(both)("is written in both languages (samples: %s)", (samples) => {
    expect(halfWritten([haqibaConfig("en", { samples }), haqibaPages()])).toEqual([]);
  });
  it.each(both)("passes the check every saved design goes through with nothing taken out (samples: %s)", (samples) => {
    const c = JSON.parse(JSON.stringify(haqibaConfig("en", { samples })));
    const clean = JSON.parse(JSON.stringify(sanitizeDesign(c))) as Record<string, unknown>;
    for (const k of ["theme", "nav", "header", "cards", "cart", "productPage", "categoryPage", "sections", "footer", "announcement"]) expect(clean[k], k).toMatchObject(c[k]);
  });
  it("its pages pass the check of saved pages with every block kept", () => {
    const pages = JSON.parse(JSON.stringify(haqibaPages())) as { sections: unknown[] }[];
    const clean = JSON.parse(JSON.stringify(sanitizePages(pages))) as { sections?: unknown[] }[];
    expect(clean.map((p) => p.sections?.length ?? 0)).toEqual(pages.map((p) => p.sections.length));
  });
  it("gives a merchant no made-up products, categories, reviews or answers", () => {
    for (const s of haqibaConfig("en", { samples: false }).sections) {
      expect(["collection", "reviews", "faq", "slides"]).not.toContain(s.type);
      if (s.type === "products") expect(s.settings.tabs).toBeUndefined();
      if (s.type === "tiles") expect(s.settings.items).toEqual([]);
    }
  });
  it("its words on a merchant's store name no kind of product", () => {
    const c = haqibaConfig("en", { samples: false });
    const words = (v: unknown): string[] => (Array.isArray(v) ? v.flatMap(words) : v && typeof v === "object" ? ("en" in v && "ar" in v ? [String(v.en), String(v.ar)] : Object.values(v).flatMap(words)) : []);
    /* a link to one of the sample pages is his own page of that kind, or left out */
    const own = (c.footer.columns ?? []).map((x) => ({ ...x, links: x.links?.filter((l) => pageIdOf(l.link ?? "") === null) }));
    const said = words([c.sections, c.nav, c.announcement, c.footer.about, own]);
    expect(said.length).toBeGreaterThan(30);
    expect(said.filter((w) => /bag|leather|clutch|strap|حقيب|حقائب|جلد|كلتش|حزام/i.test(w))).toEqual([]);
  });
  it("never changes the default design", () => {
    const before = JSON.stringify(defaultConfig);
    haqibaConfig("en", { samples: true }).sections.length = 0;
    expect(JSON.stringify(defaultConfig)).toBe(before);
  });
  it("keeps his own menu and contact details when he puts it on", () => {
    const cur = JSON.parse(JSON.stringify(defaultConfig)) as typeof defaultConfig;
    cur.nav.links = [{ en: "Wholesale", ar: "جملة", to: "page:77" }];
    cur.footer.email = "shop@example.com";
    const page = (id: number, en: string, ar: string) => ({ id, type: 0 as const, published: true, footer: true, title: { en, ar }, content: { en: "x", ar: "x" }, created: 1 });
    const mine = [page(77, "Wholesale", "جملة"), page(78, "Contact us", "تواصل معنا")];
    const built = haqibaConfig("en", { samples: false });
    for (const out of [composeDesign(cur, lookOf(built), mine), adoptTheme(cur, built, mine)]) {
      expect(out.nav.links.map((l) => l.en)).toEqual(["Wholesale"]);
      expect(out.footer.email).toBe("shop@example.com");
      expect(out.theme.primary).toBe(built.theme.primary);
      expect(linksIn(out.sections).some((l) => samplePageId(pageIdOf(l) ?? 0))).toBe(false);
    }
  });
});
