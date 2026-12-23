import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { bannerAuto, bannerButtonIdle, blockLook, heroAuto, heroSizes, taglineAuto, type HeroPart } from "./autoLook";
import { bannerPics, defaultConfig, newBanner, newCollection, sectionTitleSizeOf, type Banner, type SectionConfig, type StorefrontConfig } from "../storefront/config";
import { renderSection, type Ctx } from "../storefront/sections";
import { storeVars } from "../storefront/storeVars";

/* The store draws the block itself; what the designer shows as "Auto" is compared with what is drawn */
const STORE = "#2f6fde";
type Theme = StorefrontConfig["theme"];
const ctx = (theme: Theme): Ctx => ({ lang: "en", compact: false, data: { products: [], categories: [], color: STORE, isDemo: false } as unknown as Ctx["data"], config: { theme, texts: defaultConfig.texts, cards: defaultConfig.cards }, shop: "products", interactive: false, qty: {}, setQty: () => {}, sells: { pays: [], delivers: true } });
const draw = (s: SectionConfig, theme: Theme) => renderToStaticMarkup(<div style={storeVars(theme, STORE).vars}>{renderSection(s, ctx(theme))}</div>);
const theme = (patch: Partial<Theme> = {}): Theme => ({ ...defaultConfig.theme, ...patch });
const themes = [theme(), theme({ background: "#101820", text: "#f5f5f5", titleColor: "#ffd166", accent: "#ff8fb1" }), theme({ buttonColor: "#ffe36e" }), theme({ primary: "#111111", accent: "#c62839" })];

/* the color a text is drawn in: its own, else the nearest one around it, with the store's variables put in */
function colorOf(html: string, word: string): string {
  const stack: { vars: Record<string, string>; color: string; bg: string }[] = [{ vars: {}, color: "", bg: "" }];
  for (const m of html.matchAll(/<(\/?)([a-z0-9]+)([^>]*?)(\/?)>|([^<]+)/gi)) {
    const top = stack[stack.length - 1];
    if (m[5] !== undefined) {
      if (m[5].includes(word)) return value(top.color, top.vars);
      continue;
    }
    if (m[1]) { stack.pop(); continue; }
    if (m[4] || /^(img|br|input|hr)$/i.test(m[2])) continue;
    const vars = { ...top.vars };
    let color = "";
    for (const part of (/style="([^"]*)"/.exec(m[3])?.[1] ?? "").replace(/&#x27;/g, "'").split(";")) {
      const at = part.indexOf(":");
      const [k, v] = [part.slice(0, at).trim(), part.slice(at + 1).trim()];
      if (k.startsWith("--")) vars[k] = v;
      else if (k === "color") color = v;
    }
    const cls = /class="([^"]*)"/.exec(m[3])?.[1] ?? "";
    if (!color) color = /(^| )text-royal/.test(cls) ? "#3c1c54" : /(^| )text-white/.test(cls) ? "#ffffff" : /(?:^| )text-\[(var\([^\]]+\))\]/.exec(cls)?.[1] ?? "";
    stack.push({ vars, color: !color || color === "inherit" || color === "currentColor" ? top.color : value(color, vars), bg: "" });
  }
  throw new Error(`not drawn: ${word}`);
}
const value = (c: string, vars: Record<string, string>): string => {
  const m = /^var\((--[\w-]+)(?:,\s*(.+))?\)$/.exec(c);
  return m ? (vars[m[1]] !== undefined ? value(vars[m[1]], vars) : m[2] ? value(m[2], vars) : c) : c;
};
const sizeOf = (html: string, word: string) => Number(/font-size:(?:clamp\([^)]*?,\s*)?([\d.]+)px/.exec(html.slice(0, html.indexOf(word)).split("<").reverse().find((t) => t.includes("font-size")) ?? "")?.[1]);
const w = (en: string) => ({ en, ar: "" });

describe("the cover", () => {
  type Hero = Extract<SectionConfig, { type: "hero" }>;
  const base = defaultConfig.sections.find((s) => s.type === "hero") as Hero;
  const hero = (patch: Partial<Hero["settings"]>, bg?: string): Hero => ({ ...base, ...(bg ? { bg } : {}), settings: { ...base.settings, title: w("TITLE"), subtitle: w("SUBTITLE"), eyebrow: w("EYEBROW"), button: w("BUTTON"), price: "", backgrounds: [{ kind: "color", color: "", image: "" }], showCards: false, sizes: undefined, colors: undefined, ...patch } });
  const looks: [string, Partial<Hero["settings"]>][] = [["banner", { layout: "banner" }], ["split dark", { layout: "split", panelColor: "#1f0433" }], ["split light", { layout: "split", panelColor: "#f2eee6" }], ["pop", { layout: "pop" }], ["orbit", { layout: "orbit" }], ["orbit, a pale accent", { layout: "orbit", popColors: { accent: "#fff3c4" } }]];
  for (const [name, patch] of looks)
    it(`${name}: the automatic colors are the drawn ones`, () => {
      for (const th of themes) for (const band of [undefined, "#1f0433", "#ffffff"]) {
        const s = hero(patch, band);
        const html = draw(s, th);
        const look = blockLook(th, STORE, band);
        for (const [key, word] of [["title", "TITLE"], ["eyebrow", "EYEBROW"], ["button", "BUTTON"], ["subtitle", "SUBTITLE"]] as [HeroPart, string][]) {
          const drawn = colorOf(html, word);
          /* the orbit's subtitle is mixed by the browser */
          if (drawn.startsWith("color-mix")) continue;
          expect(`${key} ${heroAuto(s.settings, look, key)}`, `${name} ${JSON.stringify(th)} ${band}`).toBe(`${key} ${drawn}`);
        }
      }
    });
  it("the usual sizes are the drawn ones", () => {
    for (const patch of [{ layout: "banner" }, { layout: "banner", height: "tall" }, { layout: "banner", height: "tall", box: { height: 400 } }, { layout: "split" }, { layout: "split", fullWidth: true }, { layout: "pop" }, { layout: "orbit" }] as Partial<Hero["settings"]>[]) {
      const usual = heroSizes(hero(patch).settings);
      const automatic = draw(hero(patch), themes[0]);
      /* the store with the usual sizes written out is the store without them */
      const { price: _p, detail: _d, ...drawn } = usual;
      void _p; void _d;
      expect(draw(hero({ ...patch, sizes: patch.layout === "pop" ? { ...drawn, eyebrow: undefined } : drawn }), themes[0]), JSON.stringify(patch)).toBe(automatic);
    }
  });
});

