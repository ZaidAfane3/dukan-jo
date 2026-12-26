/* When a merchant puts any of Bastah's themes on his store, everything that is his arrives: his logo, tab icon, name, contact
   details, accounts, announcement bar, menu, footer, pages, language and cart choices; his sections show his products; and
   nothing of the theme's sample store comes along. Every theme of the code is checked, so a new one is too. */
import { beforeEach, describe, expect, it } from "vitest";

const { applyTheme, customizeTheme, resetCopy, loadConfig, store } = await import("./themeFixture");

const { cartAfterOf, defaultConfig, footerColumns, pageIdOf } = await import("./storefront/config");
const { adoptTheme, baseTheme, composeDesign, defaultTheme, loadThemeState, lookOf, themes } = await import("./themes");
const { sanitizeDesign } = await import("./safeDesign");
const { cleanProduct } = await import("./records");
const { resolveLogo } = await import("./storefront/parts");
type Config = typeof defaultConfig;
type Theme = (typeof themes)[number];

const all: Theme[] = [defaultTheme, ...themes];
const langs = ["ar", "en"] as const;
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const PIC = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const bi = (en: string, ar: string) => ({ en, ar });

/* ---- the merchant ---- */
const page = (id: number, en: string, ar: string, type: 0 | 1 | 2 = 0) => ({ id, type, published: true, footer: true, title: { en, ar }, content: { en: `${en} text`, ar: `نص ${ar}` }, created: 1 });
const pages = [page(1, "Return policy", "سياسة الاسترجاع", 1), page(2, "Privacy and terms", "الخصوصية والشروط", 2), page(77, "Wholesale", "بيع الجملة"), page(78, "Contact us", "تواصل معنا"), page(79, "About us", "من نحن"), page(80, "Delivery", "التوصيل")];
const products = [
  { id: 501, name: "Olive soap bar", price: 4.5, sale: 3.25, categories: ["Soap"], quantity: 12, images: [PIC] },
  { id: 502, name: "Wool scarf", price: 18, sale: null, categories: ["Scarves"], kind: "clothing", sizes: [{ name: "S", stock: 3 }, { name: "M", stock: 0 }], quantity: 3, images: [PIC, PIC] },
  { id: 503, name: "Clay cup", price: 6, sale: null, categories: ["Cups"], quantity: 0, images: [PIC] },
];
const setup = { name: "Zaytouna Test", description: "محل تجريبي", descriptionEn: "A test shop", color: "#0a7a55", phone: "790000001", whatsapp: "790000002", slug: "zaytouna-test", done: [true, true, true, true, true, true], pickup: true, logo: PIC, product: null, shipping: null, pays: ["cash"] };
/** A store he set up fully in the designer */
function full(): Config {
  const c = clone(defaultConfig);
  c.identity.logo = { kind: "image", sample: "star", image: PIC } as Config["identity"]["logo"];
  c.identity.favicon = PIC;
  c.identity.showLogo = true;
  Object.assign(c.identity, { tagline: bi("Soap from our village", "صابون من قريتنا"), logoSize: 52, nameSize: 21 });
  c.nav.links = [{ en: "Wholesale", ar: "جملة", to: "page:77" }, { en: "Soap", ar: "صابون", to: "cat:Soap" }];
  c.header.showLanguage = true;
  c.header.storeLanguage = "both";
  c.announcement = { ...c.announcement, show: true, messages: [{ ...clone(c.announcement.messages[0] ?? {}), en: "Closed on Fridays", ar: "مغلق يوم الجمعة" } as Config["announcement"]["messages"][number]] };
  Object.assign(c.footer, { about: bi("We make soap.", "نصنع الصابون."), email: "shop@example.com", address: bi("Test street, Amman", "شارع التجربة، عمّان"), whatsapp: "+962 790000002", telegram: "zaytounatest", social: { instagram: "zaytounatest", facebook: "zaytounatest.fb", x: "zaytounatest.x", youtube: "", snapchat: "", tiktok: "zaytounatest.tt" } });
  c.footer.columns = [...footerColumns(c.footer), { id: "his-col", kind: "custom", visible: true, title: bi("Help", "مساعدة"), links: [{ id: "h1", label: bi("Wholesale orders", "طلبات الجملة"), link: "page:77", visible: true }] }];
  c.footer.certificate = { ...c.footer.certificate, number: "123456" };
  c.cart = { ...(c.cart ?? { style: "side" }), terms: true, termsPage: 2, after: "open" } as Config["cart"];
  c.productPage = { ...(c.productPage ?? { style: "classic" }), buyNow: true, few: 9 } as Config["productPage"];
  return c;
}
/** A store just set up: nothing written in the designer, the logo of the setup */
const fresh = (): Config => clone(defaultConfig);

