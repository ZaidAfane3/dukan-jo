/* The store's design, its draft, its pages and its themes: every op done, done twice, met by a newer change, refused; on a
   live store and on one not live yet. Each op goes the way of a request: its text, readOp, runOps over the saved texts. */
import { beforeEach, describe, expect, it } from "vitest";
import type { InfoPage } from "../InfoPages";
import { pageChanges } from "../pageChanges";
import { defaultConfig, type StorefrontConfig } from "../storefront/config";
import { designFrom } from "../storefront/designFrom";
import { withSetupFill } from "../designer/setupFill";
import { categoryRenames } from "../storefront/categories";
import { cleanSetup } from "../safeAccount";
import { themes as codeThemes, lookOf, type CustomTheme, type ThemeLook } from "../themes";
import {
  designHolders, designMine, designOps, designRule, draftOps, draftRule, holdsBrowserFile, pageDiff, pagesOps, pagesRule, putBackOp, readDesignOp, themeFiltersRule, themesOps, themesRule,
  type DesignFacts, type DesignOp, type DesignValues, type DraftBody, type Identity, type SetupPart, type ThemesValue,
} from "./design";
import { KINDS, readKind, type OneKind, type Row } from "./kinds";
import { holdOver, OPS, readOp, runOps } from "./ops";

/* in the tables as their step puts them there; the setup with its other fields, which no op here may touch */
const setupRule = { key: "seen-setup", fields: [], write: JSON.stringify, read: (v: unknown) => cleanSetup(v ?? {}) };
Object.assign(KINDS, { design: designRule, draft: draftRule, pages: pagesRule, themes: themesRule, setup: setupRule });
Object.assign(OPS, { design: designOps, draft: draftOps, pages: pagesOps, themes: themesOps });
const NAMES = ["design", "draft", "pages", "themes", "setup", "pause"] as const;
const keyOf = (k: string) => (KINDS as unknown as Record<string, { key: string }>)[k].key;

const NOW = 1_800_000_000_000;
let saved: Record<string, string>;
let facts: DesignFacts;
const known = (id: string) => ["dukkan", "mada", "atelier", "lamma"].includes(id);
const value = <K extends keyof DesignValues>(k: K) => readKind(k as OneKind, saved[keyOf(k)] ?? null) as unknown as DesignValues[K];
const all = () => Object.fromEntries(NAMES.map((k) => [k, value(k)])) as DesignValues;
const v = (k: "design" | "draft" | "themes") => saved[keyOf(k)] ?? "";
const there = <T,>(x: T | null | undefined): T => {
  if (!x) throw new Error("not there");
  return x;
};
const published = () => there(value("design").config);
const kept = () => there(value("draft").kept);
const unsaved = () => there(value("draft").work);
/** the version of what a theme goes on */
const on = () => (value("design").config ? v("design") : v("draft"));
const put = <K extends keyof DesignValues>(k: K, x: DesignValues[K]) => (saved[keyOf(k)] = (KINDS as unknown as Record<string, { write: (v: unknown) => string }>)[k].write(x));

async function ask(asked: object, now = NOW) {
  const op = readOp(JSON.parse(JSON.stringify(asked)));
  if (!op) return "not an op";
  const held = holdOver(async (key) => saved[key] ?? null, now);
  const r = await runOps(held, [op], { now, facts: { design: facts } as object });
  if ("no" in r) return r;
  const out = await held.written();
  for (const w of out) saved[w.key] = w.text;
  return { ...r, wrote: NAMES.filter((k) => out.some((w) => w.key === keyOf(k))) };
}
/** Done, once: sent again it changes nothing. The page's own view of it is what is saved. */
async function did(op: DesignOp, wrote?: string[]) {
  const had = all();
  const r = await ask(op);
  if (typeof r === "string" || "no" in r) throw new Error(JSON.stringify(r));
  if (wrote) expect(r.wrote).toEqual(wrote);
  const mine = designMine(JSON.parse(JSON.stringify(op)) as DesignOp)(had, { now: NOW, data: r.data ?? {} });
  /* the pause is the server's to say: that one is read again */
  const told = r.wrote.filter((k) => k !== "pause");
  expect(Object.keys(mine).sort()).toEqual(told.sort());
  const after = all();
  for (const k of told) expect(readAgain(k, mine[k]), k).toEqual(after[k]);
  expect(await ask(op, NOW + 5), "sent again").toEqual({ wrote: [] });
  return r;
}
const readAgain = (k: string, x: unknown) => readKind(k as OneKind, (KINDS as unknown as Record<string, { write: (v: unknown) => string }>)[k].write(x));
/** Refused: nothing is written */
async function refused(op: object, no: string, more?: object) {
  const before = { ...saved };
  const r = await ask(op);
  expect(r).toMatchObject({ no, ...(more ? { more } : {}) });
  expect(saved).toEqual(before);
}

const design = (name: string, o: { wa?: string; lang?: "ar" | "en" | "both"; section?: object } = {}): StorefrontConfig =>
  designFrom({
    ...defaultConfig,
    header: { ...defaultConfig.header, ...(o.lang ? { storeLanguage: o.lang, showLanguage: o.lang === "both" } : {}) },
    footer: { ...defaultConfig.footer, whatsapp: o.wa ?? "" },
    sections: [{ id: "faq-1", type: "faq", visible: true, settings: { title: { en: name, ar: name }, items: [] } }, ...(o.section ? [o.section] : [])],
  });
