/* Random trips between themes (themes.ts), each from a seed: themes put on, tried in the designer, customized and saved, links
   and columns written, renamed, moved and deleted, words, pictures and colors changed or taken away, pages written and
   renamed, every step saved and read again the way the server keeps it. After each step nothing the merchant wrote is lost,
   twice or back after it was deleted, its order is kept, a theme on the store has its own links, and a theme left and come
   back to with nothing done in between is exactly the same. TRIPS=5000 runs that many, SEED=123 only that one. */
import { describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 600_000 });
const { applyTheme, customizeTheme, loadConfig, saveConfig, saveDesignAsTheme, saveTried, store } = await import("./themeFixture");

const { defaultConfig, footerColumns, linkKeys } = await import("./storefront/config");
const { defaultTheme, designWith, findTheme, isOwnMade, loadThemeState, lookOf, savedThemeInfo, themes, tryOn } = await import("./themes");
const { sanitizeDesign } = await import("./safeDesign");
const { designFrom } = await import("./storefront/storage");
type Config = typeof defaultConfig;
type Theme = (typeof themes)[number];
const all: Theme[] = [defaultTheme, ...themes];
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const PIC = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const page = (id: number, en: string) => ({ id, type: 0, published: true, footer: true, title: { en, ar: `ص ${en}` }, content: { en: "x", ar: "x" }, created: id });
const TITLES = ["Return policy", "Delivery", "About us", "Size guide", "Questions", "Privacy", "Contact us", "Our story"];

/* the blocks that show all the categories */
const rows = new Set(all.flatMap((t) => t.build("en", { samples: false }).sections.flatMap((s) => (s.type === "tiles" && s.settings.auto ? [s.id] : []))));
/* numbers from a seed (mulberry32) */
const numbers = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/* what a customer sees of a design: without the marks and names kept for the code. `noLinks`: without what follows the store's
   pages and its logo */
const HIDDEN = new Set(["key", "by", "made", "was"]);
const plain = (v: unknown, noLinks: boolean): unknown =>
  Array.isArray(v) ? v.map((x) => plain(x, noLinks)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k, x]) => !HIDDEN.has(k) && x !== undefined && !(noLinks && linkKeys.includes(k))).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, plain(x, noLinks)])) : v;
function view(design: Config, noLinks = false) {
  const c = designFrom(clone(design));
  const l = lookOf(c), out = c.drawer.items.find((x) => x.kind === "links")?.hidden ?? [];
  return {
    look: JSON.stringify(plain({ ...l, nav: { ...l.nav, links: 0 }, footer: { ...l.footer, columns: 0 }, drawer: 0, identity: { ...l.identity, ...(noLinks ? { showLogo: 0 } : {}) } }, noLinks)),
    menu: c.nav.links.map((x, i) => `${x.en} > ${noLinks ? "" : x.to ?? ""} ${x.menu?.kind ?? ""}${out.includes(String(i)) ? " (left out)" : ""}`),
    footer: noLinks ? [] : footerColumns(c.footer).map((x) => `${x.id} ${x.visible} ${x.title?.en ?? ""}: ${(x.links ?? []).map((y) => `${y.label.en} > ${y.link} ${y.visible}`).join(", ")}`),
  };
}

