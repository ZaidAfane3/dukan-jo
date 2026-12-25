import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Lang } from "../content";
import { defaultTheme, findTheme, themes } from "../themes";
import { designWithCategoryRenames } from "./categoryLinks";
import { categoryRenames, type CategoryItem } from "./categories";
import { defaultConfig, shopTarget, type SectionConfig, type StorefrontConfig } from "./config";
import { categoryTiles } from "./Banners";
import { renderSection, type Ctx } from "./sections";

/* The blocks as a visitor's browser gets them (and as the designer draws them: `design`) */
const bi = (en: string, ar: string) => ({ en, ar });
const PIC = "/demo/a.jpg";
const product = (id: number, name: string, category: string) => ({ id, name, category, image: `/p${id}.jpg`, images: [`/p${id}.jpg`], price: 5, notes: "شرح قصير" });
const catList: CategoryItem[] = [{ id: "c1", ar: "أحذية", en: "Shoes" }, { id: "c2", ar: "حقائب", en: "Bags" }];
const ctx = (lang: Lang, o: { design?: boolean; config?: StorefrontConfig; compact?: boolean } = {}): Ctx => {
  const names = catList.map((c) => c[lang]);
  return {
    lang,
    compact: !!o.compact,
    data: { products: [product(1, "قميص قطن طويل", names[0]), product(2, "Bag", names[1])], categories: names, catList, color: "#ae72ff", isDemo: false, ratings: {} },
    config: o.config ?? defaultConfig,
    interactive: false,
    qty: {},
    setQty: () => {},
    sells: { pays: ["cash"], delivers: true },
    ...(o.design ? { design: { selected: null, select: () => {} } } : {}),
  } as unknown as Ctx;
};
const draw = (s: SectionConfig, c: Ctx) => renderToStaticMarkup(<>{renderSection(s, c)}</>);
const count = (html: string, what: RegExp) => (html.match(what) ?? []).length;
const tile = (n: number) => ({ key: `k${n}`, image: `/pic-${n}.jpg`, label: bi(`Pic ${n}`, `صورة ${n}`), link: "" });

describe("the designer draws a block with the same elements as the store", () => {
  /* every tag inside the block, in order and by depth, without the designer's own outline and name tag */
  const shape = (html: string) => {
    const out: string[] = [];
    let depth = 0;
    for (const m of html.matchAll(/<(\/?)([a-z0-9]+)[^>]*?(\/?)>/g)) {
      if (m[1]) depth--;
      else {
        out.push(`${depth}${m[2] === "a" || m[2] === "button" ? "span" : m[2]}`);
        if (!m[3]) depth++;
      }
    }
    return out;
  };
  it("a title, a text and a picture have no box of the designer's around them", () => {
    for (const t of themes) {
      const config = t.build("en", { samples: true });
      for (const s of config.sections.filter((x) => x.type === "text" && x.settings.title.en && x.settings.body.en && !x.settings.button?.en)) {
        const live = shape(draw(s, ctx("en", { config })));
        const design = shape(draw(s, ctx("en", { config, design: true })));
        /* the two empty spans of the outline are the only extra */
        const at = design.findIndex((x, i) => x !== live[i]);
        expect(at === -1 ? 0 : design.length - live.length, `${t.id} ${s.id}`).toBeLessThanOrEqual(3);
        expect(design.slice(0, live.length - 1), `${t.id} ${s.id}`).toEqual(live.slice(0, live.length - 1));
      }
    }
  });
});

describe("a picture row shows every picture it holds", () => {
  for (const style of ["accordion", "journal", "showcase"] as const)
    it(style, () => {
      const s = { id: "row", type: "tiles", visible: true, settings: { title: bi("", ""), columns: 4, style, items: Array.from({ length: 10 }, (_, i) => tile(i + 1)) } } as SectionConfig;
      for (const compact of [false, true]) expect(Array.from({ length: 10 }, (_, i) => draw(s, ctx("ar", { compact })).includes(`>صورة ${i + 1}<`))).not.toContain(false);
    });
});