const nameOf = (c: { sections: unknown[] } | null | undefined) => c && (c.sections[0] as { settings: { title: { en: string } } }).settings.title.en;
const paidBlock = { id: "bn-1", type: "banners", visible: true, settings: { items: [{ variant: "card", image: "", title: { en: "a", ar: "a" }, text: { en: "", ar: "" }, button: { en: "", ar: "" }, link: "" }] } };
const variantOf = (c: { sections: unknown[] }) => (c.sections[1] as { settings: { items: { variant?: string }[] } }).settings.items[0].variant;
const [LIVE, DRAFT, NEXT, WORK] = [design("live"), design("draft"), design("next"), design("work")];
const page = (id: number, name: string, more: Partial<InfoPage> = {}): InfoPage => ({ id, type: 0, published: true, footer: false, title: { en: name, ar: name }, content: { en: `${name} text`, ar: `${name} text` }, created: 5, ...more });
const SETUP = { name: "Olive", description: "", color: "#112233", phone: "+962791234567", whatsapp: "", slug: "olive", done: [true, true, true, true, true, false], pickup: true, logo: undefined, product: null, shipping: null } as SetupPart;
const shown: Identity = { name: "Olive", description: "", descriptionEn: "", color: "#112233", phone: "791234567" };
const mine = (id: string, name: string, from?: string, copyOf?: string): CustomTheme => ({ id, name, at: 1, look: lookOf(design(name)), ...(from ? { from } : {}), ...(copyOf ? { copyOf } : {}) });
const themesNow = (o: Partial<ThemesValue> = {}): ThemesValue => ({ owned: [], custom: [], active: "", names: {}, ...o });
const publish = (o: Partial<Extract<DesignOp, { op: "publish" }>> = {}): DesignOp => ({ op: "publish", kind: "design", id: "main", v: on(), config: NEXT, ...o });
const live = () => put("design", { config: LIVE });
const draft = (kept: DraftBody | null, work: DraftBody | null = null) => put("draft", { kept, work, language: null });
const NEW = "mine-abcdef12";

beforeEach(() => {
  saved = {};
  facts = { known, owns: (id) => id !== "lamma" && id !== "atelier" };
  put("setup", SETUP);
});

describe("how each is saved", () => {
  it("read twice it is the same, and written and read back too", () => {
    live();
    draft({ config: DRAFT, identity: { ...shown, base: shown }, theme: "mada", pages: pageChanges([page(9, "b")], []), setupWhatsapp: "" }, { config: WORK });
    put("pages", { list: [page(1, "a", { address: "about" })], saved: true });
    put("themes", themesNow({ owned: [{ id: "lamma", at: 1, paid: 5 }], custom: [mine(NEW, "One", "lamma")], active: NEW, names: { mada: "My mada" } }));
    for (const [k, rule] of Object.entries({ design: designRule, draft: draftRule, pages: pagesRule, themes: themesRule, themeFilters: themeFiltersRule } as Record<string, { key: string; read: (v: unknown) => unknown; write: (v: never) => string }>)) {
      const once = rule.read(JSON.parse(saved[rule.key] ?? "1"));
      expect(rule.read(once), k).toEqual(once);
      expect(rule.read(JSON.parse(rule.write(once as never))), k).toEqual(once);
      expect(rule.read(rule.read(null)), k).toEqual(rule.read(null));
    }
    expect(value("draft").kept).toMatchObject({ theme: "mada", identity: { base: shown }, pages: { put: [{ id: 9 }] } });
  });

  it("nothing saved: no design, an empty draft, no pages of his own; a draft of the old shape is his design and his unsaved work", () => {
    expect(designRule.read(null)).toEqual({ config: null });
    expect(designRule.read([])).toEqual({ config: null });
    /* as the page kept it before 24 Dec 2026: the pages under another name, an identity with no English description */
    const { descriptionEn: _, ...oldShown } = shown;
    const pages = pageChanges([page(9, "b")], []);
    const old = draftRule.read({ config: DRAFT, theme: "mada", identity: { ...oldShown, base: oldShown }, pageChanges: pages });
    expect(old.kept).toEqual({ config: draftRule.read({ kept: { config: DRAFT }, work: null }).kept?.config, theme: "mada", identity: { ...shown, base: shown }, pages });
    expect(old).toEqual({ kept: old.kept, work: old.kept, language: null });
    expect(draftRule.read(JSON.parse(draftRule.write(old)))).toEqual(old);
    expect(pagesRule.read(null)).toEqual({ list: [], saved: false });
    expect(pagesRule.read([])).toEqual({ list: [], saved: true });
    expect(themesRule.read("x")).toEqual(themesNow());
    expect([themeFiltersRule.read(null), themeFiltersRule.read(1), themeFiltersRule.read(0)]).toEqual([{ hidden: false }, { hidden: true }, { hidden: false }]);
  });

  it("the pages a ready theme brought are not his", () => {
    expect(pagesRule.read([page(9101, "sample"), page(4, "his")]).list.map((p) => p.id)).toEqual([4]);
  });
});