/** All words in a value */
const words = (v: unknown): string[] => (typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(words) : v && typeof v === "object" ? Object.values(v).flatMap(words) : []);
const links = (v: unknown): string[] => words(v).filter((w) => /^page:\d+$/.test(w));
const base = new Set(words(defaultConfig));
/** A design without the random keys its rows get when it is built, and the marks of a theme's links */
const noKeys = (c: Config) => JSON.parse(JSON.stringify(sanitizeDesign(clone(c)), (k, v) => (k === "key" || k === "by" || k === "made" ? undefined : v)));
/* Known, from before this test: a theme whose neutral words still promise an offer (tell the owner before changing it) */
const KNOWN_OFFERS: Record<string, string[]> = { mada: ["Up to 50% off", "خصم حتى ٥٠٪"] };

/** What only the theme's sample store has: its name and phone, its products, its reviews */
function sampleOf(t: Theme, lang: "ar" | "en"): string[] {
  const c = t.build(lang, { samples: true });
  const out = [t.demo?.phone, t.demo?.about.ar, t.demo?.about.en, ...(t.sampleProducts?.(lang) ?? []).map((p) => p.name)];
  for (const s of c.sections) if (s.type === "reviews") out.push(...words(s.settings.items).filter((w) => w.length > 12));
  return [...new Set(out.filter((w): w is string => !!w && w.trim().length > 3))];
}

/** Everything of his, as a design must still have it */
const his = (c: Config) => ({
  logo: c.identity.logo, favicon: c.identity.favicon, showLogo: c.identity.showLogo, tagline: (c.identity as { tagline?: unknown }).tagline, logoSize: (c.identity as { logoSize?: unknown }).logoSize, nameSize: c.identity.nameSize,
  menu: c.nav.links.map(({ en, ar, to }) => ({ en, ar, to })), language: [c.header.showLanguage, c.header.storeLanguage], announcement: c.announcement,
  about: c.footer.about, email: c.footer.email, address: c.footer.address, whatsapp: c.footer.whatsapp, telegram: c.footer.telegram, social: c.footer.social, certificate: c.footer.certificate,
  column: footerColumns(c.footer).find((x) => x.id === "his-col"), shown: footerColumns(c.footer).filter((x) => ["about", "pages", "contact", "social"].includes(x.kind)).map((x) => [x.kind, x.visible]).sort(),
  cart: [c.cart?.terms, c.cart?.termsPage, c.cart?.after], product: [c.productPage?.buyNow, c.productPage?.few], texts: c.texts, background: c.pageBackground,
});

