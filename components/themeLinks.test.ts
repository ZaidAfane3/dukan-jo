/* What is the theme's and what is the merchant's in the menu and the footer (themes.ts), over every pair of themes, there and
   back, in Arabic and English: nothing the merchant wrote is lost or twice, nothing deleted is back, a theme's own link leaves
   with it, and the order is as it was left. Every change is saved the way the designer saves it. */
import { beforeEach, describe, expect, it, vi } from "vitest";

/* every pair of themes: many switches in one test */
vi.setConfig({ testTimeout: 60_000 });

const { applyTheme, copyTheme, customizeTheme, loadConfig, saveConfig, saveDesignAsTheme, saveTried, store } = await import("./themeFixture");

const { defaultConfig, footerColumns } = await import("./storefront/config");
const { defaultTheme, loadThemeState, lookOf, savedThemeInfo, themes, tryOn } = await import("./themes");
const { saveTemplate } = await import("./storefront/storage");
type Config = typeof defaultConfig;
type Link = Config["nav"]["links"][number];
type Theme = (typeof themes)[number];

const all: Theme[] = [defaultTheme, ...themes];
const get = (id: string) => all.find((t) => t.id === id)!;
const langs = ["ar", "en"] as const;
type L = (typeof langs)[number];
const cases = all.flatMap((t) => langs.map((lang) => [t.id, lang, t] as const));
/* a pair is run in one language and the way back in the other; ALL_PAIRS=1 runs each in both (some two minutes) */
const skip = (a: Theme, b: Theme, lang: L) => a === b || (!process.env.ALL_PAIRS && all.indexOf(a) < all.indexOf(b) !== (lang === "ar"));
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const bi = (en: string, ar: string) => ({ en, ar });
const page = (id: number, en: string, ar: string, type: 0 | 1 | 2 = 0) => ({ id, type, published: true, footer: true, title: { en, ar }, content: { en: `${en} text`, ar: `نص ${ar}` }, created: id });
const pages = [page(1, "Return policy", "سياسة الاسترجاع", 1), page(77, "Wholesale", "بيع الجملة"), page(80, "Delivery", "التوصيل")];

/* the plainest links a shop can have: many themes bring the very same ones */
const OWN: Link[] = [
  { key: "own1", en: "Shop", ar: "تسوّق", to: "products" },
  { key: "own2", en: "Contact us", ar: "تواصل معنا", to: "footer" },
  { key: "own3", en: "Products", ar: "المنتجات", to: "products" },
  { key: "own4", en: "Home", ar: "الرئيسية", to: "hero" },
];
/** The same on a theme, "Home" to its first block */
const ownOn = (t: Theme) => OWN.map((l) => (l.to === "hero" ? { ...l, to: t.build("en", { samples: false }).sections[0].id } : { ...l }));

/** The designer's Save */
const save = async (c: Config) => { expect(await saveConfig(clone(c))).toBe(true); };
const change = async (fn: (c: Config) => void) => { const c = loadConfig(); fn(c); await save(c); };
const go = async (t: Theme, lang: L) => expect(await applyTheme(t, lang)).toBe(true);
/** The links as customers get them, in order (`to` apart: a link to a block that a design does not have is led elsewhere) */
const words = (l: { en: string; ar: string }) => `${l.en} / ${l.ar}`;
const menu = () => loadConfig().nav.links.map((l) => `${words(l)} > ${l.to ?? ""} ${l.menu?.kind ?? ""}`);
const menuWords = () => loadConfig().nav.links.map(words);
const footer = () => footerColumns(loadConfig().footer).filter((c) => c.kind === "custom").map((c) => ({ id: c.id, title: c.title, links: (c.links ?? []).map((l) => `${words(l.label)} > ${l.link}`) }));
const owned = () => themes.map((t) => ({ id: t.id, at: 1, paid: 0 }));

