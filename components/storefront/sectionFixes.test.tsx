import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { defaultConfig, newBanner, newCollection, newContact, newFaq, newRibbon, newSlides, newVideo, type SectionConfig } from "./config";
import { marqueeCopies } from "./Marquee";
import { onColor } from "./parts";
import { emptyForCustomers, perkHiddenBy, ProductPage, railPage, renderSection, titleOn, type Ctx, type Sells } from "./sections";

const sells: Sells = { pays: ["cash"], delivers: true, returns: 1 } as Sells;
const product = (id: number) => ({ id, name: `P${id}`, price: 5, sale: null, quantity: 3, image: "", category: "", featured: true });
const ctx = (lang: "ar" | "en" = "en", bg = "#ffffff") => ({
  lang, compact: false, interactive: true, qty: {}, setQty: () => {}, sells, shop: "products",
  data: { products: [product(1), product(2)], categories: [], catList: [], color: "#ae72ff", isDemo: false, ratings: undefined },
  config: { ...defaultConfig, theme: { ...defaultConfig.theme, background: bg } },
}) as unknown as Ctx;
const draw = (s: SectionConfig, c = ctx()) => renderToStaticMarkup(<>{renderSection(s, c)}</>);
const of = (s: SectionConfig, settings: object, more: object = {}) => ({ ...s, ...more, settings: { ...s.settings, ...settings } }) as SectionConfig;
const w = (t: string) => ({ en: t, ar: t });