/** What must not be in his store after a theme is put on */
function leftovers(c: Config, t: Theme, lang: "ar" | "en"): string[] {
  const all = words(c);
  const out: string[] = [];
  for (const w of sampleOf(t, lang)) if (all.some((x) => x === w && !base.has(w))) out.push(`sample words: ${w}`);
  const mine = new Set(pages.map((p) => `page:${p.id}`));
  for (const l of links(c)) if (!mine.has(l)) out.push(`link to no page of his: ${l}`);
  for (const s of c.sections) {
    if ("productIds" in s.settings && (s.settings.productIds as number[] | undefined)?.length) out.push(`${s.id}: sample products picked`);
    if (s.type === "reviews" && s.settings.source !== "ratings" && s.settings.items.length) out.push(`${s.id}: made-up reviews`);
    if (s.type === "faq" && s.settings.items.some((r) => r.a.en || r.a.ar)) out.push(`${s.id}: made-up answers`);
    /* a link inside a block leads to a block that is there, the footer, his page or a category */
    for (const [k, v] of Object.entries(JSON.parse(JSON.stringify(s.settings)) as Record<string, unknown>)) if ((k === "link" || k === "link2") && typeof v === "string" && v && pageIdOf(v) === null && !/^(cat:|https?:|footer$)/.test(v) && !c.sections.some((x) => x.id === v)) out.push(`${s.id}: ${k} leads nowhere (${v})`);
  }
  return out;
}
/** A promise about price or delivery that he did not make */
const offers = (c: Config) => [...new Set(words([c.sections, c.announcement]).filter((w) => !base.has(w) && !w.startsWith("/") && !w.startsWith("data:") && w !== "Closed on Fridays" && (/\d+\s*[%٪]|[%٪]\s*[\d٠-٩]+|[٠-٩]+\s*[%٪]/.test(w) || /\b\d+(\.\d+)?\s*JOD\b|[\d٠-٩]+\s*د\.أ/.test(w) || /free (delivery|shipping)|(توصيل|شحن) مجاني/i.test(w))))];

const cases = all.flatMap((t) => langs.map((lang) => [t.id, lang, t] as const));

beforeEach(async () => {
  await store.clear();
  await store.set("seen-setup", JSON.stringify(setup));
  await store.set("seen-pages", JSON.stringify(pages));
  await store.set("seen-products", JSON.stringify(products));
  /* the paid ones were bought (the purchase itself is the server's: app/api/themes/purchase) */
  await store.set("seen-themes", JSON.stringify({ owned: themes.map((t) => ({ id: t.id, at: 1, paid: 0 })), custom: [], active: "dukkan" }));
});

