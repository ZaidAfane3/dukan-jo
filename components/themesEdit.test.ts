/* What a merchant can change once a theme is on his store: every word, every picture and every block. Each change is saved the
   way the designer saves it and read back the way his store reads it. Every theme of the code is checked, so a new one is too.
   (That his own things arrive with the theme is checked in themesMerchant.test.ts.) */
import { existsSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

const { applyTheme, loadConfig, saveConfig, saveTried, store } = await import("./themeFixture");

const { freeThemes, loadThemeState, themes, tryOn } = await import("./themes");
const { sanitizeDesign } = await import("./safeDesign");
const { defaultConfig } = await import("./storefront/config");
const { withMainColor } = await import("./storefront/mainColor");
const { sidedBlocks } = await import("./storefront/sidedPictures");
const { PICTURE_WIDTHS } = await import("./pictureSizes");
type Config = ReturnType<typeof loadConfig>;

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const PIC = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const cases = themes.flatMap((t) => (["ar", "en"] as const).map((lang) => [t.id, lang, t] as const));

/** The merchant's design with this theme on */
const put = async (t: (typeof themes)[number], lang: "ar" | "en"): Promise<Config> => {
  expect(await applyTheme(t, lang)).toBe(true);
  const c = loadConfig();
  /* it is the theme that is looked at here, not the design he had */
  expect(c.sections.map((s) => s.id)).toEqual(t.build(lang, { samples: false }).sections.map((s) => s.id));
  return c;
};
/** Saved and read back, as his store does */
const saved = (c: Config): Config => sanitizeDesign(clone(c)) as Config;

type Place = { at: string; holder: Record<string, unknown> | unknown[]; key: string | number };
/** Every place in a design that holds what `is` looks for, with its address, list numbers left out ("hero.backgrounds[].image") */
function places(v: unknown, is: (x: unknown) => boolean, at = ""): Place[] {
  if (!v || typeof v !== "object") return [];
  const kids = Array.isArray(v) ? v.map((x, i) => [i, x, `${at}[]`] as const) : Object.entries(v).map(([k, x]) => [k, x, at ? `${at}.${k}` : k] as const);
  return kids.flatMap(([key, x, where]) => (is(x) ? [{ at: where, holder: v as Place["holder"], key }] : places(x, is, where)));
}
const put_ = (p: Place, x: unknown) => void ((p.holder as Record<string | number, unknown>)[p.key] = x);
const isText = (x: unknown) => !!x && typeof x === "object" && typeof (x as { en?: unknown }).en === "string" && typeof (x as { ar?: unknown }).ar === "string" && !!((x as { en: string }).en || (x as { ar: string }).ar);
const isPicture = (x: unknown) => typeof x === "string" && x.startsWith("/demo/");
const inBlocks = (c: Config, is: (x: unknown) => boolean) => c.sections.flatMap((s) => places(s.settings, is, s.type));

beforeEach(async () => {
  await store.clear();
  await store.set("seen-setup", JSON.stringify({ name: "Zaytouna Test", slug: "zaytouna-test", done: [true, true, true, true, true, true] }));
  await store.set("seen-storefront", JSON.stringify(defaultConfig)); // a live store: else the theme would go to his draft
  await store.set("seen-themes", JSON.stringify({ owned: themes.map((t) => ({ id: t.id, at: 1, paid: 0 })), custom: [], active: "dukkan" }));
});

describe("a merchant changes a theme", () => {
  it.each(cases)("%s (%s): every word of every block, in both languages", async (_id, lang, t) => {
    const c = await put(t, lang);
    const texts = inBlocks(c, isText);
    expect(texts.length).toBeGreaterThan(5);
    texts.forEach((p, i) => put_(p, { ...((p.holder as Record<string | number, object>)[p.key]), en: `Mine ${i}`, ar: `لي ${i}` }));
    const all = JSON.stringify(saved(c).sections);
    expect(texts.flatMap((p, i) => (all.includes(`"Mine ${i}"`) && all.includes(`"لي ${i}"`) ? [] : [p.at]))).toEqual([]);
  });

  it.each(cases)("%s (%s): every picture of every block, and none of the theme's stays behind", async (_id, lang, t) => {
    const c = await put(t, lang);
    const pictures = inBlocks(c, isPicture);
    for (const p of pictures) put_(p, PIC);
    const out = saved(c);
    expect(inBlocks(out, isPicture).map((p) => p.at)).toEqual([]);
    expect(inBlocks(out, (x) => x === PIC).length).toBe(pictures.length);
  });

  it.each(cases)("%s (%s): the store color he picks is the one the store draws", async (_id, lang, t) => {
    const c = await put(t, lang), mine = "#c2185b";
    const out = saved(withMainColor(c, mine));
    /* a theme with no color of its own follows the store color already (StorefrontTheme: theme.primary, else the store's) */
    expect(out.theme.primary).toBe(c.theme.primary ? mine : c.theme.primary);
    expect(out.theme.text).toBe(c.theme.text);
    expect(out.theme.background).toBe(c.theme.background);
    /* the buttons in the theme's main color change with it: none is left in the old one */
    if (c.theme.primary) for (const v of [out.theme.buttonColor, out.theme.accent, out.cards.addColor]) expect(v?.toLowerCase()).not.toBe(c.theme.primary.toLowerCase());
    expect(out.sections.map((s) => s.id)).toEqual(c.sections.map((s) => s.id));
  });

  it.each(cases)("%s (%s): the pictures it comes with are there, each with its smaller sizes", async (_id, lang, t) => {
    const files = [...new Set(places(await put(t, lang), isPicture).map((p) => (p.holder as Record<string | number, string>)[p.key]))];
    expect(files.filter((f) => !existsSync(path.join(process.cwd(), "public", f)))).toEqual([]);
    expect(files.filter((f) => f.endsWith(".jpg") && !(f in PICTURE_WIDTHS))).toEqual([]);
  });

  it.each(cases)("%s (%s): moves, hides, copies and deletes any block", async (_id, lang, t) => {
    const c = await put(t, lang);
    const ids = c.sections.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const turned = { ...c, sections: [...c.sections].reverse() };
    expect(saved(turned).sections.map((s) => s.id)).toEqual([...ids].reverse());
    const hidden = { ...c, sections: c.sections.map((s) => ({ ...s, visible: false })) } as Config;
    expect(saved(hidden).sections.filter((s) => s.visible)).toEqual([]);
    for (const s of c.sections) {
      expect(saved({ ...c, sections: c.sections.filter((x) => x !== s) }).sections.map((x) => x.id)).toEqual(ids.filter((x) => x !== s.id));
      const twin = { ...clone(s), id: `${s.id}-copy`, like: s.like ?? s.id } as typeof s;
      const both = saved({ ...c, sections: c.sections.flatMap((x) => (x === s ? [x, twin] : [x])) }).sections;
      expect(both.find((x) => x.id === twin.id)?.settings, s.id).toEqual(both.find((x) => x.id === s.id)?.settings);
      /* the copy keeps the look the theme gives the first one */
      expect(both.find((x) => x.id === twin.id)?.like, s.id).toBe(s.like ?? s.id);
    }
  });
});

describe("what customers read and see before he changes anything", () => {
  /* words written to him ("write something here"), which would go live as they are */
  const ORDERS = /write something|write here|a short line about|say (something|what|a word)|your (title|text|words) here|tell (your )?customers|replace this|add your (text|words|title|picture)|lorem|اكتب هنا|اكتب ما|اكتب عن|سطر قصير عن|سطر قصير عم|ضع هنا|أضف نص|استبدل|نص تجريبي/i;
  /* (lamma is one of the older themes, and keeps its words) */
  it.each(cases.filter(([id]) => id !== "lamma"))("%s (%s): no words of the theme tell him what to write", async (_id, lang, t) => {
    const c = await put(t, lang);
    const words = inBlocks(c, isText).map((p) => (p.holder as Record<string | number, { en: string; ar: string }>)[p.key]).flatMap((w) => [w.en, w.ar]);
    expect(words.filter((w) => ORDERS.test(w ?? ""))).toEqual([]);
  });

  it.each(cases)("%s (%s): a picture with a free side follows the visitor's language", async (_id, lang, t) => {
    const c = await put(t, lang), other = lang === "ar" ? "en" : "ar";
    expect(sidedBlocks(c.sections, lang)).toEqual(c.sections);
    const turned = inBlocks({ ...c, sections: sidedBlocks(c.sections, other) } as Config, isPicture).map((p) => (p.holder as Record<string | number, string>)[p.key]);
    expect(turned.filter((f) => new RegExp(`-${lang}\\.jpg$`).test(f) && f.replace(`-${lang}.jpg`, `-${other}.jpg`) in PICTURE_WIDTHS)).toEqual([]);
    expect(turned.filter((f) => !existsSync(path.join(process.cwd(), "public", f)))).toEqual([]);
  });

  /* a button that leads to a block that is not there would do nothing */
  it.each(cases)("%s (%s): every link to a block leads to one it has", async (_id, lang, t) => {
    const c = await put(t, lang);
    const ids = new Set(c.sections.map((s) => s.id));
    const links: string[] = [];
    const walk = (v: unknown) => {
      if (!v || typeof v !== "object") return;
      for (const [k, x] of Object.entries(v)) {
        if (/^(link|link2|to)$/.test(k) && typeof x === "string" && /^[a-z][\w-]*$/i.test(x)) links.push(x);
        else walk(x);
      }
    };
    walk([c.sections.filter((s) => s.visible), c.nav, c.footer, c.announcement]);
    expect(links.filter((l) => !ids.has(l) && l !== "footer")).toEqual([]);
  });
});

describe("a merchant tries another theme", () => {
  /* a picture, a title, a block's place and a color of his own */
  const change = async (): Promise<string[]> => {
    const c = loadConfig();
    const texts = inBlocks(c, isText);
    put_(texts[0], { en: "My own title", ar: "عنواني أنا" });
    c.sections.push(c.sections.shift()!);
    c.theme = { ...c.theme, primary: "#123456" };
    expect(await saveConfig(c)).toBe(true);
    return c.sections.map((s) => s.id);
  };
  it.each(cases)("%s (%s): finds what he changed when he comes back, however many times", async (id, lang, t) => {
    const other = themes.find((x) => x.id !== id && x.id === (id === "nabd" ? "wahj" : "nabd"))!;
    await put(t, lang);
    const order = await change();
    for (let trip = 0; trip < 3; trip++) {
      expect(await applyTheme(other, lang)).toBe(true);
      expect(JSON.stringify(loadConfig())).not.toContain("My own title");
      expect(await applyTheme(t, lang)).toBe(true);
      const back = loadConfig();
      expect(back.sections.map((s) => s.id)).toEqual(order);
      expect(back.theme.primary).toBe("#123456");
      expect(JSON.stringify(back.sections)).toContain("عنواني أنا");
    }
    const { custom } = loadThemeState();
    expect(custom.filter((c) => c.from === id).length).toBe(1);
    expect(custom.filter((c) => c.from === other.id).length).toBe(0);
  });
  it.each(cases)("%s (%s): a theme he did not change leaves no copy", async (_id, lang, t) => {
    await put(t, lang);
    expect(await applyTheme(themes.find((x) => x.id === (t.id === "nabd" ? "wahj" : "nabd"))!, lang === "ar" ? "en" : "ar")).toBe(true);
    expect(loadThemeState().custom).toEqual([]);
  });
});

describe("a merchant saves a theme straight from the designer", () => {
  const listed = themes.filter((t) => t.inStore !== false && !freeThemes().some((f) => f.id === t.id) && !t.price);
  it.each(listed.map((t) => [t.id] as const))("%s: it is in use, and in My themes once", async (id) => {
    await store.set("seen-themes", JSON.stringify({ owned: [], custom: [], active: "" }));
    const t = themes.find((x) => x.id === id)!;
    for (let i = 0; i < 2; i++) expect(await saveTried(t, "en", tryOn(loadConfig(), t, "en"))).toBe(true);
    const s = loadThemeState();
    expect(s.active).toBe(id);
    expect(s.owned.map((o) => o.id)).toEqual([id]);
  });
  it("a paid theme he did not buy does not join them", async () => {
    await store.set("seen-themes", JSON.stringify({ owned: [], custom: [], active: "" }));
    for (const t of themes.filter((x) => x.price > 0 && !freeThemes().some((f) => f.id === x.id) && x.inStore !== false)) {
      expect(await saveTried(t, "en", tryOn(loadConfig(), t, "en"))).toBe(false);
      expect(store.get("seen-themes") ?? "").not.toContain(t.id);
    }
  });
});