describe("publish", () => {
  it("his first one: the design, the setup with its last step, and the store closed until he opens it, in one", async () => {
    draft({ config: DRAFT }, { config: WORK });
    const op = publish({ config: design("next", { wa: "+962 78 123 4567" }), identity: { was: { name: "Olive" }, set: { name: "Olive & Co" } }, theme: "mada" });
    await did(op, ["design", "draft", "themes", "setup", "pause"]);
    expect(nameOf(value("design").config)).toBe("next");
    expect(value("draft")).toEqual({ kept: null, work: null, language: null });
    expect(value("setup")).toMatchObject({ name: "Olive & Co", whatsapp: "+962781234567", done: [true, true, true, true, true, true], slug: "olive", pickup: true, phone: SETUP.phone });
    expect(value("pause")).toEqual({ on: true, ready: true });
    expect(value("themes").active).toBe("mada");
  });

  it("the store stays open when Diwan opens it by itself, and a later Save never closes it", async () => {
    facts.opens = true;
    await did(publish(), ["design", "setup"]);
    facts.opens = false;
    await did(publish({ config: LIVE }), ["design"]);
    expect(value("pause").on).toBe(false);
  });

  it("the first one with a step missing ticks only its own", async () => {
    put("setup", { ...SETUP, done: [true, false, true, true, true, false] });
    await did(publish());
    expect(value("setup").done).toEqual([true, false, true, true, true, true]);
  });

  it("over a newer design: refused whole, and nothing of it is kept", async () => {
    live();
    put("pages", { list: [page(1, "a")], saved: true });
    await refused(publish({ v: "older", theme: "mada", identity: { was: { name: "Olive" }, set: { name: "New" } }, pages: pageChanges([page(1, "b")], [page(1, "a")]) }), "changed", { kinds: ["design"] });
    /* the same design with something else in it is no difference */
    expect(await ask(publish({ v: "older", config: LIVE, theme: "mada" }))).toEqual({ wrote: ["themes", "setup"] });
  });

  it("a name changed elsewhere refuses it, another field does not", async () => {
    live();
    put("setup", { ...SETUP, name: "Other", description: "new words" });
    await refused(publish({ identity: { was: { name: "Olive" }, set: { name: "Mine" } } }), "changed", { kinds: ["setup"] });
    await did(publish({ identity: { was: { color: "#112233" }, set: { color: "#445566" } } }));
    expect(value("setup")).toMatchObject({ name: "Other", description: "new words", color: "#445566" });
  });

  it("a WhatsApp changed in the setup since the footer was filled is never put back without a word", async () => {
    put("setup", { ...SETUP, whatsapp: "+962792222222" });
    const op = (o: object) => publish({ config: design("next", { wa: "+962 791111111" }), ...o });
    await refused(op({ setupWhatsapp: "+962791111111" }), "changed", { kinds: ["setup"] });
    /* his own choice over the one he saw, and one he has in the footer too */
    await did(op({ setupWhatsapp: "+962792222222" }));
    expect(value("setup").whatsapp).toBe("+962791111111");
    await did(publish({ config: design("again", { wa: "0791111111" }), setupWhatsapp: "+962790000000" }));
  });

  it("a name too short, a colour or a number that is none, no way to reach the store: not kept", async () => {
    for (const set of [{ name: "a" }, { color: "red" }, { phone: "123" }, { phone: "" }]) {
      const was = Object.fromEntries(Object.keys(set).map((f) => [f, SETUP[f as "name"]]));
      await refused(publish({ identity: { was, set } }), "invalid");
    }
    await did(publish({ config: design("next", { wa: "0781234567" }), identity: { was: { phone: SETUP.phone }, set: { phone: "" } } }));
    await did(publish({ identity: { was: { descriptionEn: null as never }, set: { descriptionEn: "Hi" } } }));
    await did(publish({ identity: { was: { descriptionEn: "Hi" }, set: { descriptionEn: "" } } }));
    expect(value("setup").descriptionEn).toBeUndefined();
  });

  it("a paid theme he did not buy, in use or put on with it, refuses the whole of it", async () => {
    live();
    await refused(publish({ theme: "lamma" }), "theme-not-bought", { theme: "lamma" });
    put("themes", themesNow({ custom: [mine(NEW, "Copy", "atelier")], active: NEW }));
    await refused(publish(), "theme-not-bought", { theme: "atelier" });
    facts.owns = () => true;
    await did(publish({ theme: "lamma" }));
    expect(value("themes").active).toBe("lamma");
  });

  it("a theme of his own in use keeps what he saved; one he has no more changes nothing, its look neither", async () => {
    live();
    put("themes", themesNow({ custom: [mine(NEW, "Copy", "mada"), mine("mine-other123", "Other")], active: NEW }));
    await did(publish({ theme: "mine-gone1234" }), ["design", "setup"]);
    expect([value("themes").active, nameOf(value("themes").custom[0].look)]).toEqual([NEW, "Copy"]);
    await did(publish({ config: LIVE, theme: NEW }), ["design", "themes"]);
    await did(publish(), ["design", "themes"]);
    const t = value("themes");
    expect([t.active, nameOf(t.custom[0].look), nameOf(t.custom[1].look)]).toEqual([NEW, "next", "Other"]);
  });

  it("what the server puts right is said, only those parts, and sent again it is no change", async () => {
    live();
    /* a plan without a background video */
    facts.right = (c) => ({ ...c, pageBackground: { ...c.pageBackground, kind: "none" } });
    const sent = { ...design("next", { section: paidBlock }), pageBackground: { ...NEXT.pageBackground, kind: "video" } } as StorefrontConfig;
    const r = await did(publish({ config: sent }));
    expect(Object.keys(r.data?.fixed as Row).sort()).toEqual(["pageBackground", "sections"]);
    expect(variantOf(published())).toBe("photo");
    expect(published().pageBackground.kind).toBe("none");
    /* sent as it is kept, nothing is put right */
    expect((await did(publish({ config: { ...NEXT, sections: [...NEXT.sections].reverse() } }))).data).toBeUndefined();
  });

  it("too much put right to be said: the page reads it again", async () => {
    live();
    const many = Array.from({ length: 20 }, (_, i) => ({ id: `t-${i}`, type: "faq", visible: true, settings: { title: { en: "x".repeat(60), ar: "" }, items: Array.from({ length: 12 }, (_x, n) => ({ id: `q${n}`, q: { en: "q".repeat(100), ar: "" }, a: { en: "a".repeat(200), ar: "" } })) } }));
    const big = designFrom({ ...design("big", { section: paidBlock }), sections: [...design("big", { section: paidBlock }).sections, ...many] });
    const op = publish({ config: big });
    const had = all();
    const r = (await ask(op)) as { data: Row };
    expect(r.data).toEqual({ fixed: null });
    expect(designMine(op)(had, { now: NOW, data: r.data })).toEqual({});
  });
});

describe("publish with his page changes", () => {
  const [A, B] = [page(1, "a"), page(2, "b")];
  beforeEach(() => {
    live();
    put("pages", { list: [A, B], saved: true });
  });

  it("a new one first with the server's time, a changed one, a deleted one", async () => {
    const his = [page(50, "new", { created: 1, was: ["old-one"] }), { ...A, title: { en: "a2", ar: "a" } }];
    await did(publish({ pages: pageChanges(his, [A, B]) }), ["design", "pages", "setup"]);
    const { list } = value("pages");
    expect(list.map((p) => [p.id, p.title.en, p.created])).toEqual([[50, "new", NOW], [1, "a2", 5]]);
    expect(list[0].was).toBeUndefined();
  });

  it("another part changed elsewhere stays, the same part refuses it", async () => {
    const pages = pageChanges([{ ...A, title: { en: "his", ar: "a" } }, B], [A, B]);
    put("pages", { list: [{ ...A, title: { en: "a", ar: "elsewhere" }, published: false }, B], saved: true });
    await did(publish({ pages }));
    expect(value("pages").list[0]).toMatchObject({ title: { en: "his", ar: "elsewhere" }, published: false });
    put("pages", { list: [{ ...A, title: { en: "elsewhere", ar: "a" } }, B], saved: true });
    await refused(publish({ config: LIVE, pages }), "changed", { kinds: ["pages"] });
  });

  it("one deleted elsewhere: said when he changed it, nothing to say when he left it or deleted it too", async () => {
    put("pages", { list: [B], saved: true });
    await refused(publish({ pages: pageChanges([{ ...A, title: { en: "his", ar: "a" } }, B], [A, B]) }), "changed", { kinds: ["pages"] });
    await did(publish({ pages: pageChanges([B], [A, B]) }), ["design", "setup"]);
    expect(value("pages").list.map((p) => p.id)).toEqual([2]);
  });

  it("an address another page took is said", async () => {
    put("pages", { list: [{ ...B, address: "about" }], saved: true });
    const r = await ask(publish({ config: LIVE, pages: pageChanges([page(50, "new", { address: "about" })], []) }));
    expect(r).toEqual({ no: "address", id: "50" });
  });

  it("no list saved yet: it goes on the pages a store starts with", async () => {
    delete saved["seen-pages"];
    facts.starting = [A];
    const op = publish({ pages: pageChanges([page(50, "new"), A], [A]) });
    expect(await ask(op)).toMatchObject({ wrote: ["design", "pages", "setup"] });
    expect(value("pages")).toMatchObject({ saved: true, list: [{ id: 50 }, { id: 1 }] });
  });
});