/** Runs one trip; the first thing that is wrong, or "" */
async function trip(seed: number): Promise<string> {
  const rnd = numbers(seed), pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)], chance = (p: number) => rnd() < p;
  const lang = chance(0.5) ? "ar" : "en", log: string[] = [];
  await store.clear();
  await store.set("seen-setup", JSON.stringify({ name: "Zaytouna Test", slug: "zaytouna-test", done: [true, true, true, true, true, true] }));
  await store.set("seen-storefront", JSON.stringify(defaultConfig));
  let pages = TITLES.filter(() => chance(0.3)).map((t, i) => page(i + 1, t));
  await store.set("seen-pages", JSON.stringify(pages));
  await store.set("seen-themes", JSON.stringify({ owned: themes.map((t) => ({ id: t.id, at: 1, paid: 0 })), custom: [], active: "dukkan" }));

  /* the merchant's links by their words, each written once: `derived` started as a theme's */
  let n = 0;
  const menuOwn = new Map<string, { derived: boolean }>(), footOwn = new Map<string, { derived: boolean }>(), dead = new Set<string>();
  /* a theme's links stand beside the merchant's once one's were in the menu; a menu all the merchant's own stays so */
  let mixed = false;
  /* how each design was left, and what was done since */
  type Left = { all: ReturnType<typeof view>; noLinks: ReturnType<typeof view>; edits: number; pageEdits: number; order: string[] };
  const left = new Map<string, Left>();
  let edits = 0, pageEdits = 0, putAt = 0, pagesAtPut = 0, fresh = true;
  const state = () => loadThemeState();
  const family = (id: string) => { const c = state().custom.find((x) => x.id === id); return c ? c.from ?? c.id : id; };
  const save = async (c: Config) => { await saveConfig(clone({ ...c, ...sanitizeDesign(clone(c)) }) as Config); };
  const own = (c: Config) => c.nav.links.map((l) => l.en).filter((w) => menuOwn.has(w));
  const footWords = (c: Config) => footerColumns(c.footer).flatMap((x) => (x.links ?? []).map((l) => l.label.en));

  /* ---- what must hold after any step ---- */
  const holds = (): string => {
    const c = loadConfig(), menu = c.nav.links.map((l) => l.en), foot = footWords(c);
    for (const w of menuOwn.keys()) if (menu.filter((x) => x === w).length !== 1) return `menu link ${w} is there ${menu.filter((x) => x === w).length} times: ${menu}`;
    for (const w of footOwn.keys()) if (foot.filter((x) => x === w).length !== 1) return `footer link ${w} is there ${foot.filter((x) => x === w).length} times: ${foot}`;
    for (const w of dead) if (menu.includes(w) || foot.includes(w)) return `${w} is back: ${menu} | ${foot}`;
    const ids = new Set([...c.sections.map((s) => s.id), "products", "footer", ""]);
    const lost = c.nav.links.find((l) => menuOwn.has(l.en) && !ids.has(l.to ?? "") && !/^(page|https?):/.test(l.to ?? ""));
    return lost && !taken.has(lost.to!) ? `${lost.en} leads to ${lost.to}, which is not there` : "";
  };

  /* ---- going to a design ---- */
  const goTo = async (kind: "use" | "customize" | "try", t: Theme): Promise<string> => {
    const before = state(), from = before.active, cur = loadConfig();
    const version = before.custom.find((x) => x.id === t.id) ?? (t.look ? undefined : before.custom.find((x) => x.from === t.id && !isOwnMade(x)));
    log.push(`${kind} ${t.id}${version ? ` (${version.name})` : ""}`);
    if (kind === "try" && (t.look || version || t.id === from)) return "";
    left.set(from, { all: view(cur), noLinks: view(cur, true), edits, pageEdits, order: own(cur) });
    const untouched = fresh && putAt === edits;
    const orderNow = own(cur);
    if (kind === "use") {
      const shown = view(designWith(t, lang)), card = t.look ? view(savedThemeInfo(before.custom.find((x) => x.id === t.id)!).build(lang, { samples: false }) as Config) : shown;
      if (!await applyTheme(t, lang)) return "not put on";
      if (JSON.stringify(shown) !== JSON.stringify(view(loadConfig())) || JSON.stringify(card) !== JSON.stringify(shown)) return `the preview is not what goes on: ${diff(JSON.stringify(shown), JSON.stringify(view(loadConfig())))} ${JSON.stringify(card) === JSON.stringify(shown) ? "" : "(the card)"}`;
    } else if (kind === "customize") {
      if (await customizeTheme(t, lang) !== "ok") return "not customized";
    } else {
      if (!await saveTried(t, lang, clone(tryOn(cur, t, lang)))) return "not saved";
    }
    const now = state(), c = loadConfig();
    /* the copy that was made of the design left stands for it */
    const copy = now.custom.find((x) => !before.custom.some((y) => y.id === x.id) && x.id !== now.active);
    if (copy) left.set(copy.id, left.get(from)!);
    if (copy && untouched && !before.custom.length) return `an untouched ${from} left a copy`;
    /* a design of the same theme has its own words in the theme's links */
    const apart = now.custom.some((x) => x.id === (copy?.id ?? from)) && !!version && (family(copy?.id ?? from) === family(version.id) || !version.from || !now.custom.find((x) => x.id === (copy?.id ?? from))?.from);
    if (apart) {
      const has = new Set([...c.nav.links.map((l) => l.en), ...footWords(c)]);
      for (const m of [menuOwn, footOwn]) for (const [w, x] of [...m]) if (x.derived && !has.has(w)) m.delete(w);
      for (const w of [...dead]) if (w.startsWith("D") && has.has(w)) dead.delete(w);
      for (const l of c.nav.links) if (/^D\d/.test(l.en) && !menuOwn.has(l.en)) menuOwn.set(l.en, { derived: true });
      for (const w of footWords(c)) if (/^D\d/.test(w) && !footOwn.has(w)) footOwn.set(w, { derived: true });
    }
    const theirs = (findTheme(t.from ?? t.id) ?? defaultTheme).build(lang, { samples: false }).nav.links;
    const was = left.get(now.active) ?? left.get(t.id);
    if (was && now.active !== from) {
      /* the look is as it was left, whatever was done since */
      if (view(c, true).look !== was.noLinks.look) return `the look of ${t.id} changed: ${diff(was.noLinks.look, view(c, true).look)}`;
      if (was.edits === edits && was.pageEdits === pageEdits && (version || pagesAt.get(now.active) === pageEdits)) {
        const v = view(c);
        for (const k of ["look", "menu", "footer"] as const) if (JSON.stringify(v[k]) !== JSON.stringify(was.all[k])) return `${t.id} is not as it was left (${k}): ${k === "look" ? diff(was.all.look, v.look) : `${JSON.stringify(was.all[k])} | ${JSON.stringify(v[k])}`}`;
      }
    } else if (!version && theirs.length && (mixed || !menuOwn.size)) {
      /* (only one link opens the categories: the merchant's, when there is one) */
      const cats = c.nav.links.some((l) => menuOwn.has(l.en) && (l.menu || rows.has(l.was ?? l.to ?? "")));
      const gone = theirs.filter((l) => !c.nav.links.some((x) => x.en === l.en || (!l.menu && !!l.to && x.to === l.to)));
      if (gone.some((l) => !cats || !(l.menu || rows.has(l.to ?? "") || /categor/i.test(l.en)))) return `${t.id} is on without ${gone.map((l) => l.en)}: ${c.nav.links.map((l) => l.en)}`;
    }
    /* the order: as it was left there, then the new ones; a theme as it comes keeps the order there is */
    const there = version ? left.get(version.id)?.order : undefined, alive = own(c);
    if (!apart) {
      const want = there ? [...there.map((w) => renamed(w)).filter((w) => alive.includes(w)), ...orderNow.filter((w) => !there.map((x) => renamed(x)).includes(w))] : orderNow;
      if (JSON.stringify(want) !== JSON.stringify(alive)) return `order on ${t.id}: ${alive}, not ${want}`;
    }
    if (theirs.some((l) => c.nav.links.some((x) => x.en === l.en))) mixed = true;
    fresh = !version && kind !== "customize";
    putAt = edits;
    pagesAtPut = pageEdits;
    void pagesAtPut;
    pagesAt.set(now.active, pageEdits);
    return "";
  };
  /* blocks the merchant took away: a link to one stays as it is (customers do not see it) */
  const taken = new Set<string>();
  const pagesAt = new Map<string, number>();
  const names = new Map<string, string>();
  const renamed = (w: string): string => { let x = w; while (names.has(x)) x = names.get(x)!; return x; };
  const diff = (a: string, b: string) => { let i = 0; while (a[i] === b[i]) i++; return `${a.slice(Math.max(0, i - 80), i + 60)} | ${b.slice(Math.max(0, i - 80), i + 60)}`; };

  /* ---- what the merchant does ---- */
  const edit = async (what: string, fn: (c: Config) => string | void) => {
    const c = loadConfig(), was = JSON.stringify(view(c)), note = fn(c);
    await save(c);
    if (what === "logo" || JSON.stringify(view(loadConfig())) !== was) edits++;
    log.push(`${what} ${note ?? ""}`);
    return "";
  };
  const rename = (m: typeof menuOwn, w: string): string => {
    const mine = m.get(w), next = `${mine && !mine.derived ? "W" : "D"}${++n}`;
    if (mine) { m.delete(w); dead.add(w); names.set(w, next); }
    m.set(next, { derived: mine ? mine.derived : true });
    return next;
  };
  const steps: Record<string, () => string | Promise<string>> = {
    use: () => goTo("use", pick(all)),
    back: async () => { const c = state().custom; return c.length ? await goTo("use", savedThemeInfo(pick(c)) as Theme) : await goTo("use", pick(all)); },
    return: async () => { const ids = [...left.keys()].map((id) => findTheme(id)).filter((x): x is Theme => !!x); return await goTo("use", ids.length ? pick(ids) : pick(all)); },
    customize: async () => { const t = pick(all); return family(state().active) === t.id ? "" : await goTo("customize", t); },
    try: () => goTo("try", pick(all)),
    keep: async () => { log.push("save as a theme"); await saveDesignAsTheme(`Kept ${++n}`); const id = state().custom.at(-1)!.id, c = loadConfig(); left.set(id, { all: view(c), noLinks: view(c, true), edits, pageEdits, order: own(c) }); return ""; },
    addLink: () => edit("add link", (c) => {
      const w = `W${++n}`, at = Math.floor(rnd() * (c.nav.links.length + 1));
      if (c.nav.links.length >= 12) return "(full)";
      const to = pick(["products", "products", "footer", "", ...c.sections.map((s) => s.id), ...pages.map((p) => `page:${p.id}`)]);
      c.nav.links.splice(at, 0, { key: `k${n}`, en: w, ar: w, to, ...(chance(0.1) ? { menu: { kind: "categories" as const } } : {}) } as Config["nav"]["links"][number]);
      menuOwn.set(w, { derived: false });
      return `${w} > ${to} at ${at}`;
    }),
    renameLink: () => edit("rename link", (c) => { if (!c.nav.links.length) return; const l = pick(c.nav.links), was = l.en; l.en = l.ar = rename(menuOwn, was); return `${was} to ${l.en}`; }),
    moveLink: () => edit("move link", (c) => { if (!c.nav.links.length) return; const [l] = c.nav.links.splice(Math.floor(rnd() * c.nav.links.length), 1); c.nav.links.splice(Math.floor(rnd() * (c.nav.links.length + 1)), 0, l); return l.en; }),
    deleteLink: () => edit("delete link", (c) => { if (!c.nav.links.length) return; const [l] = c.nav.links.splice(Math.floor(rnd() * c.nav.links.length), 1); if (menuOwn.delete(l.en)) dead.add(l.en); return l.en; }),
    addFoot: () => edit("add footer link", (c) => {
      const cols = clone(footerColumns(c.footer)), w = `W${++n}`, link = { id: `f${n}`, label: { en: w, ar: w }, link: chance(0.5) ? "https://example.com/a" : "products", visible: true };
      const custom = cols.filter((x) => x.kind === "custom");
      if (custom.length && chance(0.6)) { const x = pick(custom); (x.links ??= []).splice(Math.floor(rnd() * (x.links.length + 1)), 0, link); }
      else if (cols.length < 11) cols.splice(Math.floor(rnd() * (cols.length + 1)), 0, { id: `col-${n}`, kind: "custom", visible: true, title: { en: `T${n}`, ar: `T${n}` }, links: [link] });
      else return "(full)";
      c.footer.columns = cols;
      footOwn.set(w, { derived: false });
      return w;
    }),
    renameFoot: () => edit("rename footer link", (c) => { const cols = clone(footerColumns(c.footer)), l = cols.flatMap((x) => x.links ?? []); if (!l.length) return; const x = pick(l), was = x.label.en; x.label = { en: "", ar: "" }; x.label.en = x.label.ar = rename(footOwn, was); c.footer.columns = cols; return `${was} to ${x.label.en}`; }),
    deleteFoot: () => edit("delete footer link", (c) => { const cols = clone(footerColumns(c.footer)), x = cols.filter((y) => y.links?.length); if (!x.length) return; const col = pick(x), [l] = col.links!.splice(Math.floor(rnd() * col.links!.length), 1); if (footOwn.delete(l.label.en)) dead.add(l.label.en); c.footer.columns = cols; return l.label.en; }),
    deleteColumn: () => edit("delete footer column", (c) => { const cols = clone(footerColumns(c.footer)), x = cols.filter((y) => y.kind === "custom"); if (!x.length) return; const col = pick(x); for (const l of col.links ?? []) if (footOwn.delete(l.label.en)) dead.add(l.label.en); c.footer.columns = cols.filter((y) => y !== col); return col.id; }),
    /* a word, picture, color or background of the look changed, or taken away as the designer's controls do */
    look: () => edit("look", (c) => {
      const spots: { o: Record<string, unknown>; k: string; at: string }[] = [];
      const walk = (o: unknown, at: string) => { if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) { if (typeof v === "string" && !["id", "type", "key", "kind"].includes(k)) spots.push({ o: o as Record<string, unknown>, k, at: `${at}.${k}` }); else walk(v, `${at}.${k}`); } };
      c.sections.forEach((s) => { walk(s.settings, s.id); if (typeof (s as { bg?: string }).bg === "string") spots.push({ o: s as unknown as Record<string, unknown>, k: "bg", at: `${s.id}.bg` }); });
      walk(c.theme, "theme"); walk(c.cards, "cards"); walk(c.header, "header");
      walk({ nameColor: c.identity.nameColor }, "x");
      const { o, k, at } = pick(spots.filter((x) => !x.at.startsWith("x.")));
      if (chance(0.6)) delete o[k];
      else o[k] = /color|bg|background|accent|primary|text$/i.test(k) && /^#/.test(String(o[k])) ? "#123456" : /image|photo/i.test(k) && !/link|pos|side/i.test(k) ? PIC : `Own ${++n}`;
      return `${at} = ${String(o[k]).slice(0, 20)}`;
    }),
    nameColor: () => edit("name color", (c) => { if (c.identity.nameColor) delete c.identity.nameColor; else c.identity.nameColor = "#654321"; }),
    block: () => edit("block", (c) => { const i = Math.floor(rnd() * c.sections.length); if (c.sections.length < 3) return; if (chance(0.5)) { const [x] = c.sections.splice(i, 1); taken.add(x.id); return `without ${x.id}`; } c.sections.push(...c.sections.splice(i, 1)); return "moved to the end"; }),
    addPage: async () => { const t = pick(TITLES); pages = [...pages, page(pages.length + 1, t)]; await store.set("seen-pages", JSON.stringify(pages)); pageEdits++; log.push(`page ${t}`); return ""; },
    renamePage: async () => { if (!pages.length) return ""; const p = pick(pages); pages = pages.map((x) => (x === p ? { ...x, title: { en: `${x.title.en} 2`, ar: `${x.title.ar} ٢` } } : x)); await store.set("seen-pages", JSON.stringify(pages)); pageEdits++; log.push(`page ${p.title.en} renamed`); return ""; },
    logo: () => edit("logo", (c) => { c.identity.logo = { kind: "image", sample: "star", image: PIC } as Config["identity"]["logo"]; c.identity.showLogo = true; }),
    save: async () => { log.push("save"); await save(loadConfig()); return ""; },
  };
  const go = ["use", "use", "back", "return", "return", "return", "customize", "try", "keep"], act = ["addLink", "addLink", "renameLink", "moveLink", "deleteLink", "addFoot", "renameFoot", "deleteFoot", "deleteColumn", "look", "look", "look", "nameColor", "block", "addPage", "renamePage", "logo", "save"];
  let wrong = await goTo("use", pick(all));
  const count = 3 + Math.floor(rnd() * 4);
  for (let i = 0; i < count && !wrong; i++) wrong = (await steps[chance(0.5) ? pick(go) : pick(act)]()) || holds();
  /* and the way back to a design left, then again */
  if (!wrong) wrong = (await steps.return()) || holds() || (await steps.return()) || holds();
  return wrong ? `seed ${seed} (${lang}): ${wrong}\n   ${log.join(" -> ")}` : "";
}

describe("random trips between themes", () => {
  it("nothing of the merchant's is lost, doubled or back, and a design left comes back as it was", async () => {
    const one = process.env.SEED, from = Number(process.env.FROM ?? 1), wrong: string[] = [];
    for (let seed = one ? Number(one) : from; seed < (one ? Number(one) + 1 : from + Number(process.env.TRIPS ?? 150)); seed++) {
      let bad: string;
      try { bad = await trip(seed); } catch (e) { bad = `seed ${seed}: ${e instanceof Error ? e.stack : e}`; }
      if (bad) wrong.push(bad);
      if (wrong.length >= 40) break;
    }
    expect(wrong).toEqual([]);
  });
});