describe("animated pictures", () => {
  it("only the picture shown takes a press or the keyboard", () => {
    const pic = (n: number) => ({ key: `s${n}`, image: `/${n}.jpg`, link: `https://example.com/${n}`, title: w(`T${n}`), button: w(`Go ${n}`) });
    const html = draw(of(newSlides("s"), { slides: [pic(1), pic(2), pic(3)] }));
    expect(html.match(/inert=""/g)).toHaveLength(2);
    expect(html.match(/"pointer-events-auto /g)).toHaveLength(1);
    expect(html.indexOf('"pointer-events-auto ')).toBeLessThan(html.indexOf("Go 1"));
  });
  it("on a phone the words stay clear of the arrows, which show only with more than one picture", () => {
    const phone = { ...ctx(), compact: true } as Ctx;
    const pic = (n: number) => ({ key: `s${n}`, image: `/${n}.jpg`, title: w(`T${n}`) });
    expect(draw(of(newSlides("s"), { slides: [pic(1), pic(2)] }), phone)).toContain("px-14 pb-9");
    expect(draw(of(newSlides("s"), { slides: [pic(1)] }), phone)).toContain("px-5 pb-9");
  });
  it("the box grows with a picture's words, so a long title is never cut at the top", () => {
    const html = draw(of(newSlides("s"), { slides: [1, 2].map((n) => ({ key: `s${n}`, image: `/${n}.jpg`, title: w(`T${n}`) })) }), { ...ctx(), compact: true } as Ctx);
    expect(html).toMatch(/class="relative isolate grid [^"]*overflow-clip/);
    expect(html.match(/class="relative col-start-1 row-start-1/g)).toHaveLength(2);
    expect(html).not.toMatch(/absolute inset-x-0 bottom-0 text-white/);
  });
});

it("a banner's text panel is part of the banner's height, so it is never cut; the words of one without a panel too", () => {
  const banner = (panel?: "light") => ({ id: "b", type: "banners", visible: true, settings: { items: [{ ...newBanner(), image: "/1.jpg", title: w("Hi"), panel }] } }) as unknown as SectionConfig;
  for (const compact of [true, false]) {
    const c = { ...ctx(), compact } as Ctx;
    const rich = draw(banner("light"), c);
    expect(rich).toContain("overflow-clip");
    expect(rich).not.toMatch(/class="absolute max-w-/);
    expect(draw(banner(), c)).toContain("overflow-clip");
    expect(draw(banner(), c)).not.toContain("flex h-full flex-col");
  }
});

describe("a section title's own look", () => {
  const look = { size: 50, color: "#aa0000" };
  const blocks = [of(newFaq("f"), { title: w("Hi"), items: [{ q: w("q"), a: w("a") }] }), of(newVideo("v"), { title: w("Hi"), link: "https://youtu.be/dQw4w9WgXcQ" }), of(newContact("c"), { title: w("Hi") })];
  const h2 = (html: string) => /<h2[^>]*>/.exec(html)?.[0] ?? "";
  it("shows on the rows, video and contact blocks too, and with none set they stay as they were", () => {
    for (const [i, s] of blocks.entries()) {
      expect(h2(draw({ ...s, titleLook: look } as SectionConfig))).toMatch(/font-size:50px;--sf-hs:50px;color:#aa0000/);
      expect(h2(draw(s))).toContain(`style="font-family:var(--sf-heading);font-size:${i === 2 ? 32 : 30}px;--sf-hs:${i === 2 ? 32 : 30}px"`);
    }
  });
  it("its color is kept where it reads on what the title sits on", () => {
    const white = { ...blocks[0], titleLook: { color: "#ffffff" } } as SectionConfig;
    expect(h2(draw(white))).not.toContain("color:#ffffff");
    expect(h2(draw({ ...white, bg: "#1f0433" } as SectionConfig))).toContain("color:#ffffff");
    const dark = { ...blocks[0], titleLook: { color: "#1f0433" } } as SectionConfig;
    expect(h2(draw(dark))).toContain("color:#1f0433");
    expect(h2(draw({ ...dark, bg: "#1f0433" } as SectionConfig))).not.toContain("color:#1f0433");
  });
  it("sits on the block's band, else its background, else the page", () => {
    const c = newCollection("c");
    expect(titleOn(c, "#ffffff")).toBe("#ffffff");
    expect(titleOn({ ...c, bg: "#111111" } as SectionConfig, "#ffffff")).toBe("#111111");
    expect(titleOn(of(c, { background: "#222222" }, { bg: "#111111" }), "#ffffff")).toBe("#222222");
  });
});

describe("a product block's own band", () => {
  const band = (background: string, color = "#ffffff") => draw(of(newCollection("c"), { productIds: [1], background, color }));
  it("its buttons' words are a real color on a gradient, and the band's own on one color as before", () => {
    expect(band("linear-gradient(135deg, #1f0433, #3c1c54)")).toContain(`--sf-on:${onColor("#ffffff")}`);
    expect(band("#1f0433")).toContain("--sf-on:#1f0433");
  });
});

describe("store perks", () => {
  const perks = (items: object[]) => of(defaultConfig.sections.find((s) => s.type === "perks")!, { items });
  const none = { en: "", ar: "" };
  const blank = { icon: "gift", title: none, desc: { en: "", ar: "  " } };
  it("one with no words in the language is left out, and the designer says why", () => {
    const html = draw(perks([blank, { icon: "gift", title: w("Gift wrap"), desc: none }]));
    expect(html.match(/data-item="/g)).toHaveLength(1);
    /* named by its place in his list, not among those shown */
    expect(html).toContain('data-item="i1"');
    expect(perkHiddenBy(blank, "en", sells)).toBe("words");
    expect(perkHiddenBy({ icon: "gift", title: { en: "Gift", ar: "" }, desc: none }, "ar", sells)).toBe("words");
    expect(perkHiddenBy({ icon: "gift", title: { en: "Gift", ar: "" }, desc: none }, "en", sells)).toBeNull();
    expect(emptyForCustomers(perks([blank]), ctx().data, "en", sells, "")).toBe(true);
    expect(emptyForCustomers(perks([{ ...blank, desc: w("x") }]), ctx().data, "en", sells, "")).toBe(false);
  });
  it("a picture of his own with no words still shows", () => {
    expect(emptyForCustomers(perks([{ ...blank, icon: "image", image: "/logo.png" }]), ctx().data, "en", sells, "")).toBe(false);
  });
});

describe("the page of a sliding row", () => {
  it("reaches the last page at the row's end, and never passes it", () => {
    /* 5 products, 4 in a row: only a quarter of a page is left to slide */
    expect(railPage(0, 1000, 1250, 2)).toBe(0);
    expect(railPage(250, 1000, 1250, 2)).toBe(1);
    expect(railPage(1000, 1000, 2250, 3)).toBe(1);
    expect(railPage(1250, 1000, 2250, 3)).toBe(2);
    expect(railPage(1600, 1000, 3000, 2)).toBe(1);
    /* everything shows: nothing to slide */
    expect(railPage(0, 1000, 1000, 1)).toBe(0);
    expect(railPage(0, 0, 0, 3)).toBe(0);
  });
});

describe("sliding words", () => {
  it("one half always fills the strip", () => {
    for (const width of [320, 390, 1280, 1920, 2560]) for (const one of [40, 95, 300, 975, 3000]) for (const base of [2, 3, 9]) {
      const n = marqueeCopies(width, one, base);
      expect(n * one).toBeGreaterThanOrEqual(width);
      expect(n).toBeGreaterThanOrEqual(base);
    }
    expect(marqueeCopies(0, 100, 3)).toBe(3);
    expect(marqueeCopies(1000, 0, 3)).toBe(3);
  });
  it("runs backwards in Arabic, and a screen reader hears the words once", () => {
    const s = of(newRibbon("r"), { items: [w("Sale")] });
    expect(draw(s, ctx("ar"))).toContain("dk-marquee-rev");
    const html = draw(s);
    expect(html).not.toContain("dk-marquee-rev");
    const copies = Number(/data-copies="(\d+)"/.exec(html)?.[1]);
    expect(html.match(/Sale/g)).toHaveLength(copies * 2);
    expect(html.match(/<div class="flex shrink-0 items-center" aria-hidden="true">/g)).toHaveLength((copies - 1) * 2);
  });
});

it("a product's name gets two lines on a card with something beside it (the price, or the round +)", () => {
  const h3 = (cards: object) => {
    const c = ctx();
    const html = draw(of(newCollection("c"), { productIds: [1, 2], count: 2 }), { ...c, config: { ...c.config, cards: { ...c.config.cards, showName: true, showAdd: false, ...cards } } } as Ctx);
    return /<h3[^>]*>/.exec(html)?.[0] ?? "";
  };
  expect(h3({ info: "row" })).toContain("line-clamp-2");
  expect(h3({ info: "stack", showAdd: true, add: "plus" })).toContain("line-clamp-2");
});

describe("the product page's line for what is in the cart", () => {
  it("is not a paragraph: the tall line of Arabic paragraphs (globals.css) pushed its second line out of the pill on a phone", () => {
    for (const lang of ["ar", "en"] as const) {
      const c = { ...ctx(lang), qty: { 1: 2 }, compact: true } as Ctx;
      const html = renderToStaticMarkup(<ProductPage p={c.data.products[0]} ctx={c} onBack={() => {}} />);
      const pill = html.match(/<(\w+) role="status" data-sf-pagein="" class="([^"]*min-w-\[12rem\][^"]*)"/);
      expect(pill?.[1]).toBe("div");
      expect(pill?.[2]).toContain("leading-tight");
    }
  });
});