describe("the store's language", () => {
  const language = (was: string, set: string) => ({ op: "language", kind: "design", id: "main", was, set }) as DesignOp;
  it("live: the design and his unsaved work", async () => {
    put("design", { config: design("live", { lang: "ar" }) });
    draft(null, { config: WORK });
    await did(language("ar", "both"), ["design", "draft"]);
    expect(published().header).toMatchObject({ storeLanguage: "both", showLanguage: true });
    expect(unsaved().config.header.storeLanguage).toBe("both");
    await refused(language("ar", "en"), "changed", { kinds: ["design"] });
  });
  it("not live: the kept draft, or alone until there is one, and the first theme put on takes it", async () => {
    await did(language("ar", "en"), ["draft"]);
    expect(value("draft")).toEqual({ kept: null, work: null, language: "en" });
    await did({ op: "use", kind: "themes", id: "mada", v: on(), config: NEXT }, ["draft", "themes"]);
    expect(value("draft")).toMatchObject({ kept: { config: { header: { storeLanguage: "en" } } }, language: null });
    await did(language("en", "ar"), ["draft"]);
    expect(kept().config.header.storeLanguage).toBe("ar");
  });
});

it("the setup's WhatsApp goes in a live store's footer, and nowhere else", async () => {
  const op: DesignOp = { op: "whatsapp", kind: "design", id: "main" };
  draft({ config: DRAFT }, { config: WORK });
  put("setup", { ...SETUP, whatsapp: "+962781234567" });
  expect(await ask(op), "not live").toEqual({ wrote: [] });
  live();
  const had = all();
  expect(await ask(op)).toEqual({ wrote: ["design"] });
  expect(published().footer.whatsapp).toBe("+962 781234567");
  expect(await ask(op), "sent again").toEqual({ wrote: [] });
  /* the same number written another way is no difference */
  put("design", { config: design("live", { wa: "0781234567" }) });
  expect(await ask(op)).toEqual({ wrote: [] });
  put("setup", { ...SETUP, whatsapp: "" });
  expect(await ask(op)).toEqual({ wrote: ["design"] });
  expect(published().footer.whatsapp).toBe("");
  /* the page reads the design again: its setup may be from before */
  expect(designMine(op)(had, { now: NOW, data: {} })).toEqual({});
});

