/* The Bareeq theme (a make-up store): nothing in it is dead, his own things stay when he puts it on, and it brings
   nothing of its sample store. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() },
  window: { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} },
});

const { bareeqConfig, bareeqProducts } = await import("./bareeqTheme");
const { bareeqPageId, bareeqPages } = await import("./bareeqPages");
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

describe("Bareeq", () => {
  it.each(both)("every link leads to a block of the page, the footer or one of its pages (samples: %s)", (samples) => {
    const c = bareeqConfig("en", { samples });
    const places = new Set([...c.sections.map((s) => s.id), "footer", ...(samples ? bareeqProducts("en").map((p) => `cat:${p.category}`) : [])]);
    const pages = new Set<number>(Object.values(bareeqPageId));
    for (const l of [...linksIn(c), ...(samples ? linksIn(bareeqPages()) : [])]) {
      const id = pageIdOf(l);
      expect(id === null ? places.has(l) : pages.has(id), l).toBe(true);
    }
  });
  it("on a merchant's store the menu and the blocks stay on the home page", () => {
    const c = bareeqConfig("en", { samples: false });
    expect([...linksIn(c.nav), ...linksIn(c.sections)].filter((l) => pageIdOf(l) !== null)).toEqual([]);
  });
  it("has its pages, each with its own number in its range", () => {
    const ids = bareeqPages().map((p) => p.id);
    expect([...ids].sort()).toEqual(Object.values(bareeqPageId).sort());
    expect(ids.every((id) => id >= 9460 && id <= 9469 && samplePageId(id))).toBe(true);
  });
  it.each(both)("every picture is a file of the project (samples: %s)", (samples) => {
    const all = [...picturesIn(bareeqConfig("ar", { samples })), ...picturesIn(bareeqPages()), ...picturesIn(bareeqProducts("ar"))];
    expect(all.length).toBeGreaterThan(3);
    for (const p of all) expect(existsSync(path.join(process.cwd(), "public", p)), p).toBe(true);
  });
  it("a merchant gets only the CC0 photos and our own icons, and every sample photo is listed with its source", () => {
    const text = readFileSync(path.join(process.cwd(), "public/demo/bareeq/SOURCES.md"), "utf8");
    const part = (title: string) => text.split(`## ${title}`)[1].split("\n## ")[0].split("\n").filter((l) => l.startsWith("| `"));
    const free = part("On a merchant's store");
    const sample = part("In the sample store only");
    const rowOf = (rows: string[], picture: string) => rows.find((r) => r.split("|")[1].includes(`\`${path.basename(picture).replace(/(-near)?\.\w+$/, "")}\``));
    const his = picturesIn(["en", "ar"].map((l) => bareeqConfig(l as "en" | "ar", { samples: false })));
    expect(his.length).toBeGreaterThan(8);
    for (const p of his) {
      const row = rowOf(free, p);
      expect(row, p).toBeTruthy();
      expect(p.endsWith(".svg") ? row : row?.split("|")[4].trim(), p).toMatch(p.endsWith(".svg") ? /our own line icons/ : /^CC0 1\.0 /);
      expect(rowOf(sample, p), p).toBeUndefined();
    }
    for (const p of picturesIn([bareeqConfig("en", { samples: true }), bareeqPages(), bareeqProducts("en")])) if (p.includes("/real-")) expect(rowOf(sample, p), p).toMatch(/some rights reserved/);
  });
  it("shows no drawn product: every piece of the sample is a real photo", () => {
    for (const p of picturesIn([bareeqConfig("en", { samples: true }), bareeqPages(), bareeqProducts("en")])) expect(path.basename(p), p).toMatch(/^(real-|maker-|icon-|count-)/);
  });
  it("shows each sample piece closer under the cursor", () => {
    expect(bareeqConfig("en", { samples: true }).cards.hoverImage).toBe(true);
    for (const p of bareeqProducts("en")) expect(p.images).toEqual([p.image, String(p.image).replace(".jpg", "-near.jpg")]);
  });
  it("the sample shop opens with its kinds of make-up, each with something in it, in both languages", () => {
    for (const lang of ["en", "ar"] as const) {
      const [types] = bareeqConfig(lang, { samples: true }).sections.filter((s) => s.id === "types");
      const has = new Set(bareeqProducts(lang).map((p) => `cat:${p.category}`));
      expect(types.type === "tiles" && types.settings.items.map((t) => t.link)).toEqual([...has].sort((a, b) => linkOrder(types).indexOf(a) - linkOrder(types).indexOf(b)));
    }
  });
  it("every sample piece is described, priced and in stock", () => {
    for (const p of bareeqProducts("ar")) {
      expect(!!p.notes && !!p.description, p.name).toBe(true);
      expect((p.price ?? 0) > (p.sale ?? 0) && p.quantity > 0, p.name).toBe(true);
    }
  });
  it("shows only products it has in its rows, each row of one kind", () => {
    const kind = new Map(bareeqProducts("en").map((p) => [p.id, p.category]));
    for (const s of bareeqConfig("en", { samples: true }).sections) {
      if (s.type !== "collection") continue;
      expect(s.settings.productIds.length).toBeGreaterThan(2);
      expect(new Set(s.settings.productIds.map((id) => kind.get(id))).size, s.id).toBe(1);
      expect(s.settings.productIds.every((id) => kind.has(id)), s.id).toBe(true);
    }
  });
  it.each(both)("is written in both languages (samples: %s)", (samples) => {
    expect(halfWritten([bareeqConfig("en", { samples }), bareeqPages()])).toEqual([]);
  });
  it.each(both)("passes the check every saved design goes through with nothing taken out (samples: %s)", (samples) => {
    const c = JSON.parse(JSON.stringify(bareeqConfig("en", { samples })));
    const clean = JSON.parse(JSON.stringify(sanitizeDesign(c))) as Record<string, unknown>;
    for (const k of ["theme", "nav", "header", "cards", "cart", "productPage", "categoryPage", "sections", "footer", "announcement"]) expect(clean[k], k).toMatchObject(c[k]);
  });
  it("its pages pass the check of saved pages with every block kept", () => {
    const pages = JSON.parse(JSON.stringify(bareeqPages())) as { sections: unknown[] }[];
    const clean = JSON.parse(JSON.stringify(sanitizePages(pages))) as { sections?: unknown[] }[];
    expect(clean.map((p) => p.sections?.length ?? 0)).toEqual(pages.map((p) => p.sections.length));
  });
  it("gives a merchant neither made-up products nor made-up reviews", () => {
    for (const s of bareeqConfig("en", { samples: false }).sections) {
      if (s.type === "collection") expect(s.settings.productIds).toEqual([]);
      if (s.type === "products") expect(s.settings.tabs).toBeUndefined();
      if (s.id === "types" && s.type === "tiles") expect(s.settings.items).toEqual([]);
      expect(["special", "numbers", "sale", "news", "reasons", "makers", "pay"], s.id).not.toContain(s.id);
    }
  });
  it("never changes the default design", () => {
    const before = JSON.stringify(defaultConfig);
    bareeqConfig("en", { samples: true }).sections.length = 0;
    expect(JSON.stringify(defaultConfig)).toBe(before);
  });
  it("keeps his own menu and contact details when he puts it on", () => {
    const cur = JSON.parse(JSON.stringify(defaultConfig)) as typeof defaultConfig;
    cur.nav.links = [{ en: "Wholesale", ar: "جملة", to: "page:77" }];
    cur.footer.email = "shop@example.com";
    const page = (id: number, en: string, ar: string) => ({ id, type: 0 as const, published: true, footer: true, title: { en, ar }, content: { en: "x", ar: "x" }, created: 1 });
    const mine = [page(77, "Wholesale", "جملة"), page(78, "Contact us", "تواصل معنا")];
    const built = bareeqConfig("en", { samples: false });
    for (const out of [composeDesign(cur, lookOf(built), mine), adoptTheme(cur, built, mine)]) {
      expect(out.nav.links.map((l) => l.en)).toEqual(["Wholesale"]);
      expect(out.footer.email).toBe("shop@example.com");
      expect(out.theme.primary).toBe(built.theme.primary);
      expect(linksIn(out.sections).some((l) => samplePageId(pageIdOf(l) ?? 0))).toBe(false);
    }
  });
});