describe("the collections beside a big picture", () => {
  const block = (items: unknown[], auto = true) => ({ id: "collections", type: "tiles", visible: true, settings: { auto, title: bi("Collections", "المجموعات"), columns: 4, style: "showcase", items } }) as unknown as SectionConfig;
  it.each(["ar", "en"] as const)("fill themselves with his categories, each with its products and a button (%s)", (lang) => {
    for (const design of [false, true])
      for (const compact of [false, true]) {
        const html = draw(block([]), ctx(lang, { design, compact }));
        for (const c of catList) expect(html).toContain(`>${c[lang]}<`);
        expect(count(html, /role="tab"/g)).toBe(2);
        expect(html).toContain(lang === "ar" ? "تسوّق المجموعة" : "Shop collection");
        /* the open one's product, and only its own */
        const pics = html.split("data-sf-showpics")[1].split("</p>")[0];
        expect([pics.includes("/p1.jpg"), pics.includes("/p2.jpg")]).toEqual([true, compact ? pics.includes("/p2.jpg") : false]);
      }
  });
  it("leaves out a button he did not write, on collections of his own", () => {
    const html = draw(block([{ ...tile(1), link: "products" }, { ...tile(2), link: "products" }]), ctx("en"));
    expect(html).not.toContain("Shop collection");
    expect(html).toContain(">Pic 2<");
  });
  it("one category alone is no choice: customers see nothing", () => {
    const c = ctx("en");
    const one = { ...c, data: { ...c.data, categories: ["Shoes"], products: c.data.products.slice(0, 1) } } as Ctx;
    expect(draw(block([]), one)).not.toContain("data-sf-showcase");
  });
});

it("the one-at-a-time reviews have a button for each of twelve", () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ name: `N${i}`, text: `review ${i}`, stars: 5 }));
  const html = draw({ id: "r", type: "reviews", visible: true, settings: { title: bi("R", "ر"), source: "typed", look: "quote", items } } as SectionConfig, ctx("en"));
  expect(count(html, /<button/g)).toBeGreaterThanOrEqual(12);
});

it("Nada's line has pictures between its words in both languages", () => {
  const config = findTheme("nada")!.build("en", { samples: false });
  const line = config.sections.find((s) => s.id === "lines")!;
  const pics = (lang: Lang) => count(draw(line, ctx(lang, { config })), /<img/g);
  expect(pics("en")).toBeGreaterThan(0);
  expect(pics("ar")).toBeGreaterThan(0);
  /* a short title stays plain in both */
  const short = config.sections.find((s) => s.id === "perks-title")!;
  expect([draw(short, ctx("en", { config })), draw(short, ctx("ar", { config }))].map((x) => count(x, /<img/g))).toEqual([0, 0]);
});

it("the button on the picture beside products shows only with somewhere to go", () => {
  const s = (photoLink: string) => ({ id: "p", type: "collection", visible: true, settings: { title: bi("T", "ت"), source: "picked", productIds: [1, 2], photo: PIC, photoButton: bi("See it", "شاهدها"), photoLink } }) as unknown as SectionConfig;
  const words = (link: string, design = false) => draw(s(link), ctx("en", { design })).includes("See it");
  expect([words("products"), words(""), words("", true)]).toEqual([true, false, false]);
});