describe("the draft", () => {
  const keep = (o: object = {}, body: object = {}) => ({ op: "keep", kind: "draft", id: "kept", v: v("draft"), body: { config: DRAFT, ...body }, ...o }) as DesignOp;
  const work = (body: object = {}, seen = v("draft"), made = v("design")) => ({ op: "work", kind: "draft", id: "work", v: seen, on: made, body: { config: WORK, ...body } }) as DesignOp;
  /* what he changed in the store's identity, from the setup as he saw it */
  const his = (set: Partial<Identity>, saw = value("setup")) => ({ was: Object.fromEntries(Object.keys(set).map((x) => [x, saw[x as "name"] ?? null])), set });

  it("a WhatsApp changed in the setup since: a kept draft is refused, and unsaved work says which one it was made on", async () => {
    put("setup", { ...SETUP, whatsapp: "+962792222222" });
    const body = { config: design("draft", { wa: "+962 791111111" }), setupWhatsapp: "+962791111111" };
    await refused(keep({}, body), "changed", { kinds: ["setup"] });
    await did(work(body), ["draft"]);
    /* so the designer opens on the setup's (setupFill.ts) */
    expect(withSetupFill(unsaved().config, value("setup"), unsaved().setupWhatsapp).footer.whatsapp).toBe("+962 792222222");
  });

  it("kept: his work goes, and the setup takes what passes; the rest waits in the draft", async () => {
    put("draft", { kept: null, work: { config: WORK }, language: "en" });
    await did(keep({}, { identity: his({ name: "a", color: "#445566", phone: "078 123 4567" }) }), ["draft", "setup"]);
    expect(value("setup")).toMatchObject({ name: "Olive", color: "#445566", phone: "+962781234567", done: SETUP.done, slug: "olive" });
    expect(value("draft")).toMatchObject({ work: null, language: null, kept: { identity: { name: "a", base: { name: "Olive", color: "#445566", phone: "781234567" } }, setupWhatsapp: "" } });
    expect(nameOf(kept().config)).toBe("draft");
  });

  it("kept or left unsaved: what the setup got elsewhere since stays, and what he did not change is never his", async () => {
    const saw = value("setup");
    put("setup", { ...saw, name: "New name", phone: "+962788888888", description: "since" });
    const now = value("setup");
    await did(keep({}, { identity: his({ color: "#445566" }, saw) }), ["draft", "setup"]);
    expect(value("setup")).toEqual({ ...now, color: "#445566" });
    expect(kept().identity).toBeUndefined();
    await refused(keep({}, { identity: his({ name: "Mine" }, saw) }), "changed", { kinds: ["setup"] });
    await refused(keep({}, { identity: his({ name: "a" }, saw) }), "changed", { kinds: ["setup"] });
    await did(work({ identity: his({ name: "Mine", descriptionEn: "Hi" }, saw) }), ["draft"]);
    expect(unsaved().identity).toMatchObject({ name: "New name", description: "since", descriptionEn: "Hi", phone: "788888888", base: { name: "New name", descriptionEn: "" } });
  });

  it("kept elsewhere since: his first publish is refused, and nothing of either is lost", async () => {
    draft({ config: DRAFT });
    const older = publish();
    await did(keep({}, { config: design("newer") }), ["draft"]);
    await refused(older, "changed", { kinds: ["draft"] });
    expect(nameOf(kept().config)).toBe("newer");
    /* "Save mine over it" */
    await did(publish(), ["design", "draft", "setup", "pause"]);
  });

  it("unsaved work on a design that was changed since is not kept", async () => {
    live();
    const older = work();
    await did(publish());
    await refused(older, "changed", { kinds: ["design"] });
    const first = work();
    await did(first, ["draft"]);
    /* another theme put on after it: the work stays, and sent again it is no change */
    put("design", { config: LIVE });
    expect(await ask(first)).toEqual({ wrote: [] });
    expect(nameOf(unsaved().config)).toBe("work");
    /* and one made while there was no design, once there is one */
    saved = { "seen-setup": saved["seen-setup"] };
    const before = work();
    live();
    await refused(before, "changed", { kinds: ["design"] });
  });

  it("a design that can't be read is a live store's all the same: a Save puts it right and never closes the store", async () => {
    for (const broken of ["{broken", "null", "[]", '"x"']) {
      saved = { "seen-setup": saved["seen-setup"], "seen-storefront": broken };
      await refused(keep(), "live");
      expect(await ask(publish({ v: broken }))).toMatchObject({ wrote: expect.arrayContaining(["design"]) });
      expect([nameOf(published()), value("pause").on]).toEqual(["next", false]);
    }
  });

  it("kept on a live store: refused", async () => {
    live();
    await refused(keep(), "live");
  });

  it("Save as draft: his pages for real and the theme he tried in use; leaving keeps them in the draft", async () => {
    const pages = pageChanges([page(50, "new")], []);
    await did(keep({ trying: true }, { pages, theme: "mada" }), ["draft"]);
    expect(value("draft").kept).toMatchObject({ theme: "mada", pages: { put: [{ id: 50 }] } });
    await did(keep({ pages, theme: "mada" }), ["draft", "pages", "themes"]);
    expect(kept().pages).toBeUndefined();
    expect([value("pages").list[0].id, value("themes").active]).toEqual([50, "mada"]);
    await refused(keep({ theme: "lamma" }), "theme-not-bought", { theme: "lamma" });
  });

  it("a theme of his own in use takes the look, not while he only tries another", async () => {
    put("themes", themesNow({ custom: [mine(NEW, "Copy")], active: NEW }));
    await did(keep({ trying: true }), ["draft"]);
    expect(nameOf(value("themes").custom[0].look)).toBe("Copy");
    await did(keep({}, { config: NEXT }), ["draft", "themes"]);
    expect(nameOf(value("themes").custom[0].look)).toBe("next");
  });

  it("a paid look he did not buy is not in what he keeps, and stays in his unsaved work", async () => {
    const config = design("draft", { section: paidBlock });
    await did(work({ config }));
    expect(variantOf(unsaved().config)).toBe("card");
    expect((await did(keep({}, { config }))).data).toMatchObject({ fixed: { sections: expect.any(Array) } });
    expect(variantOf(kept().config)).toBe("photo");
  });

  it("his unsaved work writes nothing else, live or not, and goes with drop", async () => {
    draft({ config: DRAFT });
    await did(work({ identity: his({ name: "Unsaved" }), theme: "lamma", pages: pageChanges([page(50, "new")], []) }), ["draft"]);
    expect(value("draft").work).toMatchObject({ theme: "lamma", identity: { name: "Unsaved", base: shown }, setupWhatsapp: "" });
    await refused(work({ config: NEXT }, "older"), "changed", { kinds: ["draft"] });
    await did({ op: "drop", kind: "draft", id: "work" }, ["draft"]);
    expect(value("draft")).toMatchObject({ work: null });
    expect(nameOf(kept().config)).toBe("draft");
    live();
    await did(work(), ["draft"]);
  });
});