describe("a promo banner", () => {
  const banner = (patch: Partial<Banner>): Banner => ({ ...newBanner(), title: w("TITLE"), text: w("LINE"), eyebrow: w("EYEBROW"), button: w("BUTTON"), link: "https://example.com", ...patch });
  const block = (b: Banner): SectionConfig => ({ id: "b", type: "banners", visible: true, settings: { items: [b] } });
  const kinds: Partial<Banner>[] = [{}, { position: "center" }, { panel: "light" }, { panel: "dark" }, { panel: "dark", buttonStyle: "outline" }, { variant: "card" }, { variant: "card", bg: "#b9f3d0" }];
  it("the automatic colors are the drawn ones", () => {
    for (const th of themes) for (const k of kinds) {
      const b = banner(k);
      const html = draw(block(b), th);
      const look = blockLook(th, STORE);
      expect(bannerAuto(b, look, STORE, "words"), JSON.stringify([k, th])).toBe(colorOf(html, "TITLE"));
      expect(bannerAuto(b, look, STORE, "eyebrow"), JSON.stringify([k, th])).toBe(colorOf(html, "EYEBROW"));
    }
  });
  it("a button setting is greyed out exactly when it changes nothing on the store", () => {
    for (const k of [...kinds, { buttonStyle: "outline" }, { position: "center", accent: "#ffd166" }, { position: "bottom-start", accent: "#ffd166" }, { variant: "card", accent: "#c62839" }, { panel: "light", accent: "#c62839" }] as Partial<Banner>[]) {
      const b = banner(k);
      const idle = bannerButtonIdle(b);
      const now = draw(block(b), themes[0]);
      const button = (h: string) => h.slice(h.lastIndexOf("<a ", h.indexOf("BUTTON")), h.indexOf("BUTTON"));
      const style = draw(block({ ...b, buttonStyle: b.buttonStyle === "outline" ? "filled" : "outline" }), themes[0]);
      const color = draw(block({ ...b, accent: b.accent === "#0f4c81" ? "#111111" : "#0f4c81" }), themes[0]);
      expect([JSON.stringify(k), !!idle.style]).toEqual([JSON.stringify(k), button(style) === button(now)]);
      expect([JSON.stringify(k), !!idle.color]).toEqual([JSON.stringify(k), button(color) === button(now)]);
    }
  });
  it("an empty extra picture never gives its place to the next one", () => {
    const a = { x: 1, y: 1, zoom: 1 }, c = { x: 9, y: 9, zoom: 2 };
    expect(bannerPics({ image: "", pos: a, images: ["", "p2", "p3"], imagesPos: [a, c] })).toEqual([{ src: "", pos: a }, { src: "p2", pos: c }, { src: "p3", pos: undefined }]);
    expect(bannerPics({ image: "m" })).toEqual([{ src: "m", pos: undefined }]);
  });
});

describe("titles and the text block", () => {
  it("the section titles' usual size is the drawn one, in every title style", () => {
    for (const titleStyle of ["bold", "light", "pop", "ornament"] as const) for (const sectionTitleSize of [undefined, 30]) {
      const th = theme({ titleStyle, sectionTitleSize });
      const s = { ...newCollection("c"), settings: { ...newCollection("c").settings, title: w("TITLE"), productIds: [1] } } as SectionConfig;
      const c = ctx(th);
      c.design = { select: () => {} } as unknown as Ctx["design"];
      const html = renderToStaticMarkup(<>{renderSection(s, c)}</>);
      expect(sizeOf(html, "TITLE")).toBe(sectionTitleSizeOf(th));
    }
  });
  it("the text block's colors, also on a background of its own", () => {
    for (const th of themes) for (const band of [undefined, "#1f0433"]) for (const style of ["plain", "statement"] as const) {
      const s: SectionConfig = { id: "t", type: "text", visible: true, ...(band ? { bg: band } : {}), settings: { title: w("TITLE"), body: w("BODY"), align: "start", tint: false, style, eyebrow: w("EYEBROW") } };
      const html = draw(s, th);
      const look = blockLook(th, STORE, band);
      expect(look.title).toBe(colorOf(html, "TITLE"));
      if (style === "statement") expect(look.accent).toBe(colorOf(html, "EYEBROW"));
    }
  });
  it("the line under the name: the plain accent, or readable on a header of its own color", () => {
    expect(taglineAuto("#ae72ff", "", "#1f0433")).toBe("#ae72ff");
    expect(taglineAuto("#ffffff", "#1f0433", "#f4efe6")).toBe("#ffffff");
    expect(taglineAuto("#1f0433", "#1f0433", "#f4efe6")).not.toBe("#1f0433");
  });
});