/** A live store on this theme with nothing of its own */
async function start(t: Theme, lang: L) {
  await store.set("seen-storefront", JSON.stringify(defaultConfig));
  await store.set("seen-themes", JSON.stringify({ owned: owned(), custom: [], active: "dukkan" }));
  await store.set("seen-pages", JSON.stringify(pages));
  if (t !== defaultTheme) await go(t, lang);
}
/** The same as it was saved before the marks (and before this many themes) */
async function startBefore(t: Theme, links: Link[], active = t.id) {
  const c = clone(t === defaultTheme ? defaultConfig : { ...defaultConfig, ...t.build("en", { samples: false }) }) as Config;
  c.nav.links = [...c.nav.links, ...clone(links)];
  await store.set("seen-storefront", JSON.stringify(c));
  await store.set("seen-themes", JSON.stringify({ owned: owned(), custom: [], active }));
  await store.set("seen-pages", JSON.stringify(pages));
}

beforeEach(async () => {
  await store.clear();
  await store.set("seen-setup", JSON.stringify({ name: "Zaytouna Test", slug: "zaytouna-test", done: [true, true, true, true, true, true] }));
});

describe("the menu, from every theme to every other and back", () => {
  it.each(cases)("%s (%s): plain links the merchant wrote stay, once each, in their order", async (_id, lang, a) => {
    for (const b of all) {
      if (skip(a, b, lang)) continue;
      await start(a, lang);
      await change((c) => void c.nav.links.push(...ownOn(a)));
      const before = menu();
      await go(b, lang);
      const there = loadConfig().nav.links;
      expect(there.filter((l) => l.key?.startsWith("own")).map((l) => l.key), b.id).toEqual(OWN.map((l) => l.key));
      expect(new Set(there.map(words)).size, `${b.id}: ${menuWords()}`).toBe(there.length);
      /* and each leads to something that is there */
      const ids = new Set([...loadConfig().sections.map((s) => s.id), "products", "footer"]);
      expect(there.filter((l) => l.to && !l.to.startsWith("page:") && !ids.has(l.to)), b.id).toEqual([]);
      /* none of the theme's that was left, but one the new theme has too */
      const theirs = new Set(b.build(lang, { samples: false }).nav.links.map(words));
      expect(there.filter((l) => !l.key?.startsWith("own") && !theirs.has(words(l))), b.id).toEqual([]);
      await go(a, lang);
      expect(menu(), b.id).toEqual(before);
    }
  });

  it.each(cases)("%s (%s): one deleted, one renamed and one led elsewhere on another theme are so on the way back", async (_id, lang, a) => {
    for (const b of all) {
      if (skip(a, b, lang)) continue;
      await start(a, lang);
      await change((c) => void c.nav.links.push(...ownOn(a)));
      const before = loadConfig().nav.links;
      await go(b, lang);
      await change((c) => {
        c.nav.links = c.nav.links.filter((l) => l.key !== "own1").map((l) => (l.key === "own2" ? { ...l, en: "Write to us", ar: "اكتب لنا" } : l.key === "own3" ? { ...l, to: "https://wa.me/1" } : l));
      });
      await go(a, lang);
      expect(menuWords(), b.id).toEqual(before.filter((l) => l.key !== "own1").map((l) => (l.key === "own2" ? "Write to us / اكتب لنا" : words(l))));
      expect(loadConfig().nav.links.find((l) => l.key === "own3")?.to, b.id).toBe("https://wa.me/1");
    }
  });

  it.each(cases)("%s (%s): a link of the theme deleted, one renamed and the order changed come back so; what is deleted later does not", async (_id, lang, a) => {
    for (const b of all) {
      if (skip(a, b, lang)) continue;
      await start(a, lang);
      if (loadConfig().nav.links.length < 3) return;
      await change((c) => {
        const [first, second, ...rest] = c.nav.links;
        void first;
        c.nav.links = [...rest, clone(OWN[2]), { ...second, en: "My words", ar: "كلماتي" }, clone(OWN[0])];
      });
      const before = menu();
      await go(b, lang);
      expect(menuWords().filter((w) => w === "My words / كلماتي"), b.id).toHaveLength(1);
      await go(a, lang);
      expect(menu(), b.id).toEqual(before);
      await go(b, lang);
      await change((c) => { c.nav.links = c.nav.links.filter((l) => l.en !== "My words" && l.key !== "own1"); });
      await go(a, lang);
      /* (own1 was put last) */
      expect(menu(), b.id).toEqual(before.slice(0, -1).filter((l) => !l.startsWith("My words")));
    }
  });

  it.each(cases)("%s (%s): nothing deleted on the way comes back, through every theme in turn", async (_id, lang, a) => {
    await start(a, lang);
    await change((c) => { c.nav.links = clone(OWN); });
    const at = all.indexOf(a);
    const way = [...all.slice(at + 1), ...all.slice(0, at)];
    for (const [i, b] of way.entries()) {
      await go(b, lang);
      if (i < 4) await change((c) => { c.nav.links = c.nav.links.filter((l) => l.key !== OWN[i].key); });
      expect(loadConfig().nav.links.filter((l) => l.key?.startsWith("own")).length, b.id).toBe(Math.max(0, 3 - i));
    }
    await go(a, lang);
    expect(loadConfig().nav.links, a.id).toEqual([]);
  });

  it("the side menu leaves out the same links after the trip", async () => {
    await start(get("riwaq"), "en");
    await change((c) => {
      c.nav.links.push(...clone(OWN));
      const at = [1, c.nav.links.findIndex((l) => l.key === "own2")].map(String);
      c.drawer.items = c.drawer.items.map((x) => (x.kind === "links" ? { ...x, hidden: at } : x));
    });
    const out = () => { const c = loadConfig(); return (c.drawer.items.find((x) => x.kind === "links")?.hidden ?? []).map((i) => words(c.nav.links[Number(i)])); };
    const before = out();
    expect(before).toHaveLength(2);
    await go(get("wahj"), "en");
    expect(out()).toEqual([words(OWN[1])]);
    await go(get("riwaq"), "en");
    expect(out()).toEqual(before);
  });
});