describe("themes", () => {
  const use = (id: string, config = NEXT, seen = on()) => ({ op: "use", kind: "themes", id, v: seen, config }) as DesignOp;
  const back = (saw: DesignValues, ...changed: ("design" | "draft" | "themes")[]) => putBackOp(saw, Object.fromEntries(changed.map((k) => [k, v(k)])) as { themes: string });

  it("use on a live store, and its Undo puts the design and the theme back as they were", async () => {
    live();
    put("themes", themesNow({ custom: [mine(NEW, "Copy")], active: NEW }));
    draft(null, { config: WORK });
    const saw = all();
    await did(use("mada"), ["design", "themes"]);
    expect([nameOf(value("design").config), value("themes").active, nameOf(unsaved().config)]).toEqual(["next", "mada", "work"]);
    await did(back(saw, "themes", "design"), ["design", "themes"]);
    expect(all()).toEqual(saw);
  });

  it("use on a store not live: the kept draft, with its name, pages and WhatsApp; his unsaved work stays", async () => {
    draft({ config: DRAFT, identity: { ...shown, name: "x" }, pages: pageChanges([page(50, "new")], []), setupWhatsapp: "", theme: "lamma" }, { config: WORK });
    const saw = all();
    await did(use("mada"), ["draft", "themes"]);
    expect(kept()).toMatchObject({ identity: { name: "x" }, pages: { put: [{ id: 50 }] }, setupWhatsapp: "" });
    expect([nameOf(kept().config), kept().theme, nameOf(unsaved().config), value("design").config]).toEqual(["next", undefined, "work", null]);
    await did(back(saw, "themes", "draft"), ["draft", "themes"]);
    expect(all()).toEqual(saw);
  });

  it("a draft kept before 24 Dec 2026 (no word on whether he saved it) gives way to the theme, whichever way it is put on; his unsaved work does not", async () => {
    const ways: [string, Partial<ThemesValue>, object][] = [
      ["use", {}, { id: "mada", config: NEXT }],
      ["customize", {}, { id: "mada", copy: { id: NEW, name: "Mada (my copy)", look: lookOf(NEXT) }, config: NEXT }],
      ["reset", { custom: [mine(NEW, "Copy", "mada")], active: NEW }, { id: NEW, look: lookOf(NEXT), config: NEXT }],
      ["remove", { custom: [mine(NEW, "Mine")], active: NEW }, { id: NEW, config: NEXT }],
      ["leave", { active: "lamma" }, { id: "lamma", copy: { id: NEW, name: "Lamma (my copy)", look: lookOf(DRAFT) }, config: NEXT }],
    ];
    for (const [op, themes, parts] of ways) {
      const put_ = async () => {
        put("themes", themesNow(themes));
        await did({ op, kind: "themes", v: on(), ...parts } as DesignOp, ["draft", "themes"]);
        return [nameOf(kept().config), value("draft").work && nameOf(unsaved().config)];
      };
      saved["seen-design-draft"] = JSON.stringify({ config: DRAFT });
      expect(await put_(), op).toEqual(["next", null]);
      draft({ config: DRAFT }, { config: WORK });
      expect(await put_(), op).toEqual(["next", "work"]);
    }
  });

  it("an Undo after a newer change is refused, and so is one that brings back a paid theme he did not buy", async () => {
    live();
    put("themes", themesNow({ active: "lamma" }));
    const saw = all();
    await did(use("mada"));
    const undo = back(saw, "themes", "design");
    await refused(undo, "theme-not-bought", { theme: "lamma" });
    facts.owns = () => true;
    put("design", { config: WORK });
    await refused(undo, "changed", { kinds: ["design"] });
  });

  it("an Undo never makes up a purchase, publishes a store or takes one back to no design", async () => {
    draft({ config: DRAFT });
    const to = { themes: themesNow({ owned: [{ id: "lamma", at: 1, paid: 1 }], active: "mada" }) };
    await did({ op: "putBack", kind: "themes", id: "undo", v: { themes: "" }, to });
    expect(value("themes")).toMatchObject({ owned: [], active: "mada" });
    const v2 = { themes: v("themes"), design: v("design") };
    await refused({ op: "putBack", kind: "themes", id: "undo", v: v2, to: { ...to, design: { config: LIVE } } }, "changed", { kinds: ["design"] });
    expect(readDesignOp({ op: "putBack", kind: "themes", id: "undo", v: v2, to: { ...to, design: { config: null } } })).toBeNull();
    live();
    await refused({ op: "putBack", kind: "themes", id: "undo", v: { themes: v("themes"), draft: v("draft") }, to: { ...to, draft: { kept: { config: NEXT }, work: null, language: null } } }, "changed", { kinds: ["design"] });
  });

  it("an Undo goes by what it changes: more than 10 of his own, or a theme Bastah has no more in use, may be so already", async () => {
    live();
    const ten = Array.from({ length: 10 }, (_, i) => mine(`mine-aaaaaa${i}`, "x"));
    const rename = { op: "rename", kind: "themes", id: "mine-aaaaaa0", was: "x", set: "y" } as DesignOp;
    /* the copy counts as his since its theme is gone */
    put("themes", themesNow({ custom: [...ten, mine(NEW, "Copy", "gone-theme")] }));
    let saw = all();
    await did(rename);
    await did(back(saw, "themes"));
    await ask({ op: "remove", kind: "themes", id: NEW, v: on() });
    await did(back(saw, "themes"));
    expect(all()).toEqual(saw);
    await refused({ ...back(all(), "themes"), to: { themes: { ...value("themes"), custom: [...value("themes").custom, mine("mine-twelfth1", "z")] } } }, "limit");
    put("themes", themesNow({ custom: ten, active: "gone-theme" }));
    saw = all();
    await did(rename);
    await did(back(saw, "themes"));
    /* put on again, it is refused */
    await did(use("mada"));
    await refused(back(saw, "themes", "design"), "changed", { kinds: ["themes"] });
  });

  it("a theme not bought, or gone, is not put on; nor over a newer design", async () => {
    live();
    await refused(use("lamma"), "theme-not-bought", { theme: "lamma" });
    await refused(use("mine-gone1234"), "changed", { kinds: ["themes"] });
    await refused(use("mada", NEXT, "older"), "changed", { kinds: ["design"] });
  });

  it("customize: one copy of a bought theme, made once", async () => {
    live();
    const customize = (id: string) => ({ op: "customize", kind: "themes", id: "lamma", v: on(), copy: { id, name: "Lamma (my copy)", look: lookOf(NEXT) }, config: NEXT }) as DesignOp;
    await refused(customize(NEW), "theme-not-bought", { theme: "lamma" });
    facts.owns = () => true;
    await did(customize(NEW), ["design", "themes"]);
    expect(value("themes")).toMatchObject({ active: NEW, custom: [{ id: NEW, from: "lamma", at: NOW }] });
    await did(use("mada", LIVE));
    await did(customize("mine-second12"));
    expect(value("themes")).toMatchObject({ active: NEW, custom: [{ id: NEW }] });
    expect(value("themes").custom).toHaveLength(1);
  });

  const add = (id: string, o: object = {}) => ({ op: "add", kind: "themes", id, name: "Mine", look: lookOf(NEXT), ...o }) as DesignOp;
  it("add: at most 10 of his own (a customized copy does not count), its id once, no paid look he did not buy", async () => {
    put("themes", themesNow({ custom: [mine("mine-custom1", "c", "lamma"), ...Array.from({ length: 9 }, (_, i) => mine(`mine-aaaaaa${i}`, "x"))] }));
    const r = await did(add(NEW, { look: lookOf(design("next", { section: paidBlock })), from: "mada", copyOf: "Founders" }), ["themes"]);
    expect(Object.keys(r.data?.fixed as Row)).toEqual(["sections"]);
    const made = value("themes").custom[10];
    expect(made).toMatchObject({ id: NEW, name: "Mine", at: NOW, from: "mada", copyOf: "Founders" });
    expect(variantOf(made.look)).toBe("photo");
    await refused(add(NEW, { name: "Another" }), "changed");
    await refused(add("mine-eleventh"), "limit");
  });
  it("add takes the look of every ready theme as it is", async () => {
    facts.owns = () => true;
    const looks = codeThemes.map((t) => lookOf(designFrom(t.build("ar", { samples: true }))));
    for (const [i, look] of looks.entries()) await did(add(`${NEW}${i}`, { look }));
    expect(value("themes").custom.map((c) => c.look)).toEqual(looks);
  });

  it("rename: his own, or a name of his for a ready one; empty gives it its own back", async () => {
    put("themes", themesNow({ custom: [mine(NEW, "Old")] }));
    const rename = (id: string, was: string, set: string) => ({ op: "rename", kind: "themes", id, was, set }) as DesignOp;
    await did(rename(NEW, "Old", " New "));
    await did(rename("mada", "", "Mine"));
    expect(value("themes")).toMatchObject({ custom: [{ name: "New" }], names: { mada: "Mine" } });
    await did(rename("mada", "Mine", ""), ["themes"]);
    await did(rename(NEW, "New", ""), []);
    expect(value("themes")).toMatchObject({ custom: [{ name: "New" }], names: {} });
    await refused(rename(NEW, "Old", "Third"), "changed");
    await refused(rename("mine-gone1234", "a", "b"), "changed");
  });

  it("reset: the copy's look, and the store's design when it is in use", async () => {
    live();
    const reset = (config?: StorefrontConfig) => ({ op: "reset", kind: "themes", id: NEW, v: on(), look: lookOf(NEXT), ...(config ? { config } : {}) }) as DesignOp;
    put("themes", themesNow({ custom: [mine(NEW, "Copy", "mada")] }));
    await did(reset(), ["themes"]);
    await refused(reset(NEXT), "changed");
    put("themes", themesNow({ custom: [mine(NEW, "Copy", "mada")], active: NEW }));
    await refused(reset(), "changed");
    await did(reset(NEXT), ["design", "themes"]);
    expect(nameOf(value("themes").custom[0].look)).toBe("next");
  });

  it("remove: one of his own; in use, Bastah's design goes on with it; a bought theme's copy stays", async () => {
    live();
    const remove = (id: string, config?: StorefrontConfig) => ({ op: "remove", kind: "themes", id, v: on(), ...(config ? { config } : {}) }) as DesignOp;
    put("themes", themesNow({ custom: [mine(NEW, "Mine"), mine("mine-bought12", "b", "mada"), mine("mine-gonefrom", "g", "taken-away"), mine("mine-dup12345", "d", "mada", "Founders")], active: NEW }));
    await refused(remove("mine-bought12"), "invalid");
    await refused(remove(NEW), "changed");
    const saw = all();
    await did(remove(NEW, NEXT), ["design", "themes"]);
    expect([value("themes").active, nameOf(value("design").config)]).toEqual(["dukkan", "next"]);
    await did(back(saw, "themes", "design"));
    expect(all()).toEqual(saw);
    await did(remove("mine-dup12345"), ["themes"]);
    /* a copy of a theme Bastah has no more is his own (the page can't tell: it reads the themes again) */
    expect(await ask(remove("mine-gonefrom"))).toEqual({ wrote: ["themes"] });
    expect(value("themes").custom.map((c) => c.id)).toEqual([NEW, "mine-bought12"]);
  });

  it("leave: a paid theme never bought goes off, his design stays as his copy of it", async () => {
    live();
    put("themes", themesNow({ active: "lamma" }));
    const leave = (o: object = { copy: { id: NEW, name: "Lamma (my copy)", look: lookOf(LIVE) } }) => ({ op: "leave", kind: "themes", id: "lamma", v: on(), config: NEXT, ...o }) as DesignOp;
    await refused(leave({}), "changed");
    facts.owns = () => true;
    await refused(leave(), "changed");
    facts.owns = (id) => id !== "lamma";
    await did(leave(), ["design", "themes"]);
    expect(value("themes")).toMatchObject({ active: "dukkan", custom: [{ id: NEW, from: "lamma" }] });
    expect(nameOf(value("themes").custom[0].look)).toBe("live");
    put("themes", { ...value("themes"), active: NEW });
    await did(leave({}), ["themes"]);
  });
});

