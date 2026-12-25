/* The store color picked over a theme with a main color of its own: what follows it is decided by how the theme was made,
   so the colors tried on the way never change the result. Each step is saved the way the designer saves it. */
import { describe, expect, it } from "vitest";
import { sanitizeDesign } from "../safeDesign";
import { themes } from "../themes";
import { withMainColor } from "./mainColor";
import type { StorefrontConfig } from "./config";

type Config = StorefrontConfig;
const PINK = "#c2185b", GREEN = "#2e7d32";
const own = themes.filter((t) => t.build("en", { samples: false }).theme.primary);
const cases = own.flatMap((t) => (["ar", "en"] as const).flatMap((lang) => ([false, true] as const).map((samples) => [t.id, lang, samples ? "sample" : "store", t.build(lang, { samples })] as const)));
/* (the names its rows get when saved are made up each time) */
const saved = (c: Config) => JSON.parse(JSON.stringify(sanitizeDesign(JSON.parse(JSON.stringify(c))), (k, v) => (k === "key" ? undefined : v))) as Config;
const pick = (c: Config, ...colors: string[]) => colors.reduce((d, x) => saved(withMainColor(d, x)), saved(c));
/** Where a design holds a color */
const at = (v: unknown, color: string, where = ""): string[] =>
  typeof v === "string" ? (v.toLowerCase() === color ? [where] : []) : v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => at(x, color, where ? `${where}.${k}` : k)) : [];
const of = (id: string, lang: "ar" | "en" = "en") => themes.find((t) => t.id === id)!.build(lang, { samples: false });

describe("the store color over a theme's main color", () => {
  /* white, black, the dark and the lavender the picker offers, and every color the theme itself uses */
  it.each(cases)("%s (%s, %s): colors tried on the way leave no trace, and the first color brings the design back", (_id, _lang, _kind, c) => {
    const first = c.theme.primary!;
    const used = [...new Set(JSON.stringify(c).toLowerCase().match(/#[0-9a-f]{6}\b/g) ?? [])];
    const direct = pick(c, GREEN);
    for (const x of ["#ffffff", "#000000", "#1f0433", "#ae72ff", ...used]) {
      expect(pick(c, x, GREEN), `${x} then green`).toEqual(direct);
      expect(pick(c, x, first), `${x} and back`).toEqual(saved(c));
    }
  }, 60_000);

  it("a bar of his own in the dark default stays as it is", () => {
    for (const t of own) {
      const c = t.build("en", { samples: false });
      const mine: Config = { ...c, announcement: { ...c.announcement, messages: [{ text: { en: "Hello", ar: "مرحبا" }, link: "", color: "#1f0433", textColor: "" }] } };
      expect(pick(mine, "#1f0433", GREEN).announcement, t.id).toEqual(saved(mine).announcement);
    }
  });

  it("Ghosn: the name, the header's words, the prices and the newsletter button follow it", () => {
    const out = pick(of("ghosn"), PINK);
    expect([out.header.text, out.identity.nameColor, out.cards.priceColor]).toEqual([PINK, PINK, PINK]);
    const letter = out.sections.find((s) => s.id === "newsletter")!.settings as { buttonColor?: string };
    expect(letter.buttonColor).toBe(PINK);
  });

  /* a theme whose main color is not black: nothing stays in it. (An empty bar above the header is the merchant's own.) */
  it.each(own.map((t) => t.id).filter((id) => !["mada", "wahj", "jawhar", "nada", "raneen", "majlis", "masar", "lamsa", "farha", "bareeq", "safra", "haqiba", "hattaf"].includes(id)))("%s: nothing is left in the theme's old color", (id) => {
    const c = of(id);
    expect(at({ ...pick(c, PINK), announcement: null }, c.theme.primary!.toLowerCase())).toEqual([]);
  });

  it.each(["mada", "wahj", "jawhar", "nada", "raneen", "majlis", "masar", "lamsa", "farha", "bareeq", "safra", "haqiba", "hattaf"])("%s: black words stay black, and every button follows", (id) => {
    const c = of(id), was = c.theme.primary!.toLowerCase(), out = pick(c, PINK);
    expect(out.theme.text).toBe(c.theme.text);
    for (const [now, then] of [[out.header.text, c.header.text], [out.cards.priceColor, c.cards.priceColor], [out.identity.nameColor, c.identity.nameColor], [out.theme.titleColor, c.theme.titleColor], [out.footer.text, c.footer.text]]) expect(now ?? "").toBe(then ?? "");
    expect(at(out, was).filter((p) => /(^|\.)(buttonColor|addColor)$/.test(p))).toEqual([]);
  });

  it("what the merchant colored stays his, and a copy or a moved picture follows like the first one", () => {
    const c = of("ghosn");
    const his: Config = { ...c, cards: { ...c.cards, priceColor: "#7a0000" } };
    expect(pick(his, GREEN, PINK).cards.priceColor).toBe("#7a0000");
    const letter = c.sections.find((s) => s.id === "newsletter")!;
    const twice: Config = { ...c, sections: [...c.sections, { ...letter, id: "newsletter-copy", like: "newsletter" }] };
    expect((pick(twice, PINK).sections.at(-1)!.settings as { buttonColor?: string }).buttonColor).toBe(PINK);
    const h = of("hattaf"), i = h.sections.findIndex((s) => s.id === "panels");
    const turned: Config = { ...h, sections: h.sections.map((s, n) => (n === i && s.type === "banners" ? { ...s, settings: { ...s.settings, items: [...s.settings.items].reverse() } } : s)) };
    const colors = (d: Config) => (d.sections[i].settings as { items: { accent: string }[] }).items.map((x) => x.accent);
    expect(colors(pick(turned, PINK))).toEqual([...colors(pick(h, PINK))].reverse());
  });
});