describe("a store saved before the marks", () => {
  const before = ["dukkan", "mada", "atelier", "lamma"].map((id) => [id, get(id)] as const);
  it.each(before)("%s: the merchant's plain links stay on every theme, and the theme's own leave with it", async (_id, a) => {
    for (const lang of langs) {
      for (const b of all) {
        if (a === b) continue;
        await startBefore(a, OWN);
        await go(b, lang);
        const there = loadConfig().nav.links;
        expect(there.filter((l) => l.key?.startsWith("own")).map(words), b.id).toEqual(OWN.map(words));
        const theirs = new Set(b.build(lang, { samples: false }).nav.links.map(words));
        expect(there.filter((l) => !l.key?.startsWith("own") && !theirs.has(words(l))), b.id).toEqual([]);
        await change((c) => { c.nav.links = c.nav.links.filter((l) => l.key !== "own1"); });
        await go(a, lang);
        expect(loadConfig().nav.links.filter((l) => l.key?.startsWith("own")).map(words), b.id).toEqual(OWN.slice(1).map(words));
      }
    }
  });
  it.each([["mada", "A short line about your new collection", "سطر قصير عن مجموعتك الجديدة"], ["atelier", "A short line about your best product", "سطر قصير عن أفضل منتج لديك"]])("%s untouched, with the words it had then: no copy is kept", async (id, en, ar) => {
    await start(get(id), "ar");
    const c = loadConfig();
    Object.assign(c.sections[0].settings, { subtitle: bi(en, ar) });
    /* (without the marks) */
    await store.set("seen-storefront", JSON.stringify(c, (k, v) => (k === "by" || k === "made" ? undefined : v)));
    await go(get("wahj"), "ar");
    expect(loadThemeState().custom).toEqual([]);
  });
  it("a design saved then with no theme's name on it: its own theme's links leave with it", async () => {
    await startBefore(get("mada"), OWN);
    const mine = { id: "mine-old", name: "My design", at: 1, look: lookOf(loadConfig()) };
    await store.set("seen-themes", JSON.stringify({ owned: owned(), custom: [mine], active: "mine-old" }));
    await go(get("souq"), "en");
    expect(menuWords().filter((w) => /^(Sale|New) /.test(w))).toEqual([]);
    expect(loadConfig().nav.links.filter((l) => l.key?.startsWith("own"))).toHaveLength(4);
  });
  it("a copy kept then keeps a link the store does not have", async () => {
    await startBefore(get("lamma"), OWN);
    const mine = { id: "mine-old", name: "Lamma (my copy)", at: 1, from: "lamma", look: lookOf(loadConfig()) };
    await startBefore(defaultTheme, OWN.slice(0, 2));
    await store.set("seen-themes", JSON.stringify({ owned: owned(), custom: [mine], active: "dukkan" }));
    await go(get("lamma"), "en");
    expect(loadConfig().nav.links.filter((l) => l.key?.startsWith("own")).map(words)).toEqual(OWN.map(words));
  });
});