describe("pages", () => {
  const add = (id: number, value: object) => ({ op: "add", kind: "pages", id: String(id), value }) as DesignOp;
  const words = (name: string, more: object = {}) => ({ title: { en: name, ar: "" }, content: { en: `${name} text`, ar: "" }, ...more });
  const set = (id: number, was: InfoPage, now: InfoPage) => ({ op: "set", kind: "pages", id: String(id), ...pageDiff(was, now) }) as DesignOp;
  const list = () => value("pages").list;
  const [A, B, C] = [page(4, "a", { address: "about" }), page(5, "b"), page(6, "c")];
  beforeEach(() => void put("pages", { list: [A, B, C], saved: true }));

  it("add: first, with the server's time; a policy keeps the starting one's", async () => {
    await did(add(50, words("New", { address: "new-page" })), ["pages"]);
    expect(list()[0]).toMatchObject({ id: 50, created: NOW, address: "new-page" });
    await did(add(1, words("Returns", { type: 1, legal: "returns" })));
    expect(list()[0].created).toBe(Date.UTC(2026, 0, 1));
    await refused(add(50, words("Other")), "changed");
    await refused(add(51, words("Other", { address: "about" })), "address");
  });

  it("add with none saved starts from the pages a store has", async () => {
    delete saved["seen-pages"];
    facts.starting = [A];
    expect(await ask(add(50, words("New")))).toEqual({ wrote: ["pages"] });
    expect(list().map((p) => p.id)).toEqual([50, 4]);
  });

  it("no more than a list is read with: said, never the last one lost", async () => {
    put("pages", { list: Array.from({ length: 200 }, (_, i) => page(100 + i, "p")), saved: true });
    await refused(add(50, words("New")), "limit");
  });

  it("set: two languages from two screens both stay, the same one does not", async () => {
    await did(set(4, A, { ...A, title: { en: "mine", ar: "a" }, content: { en: "mine text", ar: A.content.ar }, rich: { en: [{ k: "p", r: [{ t: "mine text" }] }] } }));
    await did(set(4, A, { ...A, title: { en: "a", ar: "لي" } }));
    expect(list()[0]).toMatchObject({ title: { en: "mine", ar: "لي" }, created: 5, address: "about" });
    expect(list()[0].rich?.en).toBeTruthy();
    await refused(set(4, A, { ...A, title: { en: "other", ar: "a" } }), "changed");
    /* the formatted text goes away with the words it was of */
    await did(set(4, list()[0], { ...list()[0], content: { en: "plain", ar: A.content.ar }, rich: undefined }));
    expect(list()[0].rich).toBeUndefined();
  });

  it("set: a new address keeps the old one as a way in, one that is taken is refused", async () => {
    await did(set(4, A, { ...A, address: "about-us" }));
    expect(list()[0]).toMatchObject({ address: "about-us", was: ["about"] });
    await did(set(4, list()[0], { ...list()[0], address: undefined }));
    expect(list()[0]).toMatchObject({ was: ["about-us", "about"] });
    expect(list()[0].address).toBeUndefined();
    await did(set(5, B, { ...B, address: "about" }));
    await refused(set(6, C, { ...C, address: "about" }), "address");
    await refused(set(7, C, { ...C, footer: true }), "changed");
  });

  it("remove, and gone already is done", async () => {
    await did({ op: "remove", kind: "pages", id: "5" } as DesignOp, ["pages"]);
    expect(list().map((p) => p.id)).toEqual([4, 6]);
  });

  it("order: policies keep their places, a page added since goes first, one deleted since is left out", async () => {
    const policy = page(1, "returns", { type: 1, legal: "returns" });
    const own = page(9, "own policy", { pol: true });
    const order = (was: number[], to: number[]) => ({ op: "order", kind: "pages", id: "order", was, set: to }) as DesignOp;
    put("pages", { list: [A, policy, B, own, C], saved: true });
    await did(order([4, 5, 6], [6, 4, 5]), ["pages"]);
    expect(list().map((p) => p.id)).toEqual([6, 1, 4, 9, 5]);
    await refused(order([4, 5, 6], [5, 4, 6]), "changed");
    put("pages", { list: [page(50, "new"), A, policy, C], saved: true });
    await did(order([4, 5, 6], [6, 5, 4]));
    expect(list().map((p) => p.id)).toEqual([50, 6, 1, 4]);
  });
});

