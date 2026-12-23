/* The Nada theme (free, in the theme store): nothing in it is dead on a merchant's store, his own things stay when he puts
   it on, it brings nothing of its sample store, and no word promises a result for skin or lips. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() },
  window: { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} },
});

const { nadaConfig, nadaProducts } = await import("./nadaTheme");
const { nadaPageId, nadaPages } = await import("./nadaPages");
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
const langs = ["en", "ar"] as const;

describe("Nada", () => {
  it.each(both)("every link leads to a block of the page, the footer, one of its kinds or one of its pages (samples: %s)", (samples) => {
    for (const lang of langs) {
      const c = nadaConfig(lang, { samples });
      const places = new Set([...c.sections.map((s) => s.id), "footer", ...(samples ? nadaProducts(lang).map((p) => `cat:${p.category}`) : [])]);
      const pages = new Set<number>(Object.values(nadaPageId));
      for (const l of [...linksIn(c), ...linksIn(nadaPages())]) {
        const id = pageIdOf(l);
        expect(id === null ? places.has(l) : pages.has(id), `${lang} ${l}`).toBe(true);
      }
    }
  });
  it("its page ids are its own (9270 to 9279)", () => {
    const ids = nadaPages().map((p) => p.id);
    expect(new Set(ids).size).toBe(10);
    for (const id of ids) expect(id >= 9270 && id <= 9279 && samplePageId(id)).toBe(true);
  });
  it.each(both)("every picture is a file of the project (samples: %s)", (samples) => {
    const all = [...picturesIn(nadaConfig("ar", { samples })), ...picturesIn(nadaPages()), ...picturesIn(nadaProducts("ar"))];
    expect(all.length).toBeGreaterThan(20);
    for (const p of all) expect(existsSync(path.join(process.cwd(), "public", p)), p).toBe(true);
  });
  it("passes the check every saved design goes through with nothing taken out (it only gives the menu links a key)", () => {
    const c = JSON.parse(JSON.stringify(nadaConfig("en", { samples: false })));
    const clean = JSON.parse(JSON.stringify(sanitizeDesign(c))) as Record<string, unknown>;
    for (const k of ["theme", "nav", "cards", "cart", "productPage", "identity", "sections", "footer", "announcement"]) expect(clean[k], k).toMatchObject(c[k]);
  });
  it("gives a merchant neither made-up products, kinds, reviews nor answers", () => {
    const c = nadaConfig("en", { samples: false });
    for (const s of c.sections) {
      if (s.type === "collection") expect(s.settings.productIds).toEqual([]);
      if (s.type === "products") expect([s.settings.tabs, s.settings.productIds]).toEqual([undefined, undefined]);
      if (s.type === "reviews") expect([s.settings.items, s.settings.source]).toEqual([[], "ratings"]);
      if (s.type === "faq") expect(s.settings.items.every((r) => !r.a.en && !r.a.ar)).toBe(true);
      if (["kinds", "sets", "read"].includes(s.id) && s.type === "tiles") expect(s.settings.items).toEqual([]);
    }
    expect(linksIn(c).some((l) => l.startsWith("cat:"))).toBe(false);
  });
  it("gives a merchant only CC0 pictures with no product in them, and words that fit any store", () => {
    const c = nadaConfig("en", { samples: false });
    for (const p of picturesIn(c)) expect(p).toMatch(/\/free-[a-z]+\.jpg$/);
    expect(JSON.stringify([c.sections, c.nav, c.announcement, c.footer.about])).not.toMatch(/cream|serum|cleans|makeup|perfume|hair|skin|soap|bath|balm|\blips?\b|كريم|سيروم|غسول|مكياج|بشرة|الشعر|عطر|صابون|استحمام|شفا/i);
  });
  it("never changes the default design", () => {
    const before = JSON.stringify(defaultConfig);
    nadaConfig("en", { samples: true }).sections.length = 0;
    expect(JSON.stringify(defaultConfig)).toBe(before);
  });
  it("keeps his own logo, menu, contact details and pages when he puts it on, and leaves no sample page behind", () => {
    const cur = JSON.parse(JSON.stringify(defaultConfig)) as typeof defaultConfig;
    cur.nav.links = [{ en: "Wholesale", ar: "جملة", to: "page:77" }];
    cur.footer.email = "shop@example.com";
    cur.identity.logo = { kind: "image", sample: "shop", image: "data:image/png;base64,AAAA" };
    cur.identity.favicon = "data:image/png;base64,BBBB";
    const page = (id: number, en: string, ar: string) => ({ id, type: 0 as const, published: true, footer: true, title: { en, ar }, content: { en: "x", ar: "x" }, created: 1 });
    const mine = [page(77, "Wholesale", "جملة"), page(78, "Contact us", "تواصل معنا")];
    const built = nadaConfig("en", { samples: false });
    for (const out of [composeDesign(cur, lookOf(built), mine), adoptTheme(cur, built, mine)]) {
      expect(out.nav.links.map((l) => l.en)).toEqual(["Wholesale"]);
      expect(out.footer.email).toBe("shop@example.com");
      expect(out.identity.logo).toEqual(cur.identity.logo);
      expect(out.identity.favicon).toBe(cur.identity.favicon);
      const links = linksIn(out);
      expect(links.some((l) => samplePageId(pageIdOf(l) ?? 0))).toBe(false);
      expect(links).toContain("page:78");
      expect(out.theme.primary).toBe(built.theme.primary);
    }
  });
  it("shows only its own products in its tabs, picks and pages", () => {
    const ids = new Set(nadaProducts("en").map((p) => p.id));
    const picked = [...JSON.stringify([nadaConfig("en", { samples: true }).sections, nadaPages()]).matchAll(/"productIds":\[([^\]]*)\]/g)].flatMap((m) => m[1].split(",").map(Number));
    expect(picked.length).toBeGreaterThan(12);
    for (const id of picked) expect(ids.has(id), String(id)).toBe(true);
  });
  it("shows only photos, each with its author and licence written down, and two of each product", () => {
    const sources = readFileSync(path.join(process.cwd(), "public/demo/nada/SOURCES.md"), "utf8").split("## Old drawings")[0];
    const used = langs.flatMap((l) => both.flatMap((samples) => [...picturesIn(nadaConfig(l, { samples })), ...picturesIn(nadaProducts(l)), ...picturesIn(nadaPages())]));
    for (const p of new Set(used)) expect(sources, p).toContain(`\`${path.basename(p, ".jpg")}\``);
    for (const p of nadaProducts("ar")) {
      expect(p.images, p.name).toHaveLength(2);
    }
  });
  it("makes no medical or cure claim, in either language", () => {
    const words = langs.map((l) => JSON.stringify([nadaConfig(l, { samples: true }), nadaPages(), nadaProducts(l)])).join(" ");
    expect(words).not.toMatch(/\bcures?\b|\bheals?\b|\btreats?\b|treatment|acne|eczema|anti-?ag|wrinkle|whiten|dermatolog|clinical|SPF|يعالج|علاج|يشفي|حب الشباب|تجاعيد|تبييض|مثبت علمي/i);
  });
});