describe("the footer, from every theme to every other and back", () => {
  const help = { id: "col-own", kind: "custom" as const, visible: true, title: bi("Help", "مساعدة"), links: [{ id: "h1", label: bi("Wholesale orders", "طلبات الجملة"), link: "page:77", visible: true }, { id: "h2", label: bi("Old branch", "الفرع القديم"), link: "https://example.com/a", visible: true }] };
  const added = { id: "tab-own", label: bi("Big orders", "طلبات كبيرة"), link: "page:77", visible: true };
  /** The store with a column of its own, and a link added to the theme's first column, whose first link is renamed */
  const begin = async (a: Theme, lang: L) => {
    await start(a, lang);
    let id = "";
    await change((c) => {
      const cols = footerColumns(c.footer), theirs = cols.find((x) => x.kind === "custom" && x.links?.length);
      if (theirs) {
        id = theirs.id;
        theirs.links = [{ ...theirs.links![0], label: bi("My label", "كلمتي") }, ...theirs.links!.slice(1), clone(added)];
      }
      c.footer.columns = [clone(help), ...cols];
    });
    return id;
  };

  it.each(cases)("%s (%s): own columns and links stay once, the theme's leave, and all is as it was on the way back", async (_id, lang, a) => {
    for (const b of all) {
      if (skip(a, b, lang)) continue;
      const id = await begin(a, lang), before = footer();
      await go(b, lang);
      const there = footer(), theirs = new Set(footerColumns(b.build(lang, { samples: false }).footer).map((c) => c.id));
      expect(there.filter((c) => c.id === "col-own"), b.id).toEqual(before.filter((c) => c.id === "col-own"));
      const left = there.filter((c) => c.id !== "col-own" && !theirs.has(c.id));
      if (id && !theirs.has(id)) expect(left.map((c) => c.links.map((l) => l.split(" / ")[0])), b.id).toEqual([["My label", "Big orders"]]);
      else expect(left, b.id).toEqual([]);
      await go(a, lang);
      expect(footer(), b.id).toEqual(before);
    }
  });

  it.each(cases)("%s (%s): what is deleted or renamed on another theme is so on the way back", async (_id, lang, a) => {
    for (const b of all) {
      if (skip(a, b, lang)) continue;
      const id = await begin(a, lang), before = footer();
      await go(b, lang);
      await change((c) => {
        c.footer.columns = c.footer.columns!.map((x) => ({ ...x, links: x.links?.filter((l) => l.id !== "h2" && l.id !== "tab-own").map((l) => (l.id === "h1" ? { ...l, label: bi("For shops", "للمتاجر") } : l)) }));
      });
      await go(a, lang);
      const own = before.map((c) => ({ ...c, links: c.links.filter((l) => !/^(Old branch|Big orders)/.test(l)).map((l) => l.replace("Wholesale orders / طلبات الجملة", "For shops / للمتاجر")) }));
      expect(footer(), b.id).toEqual(own);
      await go(b, lang);
      await change((c) => { c.footer.columns = c.footer.columns!.filter((x) => x.id !== "col-own" && x.id !== id); });
      await go(a, lang);
      expect(footer().some((c) => c.id === "col-own"), b.id).toBe(false);
      expect(JSON.stringify(footer()), b.id).not.toContain("My label");
    }
  });

  it.each(cases)("%s (%s): its columns leave with it after a page was renamed, translated, written or deleted", async (_id, lang, a) => {
    for (const b of all) {
      if (skip(a, b, lang)) continue;
      const theirs = new Set(footerColumns(b.build(lang, { samples: false }).footer).map((c) => c.id));
      for (const then of [
        pages.map((p) => ({ ...p, title: bi(`${p.title.en} 2027`, `${p.title.ar} ٢٠٢٧`) })),
        pages.slice(1),
        [...pages, page(90, "Size guide", "دليل المقاسات"), page(91, "About us", "من نحن")],
      ]) {
        await start(a, lang);
        await store.set("seen-pages", JSON.stringify(then));
        await go(b, lang);
        expect(footer().filter((c) => !theirs.has(c.id)), b.id).toEqual([]);
      }
    }
  });

  /* (the other themes of then have no column of their own) */
  it.each(["mada"])("%s, saved before the marks: its columns leave with it, own links stay", async (id) => {
    for (const b of all) {
      if (b.id === id) continue;
      await startBefore(get(id), []);
      const c = loadConfig();
      const theirs = c.footer.columns!.find((x) => x.kind === "custom" && x.links?.length)!;
      theirs.links!.push(clone(added));
      await save(c);
      await go(b, "ar");
      const has = new Set(footerColumns(b.build("ar", { samples: false }).footer).map((x) => x.id));
      expect(footer().filter((x) => !has.has(x.id)).flatMap((x) => x.links.map((l) => l.split(" / ")[0])), b.id).toEqual(has.has(theirs.id) ? [] : ["Big orders"]);
      expect(JSON.stringify(footer()).split("Big orders").length, b.id).toBe(2);
    }
  });
});