describe("what is no op", () => {
  const base = () => publish() as object;
  it.each<[string, () => object]>([
    ["a part too many", () => ({ ...base(), owned: [] })],
    ["the store closed with it", () => ({ ...base(), pause: { on: true } })],
    ["a design taken away", () => ({ ...base(), config: null })],
    ["a setup field that is not the identity's", () => ({ ...base(), identity: { was: { slug: "a" }, set: { slug: "b" } } })],
    ["a field without what he saw", () => ({ ...base(), identity: { was: {}, set: { name: "Olive" } } })],
    ["the draft's own marks", () => ({ op: "work", kind: "draft", id: "work", v: "", on: "", body: { config: WORK, setupWhatsapp: 5 } })],
    ["the setup's values in his identity", () => ({ op: "work", kind: "draft", id: "work", v: "", on: "", body: { config: WORK, identity: { ...shown, base: shown } } })],
    ["unsaved work that does not say on which design", () => ({ op: "work", kind: "draft", id: "work", v: "", body: { config: WORK } })],
    ["the time of a theme", () => ({ op: "add", kind: "themes", id: NEW, name: "a", look: lookOf(NEXT), at: 1 })],
    ["a theme id that is not his", () => ({ op: "add", kind: "themes", id: "lamma", name: "a", look: lookOf(NEXT) })],
    ["a second customized copy, past the ten", () => ({ op: "add", kind: "themes", id: NEW, name: "a", look: lookOf(NEXT), from: "mada" })],
    ["half a look", () => ({ op: "add", kind: "themes", id: NEW, name: "a", look: { theme: NEXT.theme } as ThemeLook })],
    ["a page's time", () => ({ op: "add", kind: "pages", id: "50", value: { title: { en: "a", ar: "" }, content: { en: "b", ar: "" }, created: 1 } })],
    ["a page's old addresses", () => ({ op: "set", kind: "pages", id: "4", was: { was: null }, set: { was: ["x"] } })],
    ["a text without its formatted one", () => ({ op: "set", kind: "pages", id: "4", was: { content: { en: "a" } }, set: { content: { en: "b" } } })],
    ["a sample page's id", () => ({ op: "remove", kind: "pages", id: "9101" })],
    ["an order that loses a page", () => ({ op: "order", kind: "pages", id: "order", was: [1, 2], set: [2] })],
    ["fields set on a design", () => ({ op: "set", kind: "design", id: "main", was: { config: null }, set: { config: NEXT } })],
  ])("%s", async (_, op) => {
    expect(await ask(op())).toBe("not an op");
  });

  it("the page's own reading says the same", () => {
    expect(readDesignOp(publish())).toEqual(publish());
    expect([readDesignOp(null), readDesignOp({ op: "constructor", kind: "design" }), readDesignOp({ op: "publish", kind: "toString" })]).toEqual([null, null, null]);
  });

  it("without its facts an op is never done", async () => {
    facts = undefined as never;
    await expect(ask(publish())).rejects.toThrow("facts");
  });
});

it("the versions are compared as the server gives them", async () => {
  live();
  facts.version = (s) => `v${s.length}`;
  await refused(publish(), "changed");
  expect(await ask(publish({ v: `v${v("design").length}` }))).toMatchObject({ wrote: ["design", "setup"] });
});

it("the page lacks a value the op goes by: nothing is made up", () => {
  live();
  const { themes: _themes, ...had } = all();
  expect(designMine(publish())(had, { now: NOW, data: {} })).toEqual({});
});

it("a background only this browser has is found in every op", () => {
  const config = { ...NEXT, pageBackground: { ...NEXT.pageBackground, kind: "image", media: "bg-abc123" } } as StorefrontConfig;
  expect([publish(), publish({ config }), { op: "work", body: { config } }].map(holdsBrowserFile)).toEqual([false, true, true]);
});

it("a renamed category is followed in the design, both drafts and his themes", async () => {
  const linked = (name: string) => ({ ...design(name), nav: { ...NEXT.nav, links: [{ en: "S", ar: "S", to: "cat:Shoes" }] } }) as StorefrontConfig;
  put("design", { config: linked("live") });
  draft(null, { config: linked("work") });
  put("themes", themesNow({ custom: [{ ...mine(NEW, "x"), look: lookOf(linked("x")) }] }));
  const renames = categoryRenames([{ en: "Shoes", ar: "Shoes" }] as never, [{ en: "Boots", ar: "Boots", was: "Shoes" }] as never);
  const held = holdOver(async (key) => saved[key] ?? null, NOW);
  const map = renames.size ? renames : (new Map([["Shoes", "Boots"]]) as unknown as typeof renames);
  for (const h of designHolders) await h.rename(held, map);
  const out = await held.written();
  expect(out.map((w) => w.key).sort()).toEqual(["seen-design-draft", "seen-storefront", "seen-themes"]);
  for (const w of out) expect(w.text).not.toContain("cat:Shoes");
});
