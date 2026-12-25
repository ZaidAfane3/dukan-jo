/* The Farha theme (children's clothes and toys): nothing in it is dead on a merchant's store, his own things
   stay when he puts it on, and it brings nothing of its sample store. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() },
  window: { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} },
});

const { farhaConfig, farhaProducts } = await import("./farhaTheme");
const { farhaPageId, farhaPages } = await import("./farhaPages");
const { defaultConfig, pageIdOf, samplePageId } = await import("./config");
const { adoptTheme, composeDesign, lookOf } = await import("../themes");
const { sanitizeDesign } = await import("../safeDesign");

const linksIn = (v: unknown): string[] => {
  if (Array.isArray(v)) return v.flatMap(linksIn);
  if (!v || typeof v !== "object") return [];
  return Object.entries(v).flatMap(([k, x]) => ((k === "link" || k === "link2" || k === "to") && typeof x === "string" && x ? [x] : linksIn(x)));
};
const picturesIn = (v: unknown): string[] => [...JSON.stringify(v).matchAll(/"(\/(?:demo|themes)\/[^"]+)"/g)].map((m) => m[1]);
const isFile = (p: string) => existsSync(path.join(process.cwd(), "public", p));
const both = [true, false] as const;
/* the row of a photo in the list of sources (the old drawings under it have no rows) */
const sources = readFileSync(path.join(process.cwd(), "public/demo/farha/SOURCES.md"), "utf8");
const rowOf = (p: string) => sources.split(/\r?\n/).find((l) => l.startsWith("|") && l.includes(`\`${path.basename(p, ".jpg")}\``)) ?? "";

