/* The Anaqa theme (general clothes, the menu in a side column): nothing in it is dead, his own things stay when he puts it
   on, and it brings nothing of its sample store. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() },
  window: { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} },
});

const { anaqaConfig, anaqaProducts } = await import("./anaqaTheme");
const { anaqaCredits, anaqaLink, anaqaPageId, anaqaPages } = await import("./anaqaPages");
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

describe("Anaqa", () => {
  it.each(both)("every link leads to a block of the page, the footer or one of its pages (samples: %s)", (samples) => {
    const c = anaqaConfig("en", { samples });
    const places = new Set([...c.sections.map((s) => s.id), "footer", ...(samples ? anaqaProducts("en").map((p) => `cat:${p.category}`) : [])]);
    const pages = new Set<number>(Object.values(anaqaPageId));
    for (const l of [...linksIn(c), ...linksIn(anaqaPages())]) {
      const id = pageIdOf(l);
      expect(id === null ? places.has(l) : pages.has(id), l).toBe(true);
    }
  });
  it("on a merchant's store the menu and the blocks stay on the home page", () => {
    const c = anaqaConfig("en", { samples: false });
    expect([...linksIn(c.nav), ...linksIn(c.sections)].filter((l) => pageIdOf(l) !== null)).toEqual([]);
  });
  it("has its pages, each with its own number in its range", () => {
    const ids = anaqaPages().map((p) => p.id);
    expect([...ids].sort()).toEqual(Object.values(anaqaPageId).sort());
    expect(ids.every((id) => id >= 9360 && id <= 9369 && samplePageId(id))).toBe(true);
  });
  it.each(both)("every picture is a file of the project (samples: %s)", (samples) => {
    const all = [...picturesIn(anaqaConfig("ar", { samples })), ...picturesIn(anaqaPages()), ...picturesIn(anaqaProducts("ar"))];
    expect(all.length).toBeGreaterThan(3);
    for (const p of all) expect(existsSync(path.join(process.cwd(), "public", p)), p).toBe(true);
  });
  it("every sample piece says what it is made of, and its stock is the sum of its sizes", () => {
    for (const p of anaqaProducts("ar")) {
      expect(!!p.notes && !!p.description, p.name).toBe(true);
      if (p.sizes) expect(p.quantity).toBe(p.sizes.reduce((n, x) => n + x.quantity, 0));
    }
  });
  it("shows only products it has in its tabs and picks", () => {
    const has = new Set(anaqaProducts("en").map((p) => p.id));
    for (const s of anaqaConfig("en", { samples: true }).sections) {
      const ids = s.type === "collection" ? s.settings.productIds : s.type === "products" ? (s.settings.tabs ?? []).flatMap((t) => t.productIds ?? []) : [];
      expect(ids.filter((id) => !has.has(id))).toEqual([]);
    }
  });
  it.each(both)("is written in both languages (samples: %s)", (samples) => {
    expect(halfWritten([anaqaConfig("en", { samples }), anaqaPages()])).toEqual([]);
  });
  it.each(both)("passes the check every saved design goes through with nothing taken out (samples: %s)", (samples) => {
    const c = JSON.parse(JSON.stringify(anaqaConfig("en", { samples })));
    const clean = JSON.parse(JSON.stringify(sanitizeDesign(c))) as Record<string, unknown>;
    for (const k of ["theme", "nav", "header", "cards", "cart", "productPage", "categoryPage", "sections", "footer", "announcement"]) expect(clean[k], k).toMatchObject(c[k]);
  });
  it("its pages pass the check of saved pages with every block kept", () => {
    const pages = JSON.parse(JSON.stringify(anaqaPages())) as { sections: unknown[] }[];
    const clean = JSON.parse(JSON.stringify(sanitizePages(pages))) as { sections?: unknown[] }[];
    expect(clean.map((p) => p.sections?.length ?? 0)).toEqual(pages.map((p) => p.sections.length));
  });
  it("gives a merchant neither made-up products nor made-up reviews", () => {
    for (const s of anaqaConfig("en", { samples: false }).sections) {
      if (s.type === "collection") expect(s.settings.productIds).toEqual([]);
      if (s.type === "products") expect(s.settings.tabs).toBeUndefined();
      if (s.type === "tiles") expect(s.settings.items).toEqual([]);
      if (s.type === "reviews") expect([s.settings.items, s.settings.source]).toEqual([[], "ratings"]);
    }
  });
  it("every department link of the sample opens one of its departments, and every department has a link", () => {
    for (const lang of ["en", "ar"] as const) {
      const has = new Set(anaqaProducts(lang).map((p) => `cat:${p.category}`));
      expect(new Set(linksIn(anaqaConfig(lang, { samples: true })).filter((l) => l.startsWith("cat:")))).toEqual(has);
    }
  });
  it.each(both)("keeps its menu in the side column, with the plain bar on a phone (samples: %s)", (samples) => {
    expect(anaqaConfig("ar", { samples }).theme.fx).toEqual(expect.arrayContaining(["sideMenu", "phoneMenu", "pillAdd"]));
  });
  it("on a merchant's store it brings only pictures that need no credit line", () => {
    const free = new Set(["cover", "season", "trio-plain", "hoodies-wide", "arch-plain"].map((f) => `/demo/anaqa/${f}.jpg`));
    expect(picturesIn(anaqaConfig("ar", { samples: false })).filter((p) => !free.has(p))).toEqual([]);
  });
  it("names every sample photo that needs a credit, at the end of the About page", () => {
    const about = anaqaPages().find((p) => p.id === anaqaPageId.about);
    expect(about?.sections?.at(-1)).toMatchObject({ type: "text", settings: { link: anaqaLink("credits") } });
    const sources = readFileSync("public/demo/anaqa/SOURCES.md", "utf8").split("\n").filter((l) => l.startsWith("|") && l.includes("[CC BY"));
    expect(sources.length).toBe(anaqaCredits.length);
    for (const c of anaqaCredits) expect(sources.some((l) => l.includes(c.page) && l.includes(c.by) && l.includes(`[${c.licence}]`)), c.page).toBe(true);
  });
  it("never changes the default design", () => {
    const before = JSON.stringify(defaultConfig);
    anaqaConfig("en", { samples: true }).sections.length = 0;
    expect(JSON.stringify(defaultConfig)).toBe(before);
  });
  it("keeps his own menu and contact details when he puts it on", () => {
    const cur = JSON.parse(JSON.stringify(defaultConfig)) as typeof defaultConfig;
    cur.nav.links = [{ en: "Wholesale", ar: "جملة", to: "page:77" }];
    cur.footer.email = "shop@example.com";
    const page = (id: number, en: string, ar: string) => ({ id, type: 0 as const, published: true, footer: true, title: { en, ar }, content: { en: "x", ar: "x" }, created: 1 });
    const mine = [page(77, "Wholesale", "جملة"), page(78, "Contact us", "تواصل معنا")];
    const built = anaqaConfig("en", { samples: false });
    for (const out of [composeDesign(cur, lookOf(built), mine), adoptTheme(cur, built, mine)]) {
      expect(out.nav.links.map((l) => l.en)).toEqual(["Wholesale"]);
      expect(out.footer.email).toBe("shop@example.com");
      expect(out.theme.primary).toBe(built.theme.primary);
      expect(linksIn(out.sections).some((l) => samplePageId(pageIdOf(l) ?? 0))).toBe(false);
    }
  });
});