describe("the line above and the line under the title", () => {
  const look = { eyebrow: bi("Above it", "فوقه"), sub: bi("Under it", "تحته") };
  const blocks: SectionConfig[] = [
    { id: "faq", type: "faq", visible: true, settings: { title: bi("Questions", "أسئلة"), items: [{ q: bi("Q", "س"), a: bi("A", "ج") }] } },
    { id: "vid", type: "video", visible: true, settings: { title: bi("Video", "فيديو"), text: bi("", ""), quiet: false, ratio: "wide", link: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" } },
    { id: "con", type: "contact", visible: true, settings: { title: bi("Talk", "تواصل"), text: bi("Write", "اكتب") } },
  ] as unknown as SectionConfig[];
  for (const s of blocks)
    it(s.type, () => {
      const html = draw({ ...s, titleLook: look } as SectionConfig, ctx("en"));
      expect(html).toMatch(/Above it[\s\S]*<h2[\s\S]*Under it/);
      expect(draw({ ...s, titleLook: look } as SectionConfig, ctx("ar"))).toMatch(/فوقه[\s\S]*<h2[\s\S]*تحته/);
      expect(draw(s, ctx("en"))).not.toContain("data-sf-titleline");
    });
});

it("a cut name gives its line its direction (no <bdi> right inside dir=auto)", () => {
  const s = { id: "p", type: "products", visible: true, settings: { title: bi("T", "ت"), source: "all", count: 4 } } as unknown as SectionConfig;
  const html = draw(s, ctx("en"));
  expect(html).toContain("قميص قطن طويل");
  expect(html).not.toMatch(/<(h3|p|span|a)[^>]*dir="auto"[^>]*>(<a [^>]*>)?<bdi/);
});

describe("the merchant's own picture of a category", () => {
  const own = [{ name: "أحذية", image: "/mine.jpg" }];
  const tiles = (lang: Lang, pics = own, list = catList) => categoryTiles({ ...ctx(lang).data, catList: list }, pics).map((x) => x.image);
  it("shows in both languages, whichever it was kept in", () => {
    expect(tiles("ar")[0]).toBe("/mine.jpg");
    expect(tiles("en")[0]).toBe("/mine.jpg");
    expect(tiles("ar", [{ name: "Shoes", image: "/mine.jpg" }])[0]).toBe("/mine.jpg");
  });
  it("follows its category's new name, and goes with a deleted one", () => {
    const cfg = { sections: [{ id: "t", type: "tiles", settings: { auto: true, catPics: own } }] };
    const pics = (after: CategoryItem[]) => designWithCategoryRenames(cfg, categoryRenames(catList, after)).sections[0].settings.catPics;
    expect(pics([{ ...catList[0], ar: "أحذية نسائية" }, catList[1]])).toEqual([{ name: "أحذية نسائية", image: "/mine.jpg" }]);
    expect(pics([catList[1]])).toEqual([]);
    expect(designWithCategoryRenames(cfg, categoryRenames(catList, [catList[0], { ...catList[1], ar: "شنط" }]))).toBe(cfg);
  });
});

describe("a store with many products and categories", () => {
  it("a tile or a link named after a category takes its new name; his own words stay", () => {
    const named = { image: PIC, label: bi("Bags", "حقائب"), link: "cat:حقائب" };
    const own = { image: PIC, label: bi("For her", "لها"), link: "cat:حقائب" };
    const other = { image: PIC, label: bi("Bags", "حقائب"), link: "https://example.com" };
    const cfg = { nav: { links: [{ en: "Bags", ar: "حقائب", to: "cat:حقائب" }] }, sections: [{ id: "t", type: "tiles", settings: { items: [named, own, other] } }] };
    const out = designWithCategoryRenames(cfg, categoryRenames(catList, [catList[0], { id: "c2", ar: "شنط", en: "Handbags" }]));
    expect(out.sections[0].settings.items).toEqual([{ ...named, label: bi("Handbags", "شنط"), link: "cat:شنط" }, { ...own, link: "cat:شنط" }, other]);
    expect(out.nav.links[0]).toEqual({ en: "Handbags", ar: "شنط", to: "cat:شنط" });
  });
  const all = [defaultTheme, ...themes].map((t) => [t.id, t] as const);
  const many = (lang: Lang, config: StorefrontConfig, n: number) => {
    const c = ctx(lang, { config });
    return { ...c, shop: shopTarget(config), data: { ...c.data, products: Array.from({ length: n }, (_, i) => product(i + 1, `Imported ${i + 1}`, c.data.categories[i % 2])) } } as Ctx;
  };
  it.each(all)("%s: its main list shows every product, or says how many there are and brings the rest", (_id, t) => {
    const config = t.build("en", { samples: false });
    const main = config.sections.find((s) => s.id === shopTarget(config)) as SectionConfig;
    expect(main.type).toBe("products");
    const html = draw(main, many("en", config, 60));
    const cards = count(html, /<article/g);
    if (cards < 60 && main.type === "products" && main.settings.arrange !== "lists") {
      expect(html).toContain(`${cards} of 60 products`);
      expect(html).toContain("Show more");
      expect(draw(main, many("ar", config, 60))).toContain("عرض المزيد");
    }
    expect(draw(main, many("en", config, 3))).not.toContain("Show more");
  });
  it.each(all)("%s: every category is in its menu on a computer", (_id, t) => {
    const c = t.build("en", { samples: false });
    const inHeader = c.nav.links.some((l) => l.menu?.kind === "categories");
    const inSide = c.header.showMenu && c.drawer.items.some((x) => x.kind === "categories" && x.visible !== false);
    expect(inHeader || inSide).toBe(true);
  });
});