describe("a merchant puts a theme on his store", () => {
  it.each(themes.map((t) => [t.id, t] as const))("%s: its kind of cart (a page of its own or not) arrives, is saved, and goes with the theme", async (_id, t) => {
    const kind = (c: Config["cart"]) => [c?.style ?? "drawer", !!c?.full, !!c?.page];
    const theirs = t.build("ar", { samples: false, storeName: setup.name });
    await store.set("seen-storefront", JSON.stringify({ ...full(), cart: { style: "luxe", full: true, page: true, after: "stay" } }));
    expect(await applyTheme(t, "ar")).toBe(true);
    const got = loadConfig();
    expect(kind(got.cart)).toEqual(kind(theirs.cart));
    expect(kind(sanitizeDesign(clone(got))?.cart)).toEqual(kind(theirs.cart));
    /* what "Add to cart" does stays his */
    expect(got.cart?.after).toBe("stay");
    /* none chosen: as the theme's own preview does it, where its reference opens the side cart by itself */
    if (theirs.theme.fx?.includes("cartFoot")) expect(cartAfterOf({ ...got, cart: { style: got.cart?.style ?? "drawer" } })).toBe("open");
    if (theirs.cart?.page) expect(theirs.cart).toMatchObject({ style: "luxe", full: true });
  });
  it.each(cases)("%s (%s): all that is his stays, whichever way it is put on", async (_id, lang, t) => {
    const cur = full();
    const built = () => t.build(lang, { samples: false, storeName: setup.name });
    await store.set("seen-storefront", JSON.stringify(cur));
    expect(await applyTheme(t, lang)).toBe(true);
    const applied = loadConfig();
    /* the theme itself, or his copy of it with what he had changed (themes.ts keepWork) */
    expect(baseTheme(loadThemeState().active)).toBe(t.id);
    await store.set("seen-storefront", JSON.stringify(cur));
    expect(await customizeTheme(t, lang)).toBe("ok");
    const ways: [string, Config][] = [["used", applied], ["customized", loadConfig()], ["composed", composeDesign(cur, lookOf(built()), pages)], ["adopted", adoptTheme(cur, built(), pages)]];
    await store.set("seen-storefront", JSON.stringify(cur));
    const before = his(loadConfig());
    expect(before.logo).toMatchObject({ kind: "image", image: PIC });
    for (const [way, out] of ways) {
      expect(his(out), way).toEqual(way === "used" || way === "customized" ? before : his(cur));
      expect(leftovers(out, t, lang), way).toEqual([]);
    }
    /* and it is the theme's look, not his old one */
    expect(applied.sections.map((s) => s.id)).toEqual(built().sections.map((s) => s.id));
    /* his products, categories, prices and stock are not touched */
    expect(JSON.parse(store.get("seen-products") ?? "[]")).toEqual(products);
    expect(products.map((p) => cleanProduct(p)?.name)).toEqual(products.map((p) => p.name));
  });

  it.each(cases)("%s (%s): a store just set up shows its setup logo, and no words or offers it did not write", async (_id, lang, t) => {
    await store.set("seen-storefront", JSON.stringify(fresh()));
    expect(await applyTheme(t, lang)).toBe(true);
    const out = loadConfig();
    expect(out.identity.logo.kind).toBe("auto");
    expect(out.identity.showLogo).toBe(true);
    expect(leftovers(out, t, lang)).toEqual([]);
    expect(offers(out)).toEqual(KNOWN_OFFERS[t.id] ?? []);
    expect([out.footer.email, out.footer.whatsapp, out.footer.telegram, ...Object.values(out.footer.social)].filter(Boolean)).toEqual([]);
  });

  it.each(cases)("%s (%s): a store with one product and no logo shows its name, and nothing it does not have", async (_id, lang, t) => {
    const plain: Record<string, unknown> = { ...setup };
    delete plain.logo;
    await store.set("seen-setup", JSON.stringify(plain));
    await store.set("seen-pages", "[]");
    await store.set("seen-products", JSON.stringify(products.slice(0, 1)));
    await store.set("seen-storefront", JSON.stringify(fresh()));
    expect(await applyTheme(t, lang)).toBe(true);
    const out = loadConfig();
    /* no logo of the theme or of another store in its place: the first letter of his name, or his name alone */
    const logo = resolveLogo(out.identity.logo, "");
    expect(logo.kind).toBe("letter");
    expect(logo.image ?? "").toBe("");
    expect(out.identity.favicon ?? "").toBe("");
    expect(links(out)).toEqual([]);
    expect(leftovers(out, t, lang)).toEqual([]);
    expect(offers(out)).toEqual(KNOWN_OFFERS[t.id] ?? []);
  });

  it.each(cases)("%s (%s): some section shows his products", (_id, lang, t) => {
    const c = t.build(lang, { samples: false });
    const shows = c.sections.filter((s) => s.visible && ["products", "featured", "collection", "discounts"].includes(s.type));
    expect(shows.length).toBeGreaterThan(0);
    /* one of them needs nothing picked, pinned or on sale: it shows all he has */
    expect(shows.some((s) => s.type === "products" && !(s.settings as { productIds?: number[] }).productIds?.length)).toBe(true);
  });

  /* Mada, Dukkan, Lamma and Atelier are from before the row that fills itself; Lamsa's home page has no category row, its menu holds them */
  it.each(cases.filter(([id]) => !["mada", "dukkan", "lamma", "atelier", "lamsa"].includes(id)))("%s (%s): his categories fill a row by themselves", (_id, lang, t) => {
    const rows = t.build(lang, { samples: false }).sections.filter((s) => s.visible && s.type === "tiles" && s.settings.auto);
    expect(rows.length).toBeGreaterThan(0);
  });

  it.each(cases)("%s (%s): the title he writes on a cover is the one that shows", (_id, lang, t) => {
    const covered = t.build(lang, { samples: false }).sections.flatMap((s) => (s.type === "hero" && s.settings.backgrounds?.length === 1 && s.settings.backgrounds[0].title?.[lang]?.trim() ? [s.id] : []));
    expect(covered).toEqual([]);
  });

  it.each(cases)("%s (%s): no two footer columns with the same title", async (_id, lang, t) => {
    await store.set("seen-storefront", JSON.stringify(full()));
    await applyTheme(t, lang);
    const titles = loadConfig().footer.columns!.filter((c) => c.visible !== false && c.id !== "his-col").map((c) => (c.kind === "custom" ? c.title?.[lang] : c.kind === "pages" ? { en: "Important links", ar: "روابط مهمة" }[lang] : c.kind));
    expect(titles.length).toBe(new Set(titles).size);
  });

  it("a link he renamed keeps the theme's dropdown beside it, and is not lost with the block it led to", async () => {
    const get = (id: string) => all.find((x) => x.id === id)!;
    const start = full();
    start.nav.links = [];
    await store.set("seen-storefront", JSON.stringify(start));
    await applyTheme(get("souq"), "en");
    const mine = loadConfig();
    mine.nav.links = mine.nav.links.map((l) => (l.to === "deals" ? { ...l, en: "My offers", ar: "عروضي" } : l));
    await store.set("seen-storefront", JSON.stringify(mine));
    await applyTheme(get("anaqa"), "en");
    const out = loadConfig();
    const kept = out.nav.links.find((l) => l.en === "My offers");
    expect(kept).toBeTruthy();
    expect(kept!.to === "products" || out.sections.some((s) => s.id === kept!.to)).toBe(true);
    await applyTheme(get("nabd"), "en");
    expect(loadConfig().nav.links.some((l) => l.menu)).toBe(true);
  });

  it("a trip through every theme and back leaves nothing behind", async () => {
    const left: string[] = [];
    const themesNow = store.get("seen-themes")!;
    /* a new store each time, with none of the designs kept from the one before */
    const begin = async (c: Config) => (await store.set("seen-storefront", JSON.stringify(c)), await store.set("seen-themes", themesNow));
    for (const start of [full, fresh]) {
      for (const t of all) {
        await begin(await start());
        await applyTheme(t, "ar");
        const once = noKeys(loadConfig()) as Record<string, unknown>;
        for (const other of all) {
          await begin(await start());
          await applyTheme(other, "ar");
          await applyTheme(t, "ar");
          const back = noKeys(loadConfig()) as Record<string, unknown>;
          for (const k of Object.keys(back)) if (JSON.stringify(back[k]) !== JSON.stringify(once[k])) left.push(`${start.name}: ${other.id} left its ${k} in ${t.id}`);
        }
      }
    }
    expect(left).toEqual([]);
  }, 60_000 /* every theme with every other one */);
});

