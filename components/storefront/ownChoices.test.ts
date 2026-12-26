import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { themes } from "../themes";
import { sanitizeDesign } from "../safeDesign";
import type { SectionConfig, StorefrontConfig } from "./config";
import { blockChoices, blockOwn, itemChoices, storeChoices, storeOwn } from "./ownChoices";

const css = readFileSync(path.join(process.cwd(), "app/globals.css"), "utf8");
/* the settings each theme's CSS gives way for, read from its rules */
const read = new Map<string, Set<string>>();
const gives = (id: string) => {
  const known = read.get(id);
  if (known) return known;
  const list = new Set<string>();
  for (const sel of css.split(/[{}]/)) if (sel.includes("data-sf-own") && sel.includes("data-sf-fx")) for (const one of sel.split(/,\s*(?=\[data-sf-fx|:is\()/)) if (one.includes(`data-sf-fx~="${id}"`) || one.includes("[data-sf-fx] ")) for (const m of one.matchAll(/data-sf-own~="([^"]+)"/g)) list.add(m[1]);
  read.set(id, list);
  return list;
};
const designs = themes.flatMap((t) => (["ar", "en"] as const).flatMap((lang) => [false, true].map((samples) => ({ id: t.id, c: t.build(lang, { samples }) })))).filter((x) => x.c.theme.fx?.length);
const own = (c: StorefrontConfig) => (storeOwn(c) ?? "").split(" ").filter(Boolean);
const block = (c: StorefrontConfig, id: string) => c.sections.find((s) => s.id === id)!;
const made = (id: string) => themes.find((t) => t.id === id)!.build("ar", { samples: true });
const words = (s?: string) => (s ?? "").split(" ").filter(Boolean);

describe("what the merchant chose over a theme's own look", () => {
  it("a theme as it came has nothing of the merchant's: its CSS draws everything", () => {
    const wrong: string[] = [];
    for (const { id, c } of designs) {
      /* every touch the design has: the theme's own and the shared ones (pillAdd, barAdd …) */
      const given = new Set(c.theme.fx!.flatMap((x) => [...gives(x)]));
      for (const k of own(c)) if (given.has(k)) wrong.push(`${id} store ${k}`);
      for (const s of c.sections) {
        const o = blockOwn(c.theme, s);
        for (const k of [...words(o.block), ...(o.items ?? []).flatMap(words)]) if (given.has(k)) wrong.push(`${id} ${s.id} ${k}`);
      }
    }
    expect([...new Set(wrong)]).toEqual([]);
  });

  it("a choice that is not the theme's is named, and picking the theme's again takes the name away", () => {
    const c = made("bareeq");
    expect(c.theme.buttonShape).toBe("soft");
    const square = { ...c, theme: { ...c.theme, buttonShape: "square" as const } };
    expect(own(square)).toContain("shape");
    expect(own({ ...square, theme: { ...square.theme, buttonShape: "soft" } })).not.toContain("shape");
    const farha = made("farha");
    expect(own({ ...farha, cards: { ...farha.cards, style: "outline" } })).toContain("card");
  });

  it("a setting a saved design lacks is the theme's own look, not a choice", () => {
    const wrong: string[] = [];
    const say = (id: string, c: StorefrontConfig) => {
      for (const k of own(c)) wrong.push(`${id} store ${k}`);
      for (const s of c.sections) {
        const o = blockOwn(c.theme, s);
        for (const k of [...words(o.block), ...(o.items ?? []).flatMap(words)]) wrong.push(`${id} ${s.id} ${k}`);
      }
    };
    /* the same design with every setting a look can hang on gone: only what a design needs to be read stays */
    for (const { id, c } of designs) say(id, {
      ...c,
      theme: { primary: c.theme.primary, background: c.theme.background, text: c.theme.text, fx: c.theme.fx } as StorefrontConfig["theme"],
      cards: {} as StorefrontConfig["cards"],
      footer: { ...c.footer, sizes: undefined },
      sections: c.sections.map((s) => ({ ...s, titleLook: undefined, settings: s.type === "banners" ? { items: s.settings.items.map(({ image }) => ({ image })) } : {} }) as unknown as SectionConfig),
    });
    expect([...new Set(wrong)]).toEqual([]);
  });

  it("any other size or number per row is a choice, and works", () => {
    const size = (id: string, b: string, title: number) => { const c = made(id), s = block(c, b); return words(blockOwn(c.theme, { ...s, settings: { ...s.settings, sizes: { title } } } as SectionConfig).block); };
    for (const [id, b, other] of [["anaqa", "why", 30], ["bareeq", "pay", 24], ["hadiya", "ask", 28], ["safra", "parts", 30]] as const) expect([id, size(id, b, other)]).toEqual([id, ["size:title"]]);
    const khatwa = made("khatwa");
    expect(own({ ...khatwa, footer: { ...khatwa.footer, sizes: { ...khatwa.footer.sizes, title: 18 } } })).toEqual(["foot-title"]);
    const sides = block(made("raneen"), "sides") as Extract<SectionConfig, { type: "banners" }>;
    for (const o of blockOwn(made("raneen").theme, { ...sides, settings: { ...sides.settings, items: sides.settings.items.map((x) => ({ ...x, titleSize: 28 })) } }).items!) expect(words(o)).toEqual(["size:title"]);
    /* Bareeq's sliding rows show 2 beside each other; some are only in the sample, some only in the merchant's store */
    const rows = designs.filter((x) => x.id === "bareeq").flatMap(({ c }) => c.sections.filter((s) => ["products", "lips", "nails", "gifts"].includes(s.id)).map((s) => [s.id, words(blockOwn(c.theme, { ...s, settings: { ...s.settings, columns: 3 } } as SectionConfig).block)] as const));
    expect(new Set(rows.map(([id]) => id)).size).toBe(4);
    for (const [id, names] of rows) expect([id, names]).toEqual([id, ["columns"]]);
  });

  it("where a theme comes with more than one value, each of them is the theme's", () => {
    /* Raneen's categories: 4 in a row in the merchant's store, 6 in the sample */
    const c = made("raneen"), s = block(c, "types");
    const at = (columns: number) => words(blockOwn(c.theme, { ...s, settings: { ...s.settings, columns } } as SectionConfig).block);
    expect([at(4), at(6), at(5)]).toEqual([[], [], ["columns"]]);
  });

  it("turning a look of the theme off, or back to usual, is a choice", () => {
    const spaced = designs.find(({ c }) => c.theme.buttonText === "spaced" && storeOwn({ ...c, theme: { ...c.theme, buttonText: "plain" } }))!.c;
    expect(own({ ...spaced, theme: { ...spaced.theme, buttonText: "plain" } })).toContain("btntext");
    const riwaq = made("riwaq");
    expect(own({ ...riwaq, theme: { ...riwaq.theme, titleWeight: "bold" } })).toContain("title-weight");
    const c = made("wishah");
    expect(own({ ...c, theme: { ...c.theme, buttonShape: "auto" } })).toContain("shape");
    /* and the cleaner keeps those words */
    const kept = sanitizeDesign({ ...c, theme: { ...c.theme, buttonShape: "auto", buttonText: "plain", titleWeight: "bold" } }).theme!;
    expect([kept.buttonShape, kept.buttonText, kept.titleWeight]).toEqual(["auto", "plain", "bold"]);
  });

  it("the round buttons of a theme are the shape he picks, not one fixed in the CSS", () => {
    const rules = css.split(/[{}]/).flatMap((x, i, all) => (x.includes('data-sf-fx~="pillForms"') ? [all[i + 1]] : []));
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) expect(r).not.toMatch(/999px/);
    /* so each of them must come with round buttons */
    for (const { id, c } of designs) if ((c.theme.fx as string[]).includes("pillForms")) expect([id, c.theme.buttonShape]).toEqual([id, "round"]);
  });

  it("a store color that changes is not a choice of a button color", () => {
    const c = made("wishah");
    const recolored = { ...c, theme: { ...c.theme, primary: "#c01040", buttonColor: "#c01040" } };
    expect(own(recolored)).not.toContain("btnfill");
    expect(own({ ...recolored, theme: { ...recolored.theme, buttonColor: "#1040c0" } })).toContain("btnfill");
  });

  it("a block names its own size, a copy of it too, and an emptied size is the theme's again", () => {
    const c = made("souq");
    const picks = block(c, "picks");
    const at = (s: SectionConfig, size?: number) => words(blockOwn(c.theme, { ...s, titleLook: { ...s.titleLook, size } }).block);
    expect(at(picks, 20)).toContain("title-size");
    expect(at({ ...picks, id: "copy-1", like: "picks" } as SectionConfig, 20)).toContain("title-size");
    expect(at(picks, undefined)).not.toContain("title-size");
  });

  it("categories in one row show as many as he picks, in every theme that has such a row", () => {
    for (const { id, c } of designs) for (const s of c.sections) if (s.type === "tiles" && s.settings.columns !== 8) expect([id, s.id, words(blockOwn(c.theme, { ...s, settings: { ...s.settings, columns: 8 } }).block)]).toEqual([id, s.id, ["columns"]]);
  });

  it("one banner's choice is that banner's only", () => {
    const c = made("mawja");
    const b = block(c, "pair") as Extract<SectionConfig, { type: "banners" }>;
    const items = b.settings.items.map((x, i) => (i === 1 ? { ...x, titleSize: 20 } : x));
    const o = blockOwn(c.theme, { ...b, settings: { ...b.settings, items } });
    expect(words(o.items?.[1])).toContain("size:title");
    expect(words(o.items?.[0])).toEqual([]);
  });

  it("a design with no theme's CSS names nothing", () => {
    for (const t of themes) {
      const c = t.build("ar", { samples: false });
      if (c.theme.fx?.length) continue;
      expect(storeOwn({ ...c, theme: { ...c.theme, buttonShape: "square" } })).toBeUndefined();
      for (const s of c.sections) expect(blockOwn(c.theme, s)).toEqual({});
    }
  });

  it("every name in the CSS is one a design can say", () => {
    const said = new Set<string>(designs.flatMap(({ c }) => storeChoices(c).map(([k]) => k)));
    for (const { c } of designs) for (const s of c.sections) {
      for (const [k] of blockChoices(s)) said.add(k);
      if (s.type === "banners") for (const b of s.settings.items) for (const [k] of itemChoices(b)) said.add(k);
    }
    const asked = new Set([...css.matchAll(/data-sf-own~="([^"]+)"/g)].map((m) => m[1]));
    const parts = /^(size|color|align|bold):(title|subtitle|body|eyebrow|button|text)$/;
    expect([...asked].filter((k) => !said.has(k) && !parts.test(k))).toEqual([]);
  });
});