describe("Farha", () => {
  it.each(both)("every link leads to a block of the page, the footer, one of its pages or a category it fills (samples: %s)", (samples) => {
    for (const lang of ["en", "ar"] as const) {
      const c = farhaConfig(lang, { samples });
      const kinds = new Set(samples ? farhaProducts(lang).map((p) => `cat:${p.category}`) : []);
      const places = new Set([...c.sections.map((s) => s.id), "footer"]);
      const pages = new Set<number>(Object.values(farhaPageId));
      for (const l of [...linksIn(c), ...linksIn(farhaPages())]) {
        const id = pageIdOf(l);
        expect(id === null ? places.has(l) || kinds.has(l) : pages.has(id), l).toBe(true);
      }
    }
  });
  it.each(both)("every picture is a file of the project (samples: %s)", (samples) => {
    const all = [...picturesIn(farhaConfig("ar", { samples })), ...picturesIn(farhaPages()), ...picturesIn(farhaProducts("ar"))];
    expect(all.length).toBeGreaterThan(3);
    for (const p of all) expect(isFile(p), p).toBe(true);
  });
  it.each(both)("passes the check every saved design goes through with nothing taken out (samples: %s)", (samples) => {
    const c = JSON.parse(JSON.stringify(farhaConfig("en", { samples })));
    const clean = JSON.parse(JSON.stringify(sanitizeDesign(c))) as Record<string, unknown>;
    for (const k of ["theme", "header", "nav", "cards", "sections", "footer", "announcement", "cart", "productPage", "categoryPage"]) expect(clean[k], k).toMatchObject(c[k]);
  });
  it("gives a merchant no made-up products, reviews or brands, and shows his own logo", () => {
    const c = farhaConfig("en", { samples: false });
    for (const s of c.sections) {
      expect(JSON.stringify(s)).not.toContain("productIds");
      if (s.type === "reviews") expect([s.settings.items, s.settings.source]).toEqual([[], "ratings"]);
      if (s.type === "tiles") expect(s.settings.items).toEqual([]);
    }
    expect(c.identity.showLogo).toBe(true);
  });
  it("gives a merchant only public domain photos (CC0), with no sample product in them", () => {
    for (const lang of ["en", "ar"] as const) {
      const his = picturesIn(farhaConfig(lang, { samples: false }));
      expect(his).toHaveLength(4);
      const sold = new Set(farhaProducts(lang).flatMap((p) => p.images ?? []));
      for (const p of his) {
        expect(sold.has(p), p).toBe(false);
        expect(rowOf(p), p).toMatch(/\| CC0/);
      }
    }
  });
  it("names the photographer, the licence and the page of every photo it shows", () => {
    const all = [...both.flatMap((samples) => picturesIn(farhaConfig("en", { samples }))), ...picturesIn(farhaPages()), ...picturesIn(farhaProducts("en"))];
    for (const p of new Set(all.filter((x) => !/\/brand-\d\.jpg$/.test(x)))) expect(rowOf(p), p).toMatch(/\| (CC0|Shopify some rights reserved)[^|]*\| https:\/\/\S+ \|$|made by AI/);
  });
  it("shows no old drawing", () => {
    const old = sources.split("## Old drawings")[1] ?? "";
    expect(old).toContain("`raincoat`");
    for (const p of picturesIn([both.map((samples) => farhaConfig("ar", { samples })), farhaPages(), farhaProducts("ar")])) expect(old, p).not.toContain(`\`${path.basename(p, ".jpg")}\``);
  });
  it("never changes the default design", () => {
    const before = JSON.stringify(defaultConfig);
    farhaConfig("en", { samples: true }).sections.length = 0;
    expect(JSON.stringify(defaultConfig)).toBe(before);
  });
  it("keeps his own menu, contact details and pages when he puts it on, and leaves no sample page behind", () => {
    const cur = JSON.parse(JSON.stringify(defaultConfig)) as typeof defaultConfig;
    cur.nav.links = [{ en: "Wholesale", ar: "جملة", to: "page:77" }];
    cur.footer.email = "shop@example.com";
    const page = (id: number, en: string, ar: string) => ({ id, type: 0 as const, published: true, footer: true, title: { en, ar }, content: { en: "x", ar: "x" }, created: 1 });
    const mine = [page(77, "Wholesale", "جملة"), page(78, "About us", "من نحن")];
    const built = farhaConfig("en", { samples: false });
    for (const out of [composeDesign(cur, lookOf(built), mine), adoptTheme(cur, built, mine)]) {
      expect(out.nav.links.map((l) => l.en)).toEqual(["Wholesale"]);
      expect(out.footer.email).toBe("shop@example.com");
      const links = linksIn(out);
      expect(links.some((l) => samplePageId(pageIdOf(l) ?? 0))).toBe(false);
      expect(links).toContain("page:78");
      expect(out.theme.buttonColor).toBe(built.theme.buttonColor);
    }
  });
  it("shows only its own products in its rows", () => {
    const ids = new Set(farhaProducts("en").map((p) => p.id));
    const picked = [...JSON.stringify(farhaConfig("en", { samples: true }).sections).matchAll(/"productIds":\[([^\]]*)\]/g)].flatMap((m) => m[1].split(",").map(Number));
    expect(picked.length).toBeGreaterThan(8);
    for (const id of picked) expect(ids.has(id), String(id)).toBe(true);
  });
  it("sells at least two products of every kind, each with two pictures, words and a sensible sale price", () => {
    for (const lang of ["en", "ar"] as const) {
      const list = farhaProducts(lang);
      expect(new Set(list.map((p) => p.id)).size).toBe(list.length);
      const kinds = farhaConfig(lang, { samples: true }).nav.links.map((l) => l.to);
      expect(kinds).toHaveLength(5);
      for (const k of kinds) expect(list.filter((p) => `cat:${p.category}` === k).length, k).toBeGreaterThanOrEqual(2);
      for (const p of list) {
        expect(!!p.notes && !!p.description, p.name).toBe(true);
        expect(p.images, p.name).toHaveLength(1);
        for (const src of [...(p.images ?? []), ...(p.colours ?? []).flatMap((c) => c.images ?? [])]) expect(isFile(src), src).toBe(true);
        if (p.colours) expect(p.quantity).toBe(p.colours.reduce((n, c) => n + c.quantity, 0));
        if (p.sale) expect(p.sale / (p.price ?? 1), p.name).toBeGreaterThan(0.7);
      }
    }
  });
});