/* What he changed in a theme's own menu and footer goes with him to the next themes and is there, once, when he comes back */
describe("a merchant leaves a theme and comes back to it", () => {
  type Link = Config["nav"]["links"][number];
  const save = (c: Config) => store.set("seen-storefront", JSON.stringify(sanitizeDesign(clone(c))));
  const themesNow = () => JSON.stringify({ owned: themes.map((t) => ({ id: t.id, at: 1, paid: 0 })), custom: [], active: "dukkan" });
  /** The theme on a store whose menu is still the theme's own */
  const start = async (t: Theme, lang: "ar" | "en"): Promise<Config> => {
    await store.set("seen-themes", themesNow());
    const c = full();
    c.nav.links = [];
    await save(c);
    expect(await applyTheme(t, lang)).toBe(true);
    return loadConfig();
  };
  /** The ways out and back: through one theme, through a few (with a change in a block too: `block`), and, for the first link
      or column, through every theme of the code */
  const routes = (t: Theme, first: boolean): [Theme[], boolean][] => {
    const others = all.filter((x) => x.id !== t.id), at = all.indexOf(t);
    const turned = [...others.slice(at), ...others.slice(0, at)];
    return [[[turned[0]], false], [turned.slice(1, 4), true], ...(first ? [[turned, false] as [Theme[], boolean]] : [])];
  };
  const go = async (way: Theme[], lang: "ar" | "en", each?: (on: Theme) => void) => { for (const x of way) { expect(await applyTheme(x, lang)).toBe(true); each?.(x); } };
  const plain = (l: Link) => JSON.stringify([l.en, l.ar, l.to ?? "", l.menu?.kind ?? ""]);
  /** A change in a block too: then the theme is kept as his copy (themes.ts keepWork), the other way back */
  const alsoBlock = (c: Config) => { const s = c.sections.find((x) => "title" in x.settings); if (s) Object.assign(s.settings, { title: bi("My own title", "عنواني أنا") }); };
  /** Doors to all the categories: the dropdown of them, a link to the row that fills itself with them, or one called so */
  const NAMES = /^(categories|shop by category|الأقسام|التصنيفات|تسوّق حسب القسم)$/i;
  const doors = (c: Config) => c.nav.links.filter((l) => l.menu?.kind === "categories" || NAMES.test(l.en.trim()) || NAMES.test(l.ar.trim()) || c.sections.some((s) => s.id === l.to && s.type === "tiles" && s.settings.auto));

  it.each(cases)("%s (%s): a menu link he renamed leads where it did, once, and the theme's own is not back beside it", async (_id, lang, t) => {
    const theirs = (await start(t, lang)).nav.links.length;
    for (let i = 0; i < theirs; i++) {
      for (const [way, block] of routes(t, i === 0)) {
        const c = await start(t, lang);
        c.nav.links[i] = { ...c.nav.links[i], en: "My words", ar: "كلماتي" };
        if (block) alsoBlock(c);
        await save(c);
        const before = loadConfig().nav.links.map(plain).sort();
        await go(way, lang, (on) => {
          const now = loadConfig();
          const mine = now.nav.links.filter((l) => l.en === "My words");
          expect(mine.length, on.id).toBe(1);
          /* it leads to something that is there */
          if (mine[0].to && !["products", "footer"].includes(mine[0].to)) expect(now.sections.map((s) => s.id), on.id).toContain(mine[0].to);
        });
        await go([t], lang);
        expect(loadConfig().nav.links.map(plain).sort(), `${way.map((x) => x.id)} ${block}`).toEqual(before);
      }
    }
  });

  /* Lamsa and the default design have no menu: after them the next theme's links were gone for good */
  it.each(cases)("%s (%s): its menu is whole beside his own links after a theme with no menu, and a link he deleted stays deleted", async (_id, lang, t) => {
    const none = all.filter((x) => x.id !== t.id && !x.build(lang, { samples: false }).nav.links.length);
    expect(none.length).toBeGreaterThan(0);
    const own: Link[] = [{ en: "Wholesale", ar: "جملة", to: "page:77" }, { en: "Soap", ar: "صابون", to: "cat:Soap" }];
    const menu = () => loadConfig().nav.links.map(plain).sort();
    const other = themes.find((x) => x.id === (t.id === "souq" ? "atyab" : "souq"))!;
    for (const empty of none) {
      /* he wrote his links beside another theme's, then: that theme, the one with no menu, this one */
      const begin = async () => { const c = await start(other, lang); c.nav.links.push(...clone(own)); await save(c); };
      await begin();
      await go([t], lang);
      const straight = menu();
      await begin();
      await go([empty], lang);
      expect(menu(), empty.id).toEqual(own.map(plain).sort());
      /* one more of his, written there */
      const c = loadConfig();
      c.nav.links.push({ en: "Third", ar: "ثالث", to: "page:78" });
      await save(c);
      await go([t], lang);
      const third = plain({ en: "Third", ar: "ثالث", to: "page:78" });
      expect(menu().filter((l) => l !== third), empty.id).toEqual(straight);
      await go([empty, t], lang);
      expect(menu().filter((l) => l !== third), `${empty.id} twice`).toEqual(straight);
      /* what he deletes from this theme's menu: one link, then all of the theme's */
      const theirs = t.build(lang, { samples: false }).nav.links;
      for (const gone of [theirs.slice(0, 1), theirs]) {
        const d = await start(t, lang);
        d.nav.links = [...d.nav.links.filter((l) => !gone.some((g) => plain(g) === plain(l))), ...clone(own)];
        await save(d);
        const left = menu();
        await go([empty, t], lang);
        expect(menu(), `${empty.id}: ${gone.length} deleted`).toEqual(left);
        await go([other, empty, t], lang);
        expect(menu(), `${other.id}, ${empty.id}: ${gone.length} deleted`).toEqual(left);
      }
    }
  });

  it.each(cases)("%s (%s): a categories link he renamed never stands beside another theme's own", async (_id, lang, t) => {
    const from = doors(await start(t, lang))[0];
    if (!from) return;
    const twice: string[] = [];
    for (const on of all.filter((x) => x.id !== t.id)) {
      const c = await start(t, lang);
      c.nav.links = c.nav.links.map((l) => (plain(l) === plain(from) ? { ...l, en: "My shelves", ar: "رفوفي" } : l));
      await save(c);
      await go([on], lang);
      const now = loadConfig();
      expect(now.nav.links.filter((l) => l.en === "My shelves").length).toBe(1);
      if (doors(now).filter((l) => l.en !== "My shelves" && (NAMES.test(l.en) || NAMES.test(l.ar))).length) twice.push(on.id);
    }
    expect(twice).toEqual([]);
  });

  it.each(cases)("%s (%s): a footer link he added to the theme's column is there on every theme and when he comes back", async (_id, lang, t) => {
    const own = footerColumns((await start(t, lang)).footer).filter((x) => x.kind === "custom" && x.id !== "his-col").map((x) => x.id);
    for (const id of own) {
      for (const [way, block] of routes(t, id === own[0])) {
        const c = await start(t, lang);
        const col = c.footer.columns!.find((x) => x.id === id)!;
        col.links!.push({ id: "mine-1", label: bi("Big orders", "طلبات كبيرة"), link: "page:77", visible: true });
        if (block) alsoBlock(c);
        await save(c);
        const before = clone(loadConfig().footer.columns);
        const count = (label: string) => footerColumns(loadConfig().footer).flatMap((x) => x.links ?? []).filter((l) => l.label.en === label).length;
        await go(way, lang, (on) => expect(count("Big orders"), on.id).toBe(1));
        /* one more, added while the last theme is on */
        const there = loadConfig();
        there.footer.columns!.find((x) => x.id === id)!.links!.push({ id: "mine-2", label: bi("Gift boxes", "علب هدايا"), link: "page:77", visible: true });
        await save(there);
        await go([t], lang);
        expect([count("Big orders"), count("Gift boxes")], `${way.map((x) => x.id)} ${block}`).toEqual([1, 1]);
        const back = loadConfig().footer.columns!;
        expect(back.map((x) => x.id)).toEqual(before!.map((x) => x.id));
        expect(back.map((x) => ({ ...x, links: x.links?.filter((l) => l.id !== "mine-2") }))).toEqual(before!.map((x) => ({ ...x, links: x.links })));
      }
    }
  });

  it.each(cases)("%s (%s): \"Reset\" on his copy gives the theme's own footer columns back", async (_id, lang, t) => {
    await start(t, lang);
    expect(await customizeTheme(t, lang)).toBe("ok");
    const first = clone(loadConfig().footer.columns);
    const c = loadConfig();
    for (const col of c.footer.columns!) if (col.kind === "custom" && col.id !== "his-col") Object.assign(col, { title: bi("Mine", "لي"), links: [...col.links!, { id: "mine-1", label: bi("Big orders", "طلبات كبيرة"), link: "page:77", visible: true }] });
    await save(c);
    expect(await resetCopy(loadThemeState().active, lang)).toBe("ok");
    expect(loadConfig().footer.columns).toEqual(first);
    expect(adoptTheme(c, t.build(lang, { samples: false, storeName: setup.name }), pages).footer.columns).toEqual(first);
  });
});
