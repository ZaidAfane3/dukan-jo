import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { defaultConfig, newBanner, newBanners, newChips, newCollection, newContact, newFaq, newNewsletter, newPerks, newRibbon, newSlides, newTextSection, newTiles, newVideo, type SectionConfig } from "./config";
import { CategoryPage, ProductPage, renderSection, SearchResults, type Ctx } from "./sections";

/* A dir="auto" line takes its direction from its first letter, but the browser skips the letters inside a <bdi> or inside
   a child with a dir of its own. A line with no other letters becomes left-to-right: Arabic titles sat on the left. */

const VOID = /^(img|br|hr|input|source|wbr|link|meta)$/;
const LETTER = /\p{L}/u;
/** The words of each dir="auto" line in this HTML whose letters are all skipped */
function lostLines(html: string): string[] {
  const lost: string[] = [];
  const open: { tag: string; auto: boolean; apart: boolean; seen: string; skipped: string }[] = [];
  for (const [, end, tag, attrs, text] of html.matchAll(/<(\/?)([a-z][\w-]*)((?:\s[^>]*)?)>|([^<]+)/gi)) {
    if (text !== undefined) {
      if (open.some((x) => /^(style|script|textarea)$/.test(x.tag))) continue;
      let apart = false;
      for (let i = open.length - 1; i >= 0; i--) {
        if (apart) open[i].skipped += text;
        else open[i].seen += text;
        apart ||= open[i].apart;
      }
    } else if (end) {
      const x = open.pop()!;
      expect(x.tag).toBe(tag);
      if (x.auto && !LETTER.test(x.seen) && LETTER.test(x.skipped)) lost.push(x.skipped);
    } else if (!attrs.endsWith("/") && !VOID.test(tag)) open.push({ tag, auto: / dir="auto"/.test(attrs), apart: tag === "bdi" || / dir="/.test(attrs), seen: "", skipped: "" });
  }
  return lost;
}

const w = (en: string, ar: string) => ({ en, ar });
const words = w("Winter coats", "معاطف الشتاء");
const pic = "/a.jpg";
const product = (id: number, name: string) => ({ id, name, price: 9, sale: 5, quantity: 3, image: pic, images: [pic], category: "معاطف", categories: ["معاطف"], brand: "لمّة", notes: "صوف · ناعم", description: "دافئ", featured: true });
const products = [product(1, "معطف طويل"), product(2, "Wool hat")];
const ctx = (lang: "ar" | "en", design = false) => ({
  lang, compact: false, interactive: true, qty: {}, setQty: () => {}, shop: "products", openCategory: () => {},
  sells: { pays: ["cash"], delivers: true, returns: 1 },
  data: { products, categories: ["معاطف"], catList: [], color: "#ae72ff", isDemo: false, ratings: undefined },
  config: { ...defaultConfig, card: { ...(defaultConfig as { card?: object }).card, showShort: true, showBrand: true } },
  ...(design ? { design: { select: () => {}, selected: null } } : {}),
}) as unknown as Ctx;
const of = (s: SectionConfig, settings: object) => ({ ...s, settings: { ...s.settings, ...settings } }) as SectionConfig;

const cover = defaultConfig.sections.find((s) => s.type === "hero")!;
const all = { title: words, subtitle: words, eyebrow: words, button: words, button2: words, sticker: words, size: words, text: words, link: "products", link2: "products" };
const tile = { image: pic, label: words, text: words, button: words, link: "products" };
const blocks: SectionConfig[] = [
  ...["banner", "split", "pop", "orbit"].map((layout) => of(cover, { ...all, layout, showCards: true, photo: pic, photo2: pic })),
  ...["fan", "row", "single"].map((arrange) => of(cover, { ...all, layout: "banner", showCards: true, cardLook: { arrange, showName: true } })),
  of(newSlides("s"), { slides: [{ key: "a", image: pic, ...all }, { key: "b", image: pic, ...all }] }),
  newPerks("p"),
  of(newBanners("b"), { items: [{ ...newBanner(), ...all, image: pic }, { ...newBanner(), ...all }] }),
  ...["classic", "editorial", "circles", "logos"].map((style) => of(newTiles("t"), { title: words, style, items: [tile, tile] })),
  newRibbon("r"),
  newChips("c", "products"),
  newNewsletter("n"),
  of(newCollection("co"), { productIds: [1, 2] }),
  newTextSection("x"),
  of(newTextSection("y"), { ...all, body: words, style: "statement", trust: [words] }),
  of(newVideo("v"), { ...all, link: "https://youtu.be/dQw4w9WgXcQ" }),
  newContact("k"),
  of(newFaq("f"), { title: words, items: [{ q: words, a: words }], firstOpen: true }),
  { id: "re", type: "reviews", visible: true, settings: { title: words, source: "typed", items: [{ name: "سارة", text: "ممتاز", stars: 5 }] } },
  { id: "fe", type: "featured", visible: true, settings: { title: words, count: 4 } },
  { id: "di", type: "discounts", visible: true, settings: { title: words, count: 4 } },
  { id: "pr", type: "products", visible: true, settings: { title: words, columns: 4, showFilters: true } },
];

describe('a dir="auto" line keeps letters of its own', () => {
  it("the check itself", () => {
    expect(lostLines('<h3 dir="auto"><bdi>صورة</bdi></h3>')).toEqual(["صورة"]);
    expect(lostLines('<p dir="auto"><a href="/x"><bdi>صورة</bdi></a> · <span dir="ltr">AB</span></p>')).toEqual(["صورةAB"]);
    expect(lostLines('<h3 dir="auto">صورة <bdi>AB</bdi></h3><h3><bdi>صورة</bdi></h3><p dir="auto">5 <bdi>7</bdi></p>')).toEqual([]);
  });
  it("every block of the store, in both languages, for customers and in the designer", () => {
    expect(new Set(blocks.map((s) => s.type))).toEqual(new Set(["hero", "slides", "perks", "banners", "tiles", "ribbon", "chips", "newsletter", "collection", "text", "video", "contact", "faq", "reviews", "featured", "discounts", "products"]));
    for (const lang of ["ar", "en"] as const) for (const design of [false, true]) for (const s of blocks) {
      const html = renderToStaticMarkup(<>{renderSection(s, ctx(lang, design))}</>);
      expect(html, s.type).toContain("<");
      expect(lostLines(html), `${s.type} ${lang}`).toEqual([]);
    }
  });
  it("the product, category and search pages", () => {
    for (const lang of ["ar", "en"] as const) for (const look of ["classic", "luxe", "pop"] as const) {
      const c = ctx(lang);
      const p = c.data.products[0];
      for (const page of [<ProductPage key="p" p={p} ctx={c} onBack={() => {}} look={look} />, <CategoryPage key="c" name="معاطف" items={c.data.products} ctx={c} onBack={() => {}} />, <SearchResults key="s" query="معطف" items={c.data.products} ctx={c} onClear={() => {}} />]) {
        const html = renderToStaticMarkup(page);
        expect(html).toContain("معطف طويل");
        expect(lostLines(html)).toEqual([]);
      }
    }
  });
  it("no line anywhere in the app starts with isolated words (states no test draws: the checkout, the dashboard, Diwan)", () => {
    const root = process.cwd();
    const files = ["components", "app"].flatMap((d) => readdirSync(join(root, d), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx") && !f.includes(".test.")).map((f) => join(d, f)));
    const found: string[] = [];
    let lines = 0;
    for (const f of files) {
      const code = readFileSync(join(root, f), "utf8");
      if (!code.includes('dir="auto"')) continue;
      const file = ts.createSourceFile(f, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const dir = (e: ts.JsxElement) => e.openingElement.attributes.properties.find((a) => ts.isJsxAttribute(a) && a.name.getText() === "dir");
      /* whether what this draws first is isolated words */
      const apart = (n: ts.Node): boolean => {
        if (ts.isJsxElement(n)) return /^(bdi|Say)$/.test(n.openingElement.tagName.getText()) || !!dir(n) || first(n.children);
        if (ts.isJsxFragment(n)) return first(n.children);
        if (ts.isJsxExpression(n)) return !!n.expression && apart(n.expression);
        if (ts.isParenthesizedExpression(n)) return apart(n.expression);
        if (ts.isConditionalExpression(n)) return apart(n.whenTrue) || apart(n.whenFalse);
        return ts.isBinaryExpression(n) && apart(n.right);
      };
      const first = (all: ts.NodeArray<ts.JsxChild>) => {
        const n = all.find((x) => !(ts.isJsxText(x) && !x.text.trim()) && !(ts.isJsxExpression(x) && !x.expression));
        return !!n && apart(n);
      };
      const look = (n: ts.Node) => {
        if (ts.isJsxElement(n) && dir(n)?.getText() === 'dir="auto"') {
          lines++;
          if (first(n.children)) found.push(`${f}:${file.getLineAndCharacterOfPosition(n.getStart()).line + 1}`);
        }
        ts.forEachChild(n, look);
      };
      look(file);
    }
    expect(lines).toBeGreaterThan(100);
    expect(found).toEqual([]);
  }, 30_000);
});