describe("which designs are kept in My themes", () => {
  const custom = () => loadThemeState().custom;
  const other = (t: Theme) => get(t.id === "nabd" ? "wahj" : "nabd");
  const PIC = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

  it.each(cases)("%s (%s): a page, a logo or a renamed page since is no change of the theme", async (_id, lang, t) => {
    const since: [string, () => Promise<unknown>][] = [
      ["pages", () => store.set("seen-pages", JSON.stringify([...pages, page(90, "Size guide", "دليل المقاسات"), page(91, "About us", "من نحن"), page(92, "Questions", "أسئلة")]))],
      ["no page before", () => store.set("seen-pages", JSON.stringify(pages))],
      ["logo in the designer", () => change((c) => { c.identity.logo = { kind: "image", sample: "star", image: PIC } as Config["identity"]["logo"]; c.identity.showLogo = true; })],
      ["logo in setup", () => store.set("seen-setup", JSON.stringify({ ...JSON.parse(store.get("seen-setup")!), logo: PIC }))],
    ];
    const setup = store.get("seen-setup")!;
    for (const [what, run] of since) {
      await store.set("seen-setup", setup);
      await start(defaultTheme, lang);
      if (what === "no page before") await store.set("seen-pages", "[]");
      await go(t, lang);
      await run();
      await go(other(t), lang);
      expect(custom().map((c) => c.name), what).toEqual([]);
    }
  });

  it.each(cases)("%s (%s): a link of its footer or menu deleted is a change, and stays deleted", async (_id, lang, t) => {
    for (const part of ["nav", "footer"] as const) {
      await start(t, lang);
      let gone = "";
      await change((c) => {
        if (part === "nav") gone = c.nav.links.length ? words(c.nav.links.pop()!) : "";
        else for (const col of c.footer.columns ?? []) if (!gone && col.kind === "custom" && (col.links?.length ?? 0) > 1) gone = words(col.links!.pop()!.label);
      });
      if (!gone) continue;
      const left = part === "nav" ? menu() : footer();
      await go(other(t), lang);
      expect(custom(), part).toHaveLength(1);
      await go(t, lang);
      expect(part === "nav" ? menu() : footer(), part).toEqual(left);
    }
  });

  /* what the designer's "remove", "none" and "Reset" do: the setting is gone, not empty */
  it.each(cases)("%s (%s): a thing only taken away or reset is a change, and stays so", async (_id, lang, t) => {
    type Any = Record<string, unknown>;
    type Has = (s: Config["sections"][number]) => unknown;
    /* the first block with it, by its id: the next one may have the same setting */
    const block = (c: Config, has: Has) => { const id = first.sections.find(has)?.id; return c.sections.find((s) => s.id === id); };
    let first = defaultConfig;
    const taken: [string, (c: Config) => Any | undefined, string][] = [
      ["the photo of a text block", (c) => block(c, (s) => s.type === "text" && s.settings.image)?.settings as Any, "image"],
      ["the background of a block", (c) => block(c, (s) => s.bg) as Any | undefined, "bg"],
      ["the background of the perks' cards", (c) => block(c, (s) => s.type === "perks" && s.settings.cardBg)?.settings as Any, "cardBg"],
      ["the color of a banner's title", (c) => (block(c, (s) => (s.settings as { colors?: Any }).colors?.title)?.settings as { colors?: Any } | undefined)?.colors, "title"],
      ["the button color", (c) => c.theme as Any, "buttonColor"],
      ["the color of the store's name", (c) => c.identity as Any, "nameColor"],
      ["the cart color", (c) => c.nav as Any, "cartColor"],
    ];
    const lost: string[] = [];
    for (const [what, at, key] of taken) {
      await start(t, lang);
      first = loadConfig();
      if (at(first)?.[key] === undefined) continue;
      await change((c) => void delete at(c)![key]);
      await go(other(t), lang);
      if (custom().length !== 1) lost.push(`${what}: ${custom().length} copies`);
      await go(t, lang);
      if (at(loadConfig())?.[key] !== undefined) lost.push(`${what} is back`);
    }
    expect(lost).toEqual([]);
  });

  it.each(cases)("%s (%s), kept with a renamed link: a visit to it takes no link of another theme and no order away", async (_id, lang, kept) => {
    const lost: string[] = [];
    for (const t of all) {
      if (skip(kept, t, lang)) continue;
      await start(kept, lang);
      await change((c) => { const l = c.nav.links.at(-1); if (l) l.en = l.ar = "Write to us"; else c.nav.links.push({ key: "own1", en: "Write to us", ar: "Write to us", to: "footer" }); });
      await go(t, lang);
      await change((c) => void c.nav.links.unshift({ key: "own2", en: "Sale", ar: "تخفيضات", to: "products" }));
      const was = menu();
      await go(kept, lang);
      await go(t, lang);
      if (JSON.stringify(menu()) !== JSON.stringify(was)) lost.push(`${t.id}: ${was.join(", ")} | ${menu().join(", ")}`);
    }
    expect(lost).toEqual([]);
  });

  const title = (c: Config) => (c.sections.find((s) => "title" in s.settings)!.settings as { title: { en: string } }).title.en;
  const write = (en: string) => change((c) => void Object.assign(c.sections.find((s) => "title" in s.settings)!.settings, { title: bi(en, en) }));

  /* on main "Use" on a theme always put the original on, beside a copy the merchant had */
  it.each(["mada", "atelier", "lamma", "riwaq"])("%s: with an older copy too, the design in use last is the one that comes back", async (id) => {
    const t = get(id);
    for (const changed of [true, false]) {
      await start(t, "en");
      await write("SUMMER");
      const old = { id: "mine-1", name: `${t.name.en} (my copy)`, at: 1, from: id, look: lookOf(loadConfig()) };
      await start(t, "en");
      await store.set("seen-themes", JSON.stringify({ owned: owned(), custom: [old], active: id }));
      if (changed) await write("WINTER");
      const was = title(loadConfig());
      await go(get("wahj"), "en");
      await go(t, "en");
      expect(title(loadConfig()), id).toBe(was);
      /* the older one is still there, as a copy of its own */
      expect(custom().find((c) => c.id === "mine-1")).toMatchObject({ copyOf: t.name.en });
      expect(JSON.stringify(custom().find((c) => c.id === "mine-1")!.look)).toContain("SUMMER");
      expect(new Set(custom().map((c) => c.name)).size).toBe(custom().length);
    }
  });

  it("two copies of one theme each keep their own words in the theme's links", async () => {
    await start(get("riwaq"), "en");
    expect(await customizeTheme(get("riwaq"), "en")).toBe("ok");
    const rename = (w: string) => change((c) => { c.nav.links[0] = { ...c.nav.links[0], en: w, ar: w }; });
    await rename("One");
    const first = savedThemeInfo(custom()[0]);
    expect(await copyTheme(first, "Second", "Riwaq", "en")).toBe("ok");
    const second = savedThemeInfo(custom().find((c) => c.name === "Second")!);
    await go(second, "en");
    await rename("Two");
    await go(first, "en");
    expect(loadConfig().nav.links[0].en).toBe("One");
    expect(JSON.stringify(menu())).not.toContain("Two");
    await go(second, "en");
    expect(loadConfig().nav.links[0].en).toBe("Two");
  });

  it("a link written in the designer and kept only with a saved design comes with that design", async () => {
    await start(get("riwaq"), "en");
    const c = loadConfig();
    c.nav.links.push(...clone(OWN));
    c.footer.columns!.push({ id: "col-own", kind: "custom", visible: true, title: bi("Mine", "لي"), links: [{ id: "h1", label: bi("One", "واحد"), link: "page:77", visible: true }] });
    expect(await saveDesignAsTheme("Kept", c)).toBe("ok");
    await go(get("souq"), "en");
    expect(JSON.stringify(menu())).not.toContain("Home");
    await go(savedThemeInfo(custom().find((x) => x.name === "Kept")!), "en");
    expect(menuWords().slice(-4)).toEqual(OWN.map(words));
    expect(footer().at(-1)).toMatchObject({ id: "col-own", links: ["One / واحد > page:77"] });
    /* from then on they are links like the others */
    await go(get("souq"), "en");
    await change((d) => { d.nav.links = d.nav.links.filter((l) => l.key !== "own4"); });
    await go(savedThemeInfo(custom().find((x) => x.name === "Kept")!), "en");
    expect(menuWords()).not.toContain(words(OWN[3]));
  });

  /* what /design?theme=<id> opens is what its Save puts on the store */
  it.each(cases)("%s (%s) tried in the designer and saved: the merchant's version, as “Use this theme” puts on", async (_id, lang, t) => {
    const from = other(t);
    await start(from, lang);
    await change((c) => void c.nav.links.push(...clone(OWN)));
    const tried = tryOn(loadConfig(), t, lang);
    expect(tried.sections.flatMap((s) => (s.type === "reviews" ? s.settings.items : []))).toEqual([]);
    expect(JSON.stringify(tried).match(/page:9[1-6]\d\d/g)).toBeNull();
    expect(tried.nav.links.filter((l) => l.key?.startsWith("own"))).toHaveLength(OWN.length);
    expect(await saveTried(t, lang, clone(tried))).toBe(true);
    const saved = lookOf(loadConfig()), copies = custom().length;
    /* left as it came: no copy of it */
    await go(from, lang);
    expect(custom()).toHaveLength(copies);
    /* the same design as from My themes */
    await go(t, lang);
    expect(clone(lookOf(loadConfig()).sections.map(({ id, type }) => [id, type]))).toEqual(saved.sections.map(({ id, type }) => [id, type]));
    expect(loadConfig().nav.links.map(words)).toEqual(tried.nav.links.map(words));
  });

  it("the designer's Save of a tried theme keeps the design that was in use", async () => {
    await start(get("riwaq"), "en");
    await write("My riwaq");
    const tried = lookOf(get("wahj").build("en", { samples: false }));
    expect(await saveTried(get("wahj"), "en", { ...loadConfig(), ...tried } as Config)).toBe(true);
    expect(custom()).toHaveLength(1);
    await go(get("riwaq"), "en");
    expect(title(loadConfig())).toBe("My riwaq");
  });
});

describe("Bastah's starter template", () => {
  it("made from a theme: its links are the starter design's, not the merchant's", async () => {
    await start(get("souq"), "en");
    const c = loadConfig();
    c.nav.links[0] = { ...c.nav.links[0], en: "Starter", ar: "بداية" };
    await store.clear({ "seen-setup": { name: "Zaytouna Test", slug: "zaytouna-test", done: [true, true, true, true, true, true] } });
    saveTemplate(c);
    /* a new store opens on it, and its first Save puts it on the store */
    expect(menuWords()[0]).toBe("Starter / بداية");
    await saveConfig(loadConfig());
    await go(get("riwaq"), "en");
    expect(menuWords()).toEqual(get("riwaq").build("en", { samples: false }).nav.links.map(words));
  });
});
