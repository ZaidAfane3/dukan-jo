import { FREE_THEME_IDS } from "../platformDefaults";
import { legalOf, legalStarter } from "../diwan/platformSettings";
import type { InfoPage } from "../InfoPages";
import { isPageAddress, keptOldAddresses, pageAddressProblem } from "../pageAddress";
import { keptPageChanges, type PageChanges } from "../pageChanges";
import { isJordanNumber, shownMobile } from "../phone";
import { hasStoreContact, visibleLength } from "../safe";
import { cleanSetup, savedPhone } from "../safeAccount";
import { sanitizeDesign, sanitizePages } from "../safeDesign";
import { SETUP_STEPS } from "../safeOrder";
import { designLanguage, draftLanguage, headerWithLanguage, STORE_LANGUAGES, storeDesignLanguage, type StoreLanguage } from "../storeEnglish";
import type { CategoryRenames } from "../storefront/categories";
import { designWithCategoryRenames } from "../storefront/categoryLinks";
import { categoryLook, footerColumns, type StorefrontConfig } from "../storefront/config";
import { designFrom } from "../storefront/designFrom";
import { THEME_ID } from "../themeListing";
import { stripPaidLooks } from "../themeLooks";
import type { CustomTheme, OwnedTheme, ThemeLook } from "../themes";
import { hasExactly, same } from "./item";
import type { KindRule, Kinds, One, Row } from "./kinds";
import type { Did, Held, Not, Op, OpRule } from "./ops";
import { isObj } from "../isObj";

/* THE STORE'S DESIGN, ITS DRAFT, ITS PAGES AND ITS THEMES: how each is saved, and everything that can be done to them. A
   design is never set field by field: each op below is one thing he did, done whole or not at all, the same on the
   server, in the tour, for a guest and in the page's own view of what its press made. */

/* ---------------- the values ---------------- */

/** Null: never published, so the store is not live. No op ever takes a store back to that. */
export type DesignValue = { config: StorefrontConfig | null };
/** Store identity as the designer shows it */
export type Identity = { name: string; description: string; descriptionEn: string; color: string; phone: string };
export type DraftBody = {
  config: StorefrontConfig;
  /** `base`: the setup's values it was kept against */
  identity?: Identity & { base?: Identity };
  /** the theme it was put on with */
  theme?: string;
  /** his page changes not saved yet */
  pages?: PageChanges;
  /** the setup's WhatsApp it was kept against (designer/setupFill.ts) */
  setupWhatsapp?: string;
};
/** `kept`: the design of a store not live yet, saved by himself. `work`: what he left unsaved, never shown to customers.
    `language`: picked in the setup before there was any design. */
export type DraftValue = { kept: DraftBody | null; work: DraftBody | null; language: StoreLanguage | null };
/** `saved` false: he saved none of his own yet, and these are the ones a store starts with */
export type PagesValue = { list: InfoPage[]; saved: boolean };
/** `owned` is never changed here: a purchase is recorded by the server */
export type ThemesValue = { owned: OwnedTheme[]; custom: CustomTheme[]; active: string; names: Record<string, string> };
/** The filters column of the theme store folded away */
export type ThemeFilters = { hidden: boolean };

/** What these ops read and write of the setup; the rest of it is left as it is */
export type SetupPart = { name: string; description: string; descriptionEn?: string; color: string; phone: string; whatsapp?: string; done: boolean[] };
export type DesignValues = { design: DesignValue; draft: DraftValue; pages: PagesValue; themes: ThemesValue; setup: SetupPart; pause: One["pause"] };

const IDENTITY_FIELDS = ["name", "description", "descriptionEn", "color", "phone"] as const;
type IdentityField = (typeof IDENTITY_FIELDS)[number];

const text = (v: unknown): v is string => typeof v === "string";
const isThemeId = (v: unknown): v is string => text(v) && THEME_ID.test(v);
const isLanguage = (v: unknown): v is StoreLanguage => STORE_LANGUAGES.includes(v as StoreLanguage);
const isIdentity = (v: unknown): v is Identity => isObj(v) && IDENTITY_FIELDS.every((f) => text(v[f]));
const plainIdentity = (v: Identity): Identity => ({ name: v.name, description: v.description, descriptionEn: v.descriptionEn, color: v.color, phone: v.phone });

/* (an identity kept before the English description was one of its fields) */
const withEnglish = (v: unknown): Row => (isObj(v) ? { ...v, descriptionEn: v.descriptionEn ?? "" } : {});

function cleanBody(v: unknown): DraftBody | null {
  if (!isObj(v) || !isObj(v.config)) return null;
  const base = isObj(v.identity) ? v.identity.base : null;
  const pages = keptPageChanges({ pageChanges: v.pages }, []);
  return {
    config: designFrom(v.config),
    ...(isIdentity(v.identity) ? { identity: { ...plainIdentity(v.identity), ...(isIdentity(base) ? { base: plainIdentity(base) } : {}) } } : {}),
    ...(isThemeId(v.theme) ? { theme: v.theme } : {}),
    ...(pages && (pages.put.length || pages.gone.length) ? { pages } : {}),
    ...(text(v.setupWhatsapp) ? { setupWhatsapp: v.setupWhatsapp } : {}),
  };
}

/* the pages a ready theme brings (9100 to 9299) belong to their theme, never to his list */
const themePage = (id: number) => id >= 9100 && id < 9300;
const cleanPages = (v: unknown): InfoPage[] => ((sanitizePages(v) ?? []) as InfoPage[]).filter((p) => !themePage(p.id));

/** The longest theme name (themes.ts has the same) */
const NAME_MAX = 40;
/** How many themes of his own he can keep: designs he saved and copies he made, together (their looks are all in one
    value, which has little room). The one customized copy of each bought theme does not count. */
const MAX_SAVED = 10;

function cleanThemes(v: unknown): ThemesValue {
  const s = isObj(v) ? v : {};
  const custom = (Array.isArray(s.custom) ? s.custom : []).filter((c): c is Row => isObj(c) && text(c.id) && isObj(c.look)).map(
    (c) =>
      ({
        id: c.id,
        name: String(c.name ?? "").slice(0, NAME_MAX),
        at: typeof c.at === "number" ? c.at : 0,
        look: { ...(c.look as object), ...sanitizeDesign(c.look) },
        ...(text(c.from) && c.from ? { from: c.from } : {}),
        ...(text(c.copyOf) ? { copyOf: c.copyOf.slice(0, NAME_MAX) } : {}),
      }) as CustomTheme,
  );
  const names = Object.fromEntries(Object.entries(isObj(s.names) ? s.names : {}).flatMap(([k, x]) => (text(x) && x.trim() ? [[k, x.trim().slice(0, NAME_MAX)]] : [])));
  return { owned: Array.isArray(s.owned) ? (s.owned as OwnedTheme[]) : [], custom, active: text(s.active) ? s.active : "", names };
}

/* ---------------- the kinds (kinds.ts KINDS) ---------------- */

/* Each `read` takes the saved text's value and its own answer: read twice it is the same */
export const designRule: KindRule<DesignValue> = {
  key: "seen-storefront",
  read: (v) => {
    const c = isObj(v) && Object.hasOwn(v, "config") ? v.config : v;
    return { config: isObj(c) ? designFrom(c) : null };
  },
  write: (v) => JSON.stringify(v.config),
  fields: [],
};
export const draftRule: KindRule<DraftValue> = {
  key: "seen-design-draft",
  read: (v) => {
    const d = isObj(v) ? v : {};
    /* One kept before 24 Dec 2026 is the draft itself, with no word on whether he saved it: a store not live yet opens on
       it as its design, a live one has it as his unsaved work. */
    if (isObj(d.config)) {
      const old = cleanBody({ ...d, pages: d.pageChanges, ...(isObj(d.identity) ? { identity: { ...withEnglish(d.identity), base: withEnglish(d.identity.base) } } : {}) });
      return { kept: old, work: old, language: null };
    }
    return { kept: cleanBody(d.kept), work: cleanBody(d.work), language: isLanguage(d.language) ? d.language : null };
  },
  write: (v) => JSON.stringify(v),
  fields: [],
};
export const pagesRule: KindRule<PagesValue> = {
  key: "seen-pages",
  read: (v) => (Array.isArray(v) ? { list: cleanPages(v), saved: true } : isObj(v) ? { list: cleanPages(v.list), saved: v.saved === true } : { list: [], saved: false }),
  write: (v) => JSON.stringify(v.saved || v.list.length ? v.list : null),
  fields: [],
  asked: true,
};
export const themesRule: KindRule<ThemesValue> = { key: "seen-themes", read: cleanThemes, write: (v) => JSON.stringify(v), fields: [], asked: true };
export const themeFiltersRule: KindRule<ThemeFilters> = {
  key: "seen-theme-filters-hidden",
  read: (v) => ({ hidden: v === 1 || (isObj(v) && v.hidden === true) }),
  write: (v) => (v.hidden ? "1" : "0"),
  fields: ["hidden"],
};

/* ---------------- the ops ---------------- */

type IdentityPart = Partial<Record<IdentityField, string>>;
/** What he changed in the store's identity, and only that: the setup's saved values as he saw them, and the ones he wants */
export type IdentityChange = { was: Partial<Record<IdentityField, string | null>>; set: IdentityPart };
/** A draft as it is sent: what ties it to the setup is the server's */
export type SentBody = Pick<DraftBody, "config" | "theme" | "pages" | "setupWhatsapp"> & { identity?: IdentityChange };
/** Parts of a page: a title by its language, a text with its formatted text by its language, every other field alone. A
    null takes the part away. */
export type PageDiff = { was: Row; set: Row };
type Seen = "design" | "draft" | "themes";
/** What a change of the theme keeps of the design he leaves (themes.ts keepWork), done with it in one: the look of a design of
    My themes as it is now, its place as the version of a theme taken by a newer one (`copyOf`), and at most one new, his copy
    of the theme he leaves (`name` and `from`). `v`: the version of his themes he saw. */
export type Kept = { v: string; custom: { id: string; look: ThemeLook; copyOf?: string; name?: string; from?: string }[] };
/** `v`: the version of the design he saw, or of the draft while the store is not live (it is the store's design then).
    A `config` or a `look` is sent as `designFrom` makes it: an item without a key would get another one at each reading,
    and a repeat be another change. */
export type DesignOp =
  /** Save: the design, what he changed in the store's identity (as the setup saves it) and in his pages, and the theme it
      was put on with, in one. His first one is the setup's last step, and leaves the store closed until he opens it.
      `setupWhatsapp`: the setup's as he saw it, which the footer's takes the place of. */
  | { op: "publish"; kind: "design"; id: "main"; v: string; config: StorefrontConfig; setupWhatsapp?: string; identity?: IdentityChange; pages?: PageChanges; theme?: string; kept?: Kept }
  | { op: "language"; kind: "design"; id: "main"; was: StoreLanguage; set: StoreLanguage }
  /** the setup's WhatsApp, sent after the change of it: a live store shows the one in its footer. A draft takes it as the
      designer opens it (designer/setupFill.ts). */
  | { op: "whatsapp"; kind: "design"; id: "main" }
  /** the design of a store not live yet. `pages`, `theme`: saved for real, and in use. `trying`: a theme is only tried, so
      the one in use keeps its look. */
  | { op: "keep"; kind: "draft"; id: "kept"; v: string; body: SentBody; pages?: PageChanges; theme?: string; trying?: true; kept?: Kept }
  /** what he left unsaved. `v`: of the draft. `on`: of the design he works on, "" while there is none: work on one that was
      changed since is not kept, or its Save would pass as made from the newest. */
  | { op: "work"; kind: "draft"; id: "work"; v: string; on: string; body: SentBody }
  | { op: "drop"; kind: "draft"; id: "work" }
  | { op: "use"; kind: "themes"; id: string; v: string; kept?: Kept; config: StorefrontConfig }
  | { op: "customize"; kind: "themes"; id: string; v: string; kept?: Kept; copy: { id: string; name: string; look: ThemeLook }; config: StorefrontConfig }
  | { op: "add"; kind: "themes"; id: string; name: string; look: ThemeLook; from?: string; copyOf?: string }
  | { op: "rename"; kind: "themes"; id: string; was: string; set: string }
  /** `config`: the store's design after it, when the theme is in use */
  | { op: "reset"; kind: "themes"; id: string; v: string; look: ThemeLook; config?: StorefrontConfig }
  | { op: "remove"; kind: "themes"; id: string; v: string; config?: StorefrontConfig }
  /** a paid theme he never bought is taken off: his design stays in My themes as his copy of it */
  | { op: "leave"; kind: "themes"; id: string; v: string; copy?: { id: string; name: string; look: ThemeLook }; config: StorefrontConfig }
  /** the Undo of the themes: the values as they were, over the ones the change left (`v`) */
  | { op: "putBack"; kind: "themes"; id: "undo"; v: { themes: string; design?: string; draft?: string }; to: { themes: ThemesValue; design?: DesignValue; draft?: DraftValue } }
  | { op: "add"; kind: "pages"; id: string; value: Partial<InfoPage> }
  | ({ op: "set"; kind: "pages"; id: string } & PageDiff)
  | { op: "remove"; kind: "pages"; id: string }
  | { op: "order"; kind: "pages"; id: "order"; was: number[]; set: number[] };

/** What only the server knows, or the browser for its own store (`design` of ops.ts Facts) */
export type DesignFacts = {
  /** there is such a theme: one of Bastah's, or one made in Diwan */
  known: (theme: string) => boolean;
  /** it may be on this store, with the looks that come with it: free, not for sale, or bought */
  owns: (theme: string) => boolean;
  /** the version of a saved text. Left out: the text itself. */
  version?: (saved: string) => string;
  /** a design as the store may have it (always light, no background video his plan has not), beside the one it has */
  right?: (config: StorefrontConfig, was: StorefrontConfig | null) => StorefrontConfig;
  /** the pages of a store that saved none of its own */
  starting?: InfoPage[];
  /** Diwan opens a store by itself with its first design (setup_auto_open) */
  opens?: boolean;
};

/** How an op is done. `now`: the time. `v`: the versions of the values as they are now; left out, none is compared.
    `fixed`: what the server's answer says it made of the design sent (the page's own view), in place of the rules. */
export type DesignAsk = DesignFacts & { now: number; v?: Partial<Record<Seen, string>>; fixed?: Row };
/** The values changed, none when there was nothing left to do. `fixed`: the parts of the design (or the look) sent that
    were not kept as they came; null when they are too long for an answer, so the page reads the values again. */
export type Ran = { next: Partial<DesignValues>; fixed?: Row | null };

/* an answer over 64,000 characters is not kept for a repeat (server/onceKey.ts) */
const FIXED_MOST = 40_000;

/* one op while it runs: `fit` makes a design one this store may have, `draft` one it may keep (`plain`: no look he did not
   buy) */
type Doing = DesignAsk & { fit: (config: StorefrontConfig, draft?: true) => StorefrontConfig; plain: <T extends object>(design: T) => T };
type Rule = {
  read: (v: Row) => boolean;
  needs: (op: Row) => readonly (keyof DesignValues)[];
  run: (now: DesignValues, op: never, f: Doing) => Partial<DesignValues> | Not;
  /** the versions he saw, by value: one that is another now refuses the op, unless that value stays as it is anyway */
  seen?: (op: Row, live: boolean) => Partial<Record<Seen, string>>;
};
const changed = (kind: keyof DesignValues): Not => ({ no: "changed", more: { kinds: [kind] } });
const invalid: Not = { no: "invalid" };
/* live from its first design on, also with one that can't be read: what is saved says so, or in a page the design it has */
const isLive = (now: DesignValues, f: DesignAsk) => !!now.design.config || !!f.v?.design;

/* ---------------- parts of a design ---------------- */

/* the look of a design, copied (the same parts as themes.ts lookOf) */
function lookOf(c: StorefrontConfig): ThemeLook {
  const { showLogo, align, nameFont, nameColor } = c.identity;
  const f = c.footer;
  return JSON.parse(
    JSON.stringify({
      theme: c.theme, nav: c.nav, texture: c.texture, sections: c.sections, cards: c.cards, cart: c.cart, productPage: c.productPage,
      categoryPage: categoryLook(c.categoryPage),
      footer: { background: f.background, text: f.text, style: f.style, columns: footerColumns(f), sizes: f.sizes, labels: f.labels },
      header: c.header,
      identity: { showLogo, align, nameFont, nameColor },
      drawer: { items: c.drawer.items },
    }),
  ) as ThemeLook;
}

const inLanguage = (c: StorefrontConfig, l: StoreLanguage): StorefrontConfig => ({ ...c, header: headerWithLanguage(c.header, l) });

/* a theme's design put on: the store's own, or the kept draft of a store not live yet (what the draft keeps beside its
   design stays, and so does the store's language) */
function putOn(now: DesignValues, config: StorefrontConfig, f: Doing): Partial<DesignValues> {
  if (isLive(now, f)) return { design: { config: f.fit(config) } };
  const { theme: _theme, ...kept } = now.draft.kept ?? {};
  const l = draftLanguage(now.draft);
  const next = f.fit(config, true);
  /* (a draft from before 24 Dec 2026 reads as his unsaved work too: that one is the design this takes the place of) */
  const work = same(now.draft.work, now.draft.kept) ? null : now.draft.work;
  return { draft: { work, kept: { ...kept, config: l && designLanguage(next) !== l ? inLanguage(next, l) : next }, language: null } };
}
const designSeen = (op: Row, live: boolean) => ({ [live ? "design" : "draft"]: op.v as string });

/* ---------------- the store's identity ---------------- */

/* the setup's values as the designer shows them (Designer.tsx setupIdentity) */
const shownIdentity = (s: SetupPart): Identity => ({ name: s.name, description: s.description, descriptionEn: s.descriptionEn ?? "", color: s.color, phone: shownMobile(s.phone) });

const HEX = /^#[0-9a-f]{6}$/i;
/* which of them the setup can take: a name of 2 letters or more, a colour that is one, a number that is one with the store
   still reachable */
const takes = (id: IdentityPart, whatsapp: string): Record<IdentityField, boolean> => ({
  name: visibleLength(id.name ?? "") >= 2,
  description: true,
  descriptionEn: true,
  color: HEX.test(id.color ?? ""),
  phone: (!id.phone?.trim() || isJordanNumber(id.phone)) && hasStoreContact(id.phone, whatsapp),
});
/* the setup with these fields, each as the setup keeps it */
function withIdentity(s: SetupPart, id: IdentityPart): SetupPart {
  const clean = cleanSetup({ ...id }) as SetupPart;
  const { descriptionEn, ...next } = { ...s, ...Object.fromEntries(Object.keys(id).map((f) => [f, clean[f as IdentityField] ?? ""])) };
  return { ...next, ...(descriptionEn ? { descriptionEn } : {}) };
}

/* the setup got another WhatsApp since he saw it, and not the one in his footer */
const whatsappMoved = (s: SetupPart, saw: string | undefined, footers: string) => saw !== undefined && (s.whatsapp ?? "") !== saw && (s.whatsapp ?? "") !== footers;

const asSeen = (s: SetupPart, was: IdentityChange["was"], x: IdentityField) => (s[x] ?? "") === (was[x] ?? "");
/* The setup with what he changed of the identity. `waits`: what it can't take. `moved`: a field is neither as he saw it nor
   as he wants it. */
function takeIdentity(s: SetupPart, change: IdentityChange | undefined, whatsapp: string): { setup: SetupPart; waits: IdentityPart; moved: boolean } {
  const { was, set } = change ?? { was: {}, set: {} };
  const ok = takes(set, whatsapp);
  const fields = Object.keys(set) as IdentityField[];
  const part = (good: boolean): IdentityPart => Object.fromEntries(fields.filter((x) => ok[x] === good).map((x) => [x, set[x]]));
  const setup = fields.some((x) => ok[x]) ? withIdentity(s, part(true)) : s;
  return { setup, waits: part(false), moved: fields.some((x) => !asSeen(s, was, x) && !(ok[x] && (s[x] ?? "") === (setup[x] ?? ""))) };
}

/* A draft as it is kept. Of the identity only what the setup does not have (`his`) is his; the rest, and what ties the draft
   to the setup, is the setup's as it is after the op. */
function bodyOf(sent: SentBody, s: SetupPart, his: IdentityPart, config?: StorefrontConfig): DraftBody {
  const base = shownIdentity(s);
  const phone = his.phone === undefined ? {} : { phone: shownMobile(his.phone) };
  return { ...(cleanBody({ ...sent, identity: null }) as DraftBody), ...(config ? { config } : {}), ...(Object.keys(his).length ? { identity: { ...base, ...his, ...phone, base } } : {}), setupWhatsapp: sent.setupWhatsapp ?? s.whatsapp ?? "" };
}

/* ---------------- the themes ---------------- */

/** Bastah's own design, which a store goes back to */
const FIRST_THEME: string = FREE_THEME_IDS[0];
const OWN_ID = /^mine-[a-z0-9]{4,26}$/;

const has = (t: ThemesValue, id: string, f: DesignAsk) => t.custom.some((c) => c.id === id) || (!id.startsWith("mine-") && f.known(id));
/* the theme a copy of his is made from: using the copy is using that theme */
const baseOf = (t: ThemesValue, id: string) => t.custom.find((c) => c.id === id)?.from ?? id;
/* made by himself (or a copy of a theme Bastah has no more): counted, and his to delete */
const ownMade = (c: CustomTheme, f: DesignAsk) => c.copyOf !== undefined || !c.from || !f.known(c.from);
/* the one copy "Customize" makes of a theme */
const copyFrom = (t: ThemesValue, id: string) => t.custom.find((c) => c.from === id && c.copyOf === undefined);
const notBought = (t: ThemesValue, id: string, f: DesignAsk): Not | null => {
  const theme = baseOf(t, id);
  return theme && !f.owns(theme) ? { no: "theme-not-bought", more: { theme } } : null;
};
const inUse = (t: ThemesValue, id: string | undefined, f: DesignAsk): ThemesValue => (id && has(t, id, f) ? { ...t, active: id } : t);
/* a theme of his own in use is the design he saved */
const withLook = (t: ThemesValue, id: string, look: ThemeLook): ThemesValue => ({ ...t, custom: t.custom.map((c) => (c.id === id ? { ...c, look } : c)) });
/* with a theme he has no more, the design is not the one in use's */
const wornLook = (t: ThemesValue, named: string | undefined, config: StorefrontConfig) => (named && named !== t.active ? t : withLook(t, t.active, lookOf(config)));
const cleanLook = (v: unknown): ThemeLook => {
  const l = sanitizeDesign(v) as Row;
  return Object.fromEntries(LOOK_PARTS.flatMap((p) => (l[p] === undefined ? [] : [[p, l[p]]]))) as ThemeLook;
};
const LOOK_NEEDS = ["theme", "nav", "texture", "sections", "cards", "footer"];
const LOOK_PARTS = [...LOOK_NEEDS, "cart", "productPage", "categoryPage", "header", "identity", "drawer"];
const isLook = (v: unknown) => isObj(v) && LOOK_NEEDS.every((p) => v[p] !== undefined) && LOOK_NEEDS.every((p) => (cleanLook(v) as Row)[p] !== undefined);
const isName = (v: unknown) => text(v) && !!v.trim() && v.trim().length <= NAME_MAX;
const isCopy = (v: unknown) => isObj(v) && hasExactly(v, ["id", "name", "look"]) && text(v.id) && OWN_ID.test(v.id) && isName(v.name) && isLook(v.look);
const isKept = (v: unknown) =>
  isObj(v) && hasExactly(v, ["v", "custom"]) && text(v.v) && Array.isArray(v.custom) && v.custom.length > 0 && v.custom.length <= KEPT_MOST &&
  v.custom.every((c) => isObj(c) && hasExactly(c, ["id", "look"], c.from === undefined ? ["copyOf"] : ["copyOf", "name", "from"]) && text(c.id) && OWN_ID.test(c.id) && isLook(c.look) && maybe(c, "copyOf", isName) && (c.from === undefined || (isName(c.name) && isThemeId(c.from) && !c.from.startsWith("mine-")))) &&
  v.custom.filter((c) => (c as Row).from !== undefined).length <= 1;
/* more designs than he can have changed at once */
const KEPT_MOST = 200;
/* his themes with the design he leaves kept. One that is not there any more, or is there already, was changed elsewhere. */
function keepIn(t: ThemesValue, kept: Kept | undefined, f: DesignAsk): ThemesValue | Not {
  let custom = t.custom;
  for (const k of kept?.custom ?? []) {
    const there = custom.find((c) => c.id === k.id);
    const place = k.copyOf === undefined ? {} : { copyOf: k.copyOf.trim() };
    if (k.name === undefined || k.from === undefined) {
      if (!there) return changed("themes");
      custom = custom.map((c) => (c === there ? { ...c, look: cleanLook(k.look), ...place } : c));
    } else if (there || !f.known(k.from)) return changed("themes");
    else custom = [...custom, newTheme(k.id, { name: k.name, look: k.look }, f.now, { from: k.from, ...place })];
  }
  return custom === t.custom ? t : { ...t, custom };
}
/* the versions an op that keeps the design he leaves goes by: his themes' too */
const keptSeen = (op: Row) => (isObj(op.kept) ? { themes: op.kept.v as string } : {});
const newTheme = (id: string, v: { name: string; look: unknown }, now: number, more: Pick<CustomTheme, "from" | "copyOf">): CustomTheme => ({ id, name: v.name.trim(), at: now, look: cleanLook(v.look), ...more });

/* ---------------- the pages ---------------- */

const LANGS = ["en", "ar"] as const;
const BY_LANG = ["title", "content", "rich"];
const ALONE = ["type", "published", "footer", "sections", "legal", "auto", "pol", "address"];
/* the most pages a list is read with (safeDesign.ts sanitizePages) */
const PAGES_MOST = 200;

/* what goes together: each part by its paths */
const PARTS: string[][][] = [...LANGS.flatMap((l) => [[["title", l]], [["content", l], ["rich", l]]]), ...ALONE.map((k) => [[k]])];
const at = (o: Row, [k, l]: string[]): unknown => (l === undefined ? o[k] : isObj(o[k]) ? o[k][l] : undefined);
const put = (o: Row, [k, l]: string[], v: unknown) => void (o[k] = l === undefined ? v : { ...(isObj(o[k]) ? o[k] : {}), [l]: v });
const named = (o: Row): string[][] => Object.keys(o).flatMap((k) => (BY_LANG.includes(k) && isObj(o[k]) ? Object.keys(o[k]).map((l) => [k, l]) : [[k]]));

/** What he changed in a page: only the parts that differ, both ways, or null */
export function pageDiff(was: InfoPage, now: InfoPage): PageDiff | null {
  const [w, n] = [was as unknown as Row, now as unknown as Row];
  const diff: PageDiff = { was: {}, set: {} };
  for (const path of PARTS.filter((part) => part.some((x) => !same(at(w, x), at(n, x)))).flat()) {
    put(diff.was, path, at(w, path) ?? null);
    put(diff.set, path, at(n, path) ?? null);
  }
  return Object.keys(diff.set).length ? diff : null;
}

/* the same parts both ways, each whole */
function isPageDiff(was: unknown, set: unknown): boolean {
  if (!isObj(was) || !isObj(set)) return false;
  const [w, s] = [was, set].map((o) => named(o).map(String).sort());
  const whole = PARTS.filter((part) => part.some((x) => s.includes(String(x)))).flat().map(String).sort();
  return s.length > 0 && same(w, s) && same(s, whole);
}

/** The page with his changes: the same one when there is nothing left to do. A part neither as he saw it nor as he wants
    it was changed elsewhere. */
export function putPageDiff(page: InfoPage, { was, set }: PageDiff): InfoPage | "changed" | "invalid" {
  const now = page as unknown as Row;
  const wanted: Row = { ...now };
  for (const x of named(set)) put(wanted, x, at(set, x));
  const next = cleanPages([wanted])[0] as InfoPage | undefined;
  if (!next || (set.address && next.address !== set.address)) return "invalid";
  const left = PARTS.filter((part) => part.some((x) => at(set, x) !== undefined && !same(at(now, x), at(next as unknown as Row, x))));
  if (!left.length) return page;
  if (left.some((part) => part.some((x) => !same(at(now, x), at(was, x))))) return "changed";
  const { was: _was, ...rest } = next;
  const olds = keptOldAddresses(page.address, next.address ?? "", page.was);
  return olds.length ? { ...rest, was: olds } : rest;
}

/* a new page: its time is the server's, one of Bastah's policies keeps the starting one's */
function newPage(id: number, value: Row, now: number): InfoPage | null {
  const legal = legalOf({ id: 0, type: 0, created: 0, legal: value.legal });
  const start = legal && legalStarter(legal);
  const { was: _was, ...v } = value;
  const page = cleanPages([{ ...v, id, created: start && start.id === id ? start.created : now }])[0] as InfoPage | undefined;
  return page && (!value.address || page.address === value.address) ? page : null;
}
const unmade = ({ created: _created, was: _was, ...page }: InfoPage) => page;

const listNow = (now: DesignValues, f: DesignAsk) => (now.pages.saved ? now.pages.list : f.starting ?? now.pages.list);
/* the list as it is kept, or why it can't be: too many, or an address of these pages that another one has */
function pagesKept(list: InfoPage[], ids: readonly number[]): Partial<DesignValues> | Not {
  if (list.length > PAGES_MOST) return { no: "limit" };
  const taken = list.find((p) => ids.includes(p.id) && p.address && pageAddressProblem(p.address, list, p.id));
  return taken ? { no: "address", id: String(taken.id) } : { pages: { list: cleanPages(list), saved: true } };
}

/* his page changes from the designer on the pages saved now. One he changed that was deleted since is changed elsewhere:
   his words are never lost without a word. */
function withHisPages(now: DesignValues, c: PageChanges | undefined, f: DesignAsk): Partial<DesignValues> | Not {
  if (!c) return {};
  const { put: his, gone, was = [] } = keptPageChanges({ pageChanges: c }, []) as PageChanges;
  const from = new Map(was.map((p) => [p.id, p]));
  const list = listNow(now, f);
  let out = list.filter((p) => !gone.includes(p.id));
  const made: InfoPage[] = [];
  for (const p of his) {
    const saw = from.get(p.id);
    const there = out.find((x) => x.id === p.id);
    if (!saw) {
      const page = newPage(p.id, p as unknown as Row, f.now);
      if (!page) return invalid;
      if (!there) made.push(page);
      else if (!same(unmade(there), unmade(page))) return changed("pages");
    } else {
      const diff = pageDiff(saw, p);
      if (!there) {
        if (diff && !gone.includes(p.id)) return changed("pages");
        continue;
      }
      const next = diff ? putPageDiff(there, diff) : there;
      if (typeof next === "string") return next === "changed" ? changed("pages") : invalid;
      if (next !== there) out = out.map((x) => (x === there ? next : x));
    }
  }
  out = [...made, ...out];
  return same(out, list) ? {} : pagesKept(out, his.map((p) => p.id));
}
const isPageChanges = (v: unknown) => isObj(v) && hasExactly(v, ["put", "gone"], ["was"]) && [v.put, v.gone, v.was ?? []].every(Array.isArray);

/* ---------------- each op ---------------- */

const maybe = (v: Row, part: string, ok: (x: unknown) => boolean) => !Object.hasOwn(v, part) || ok(v[part]);
const isOwnTheme = (v: Row) => isThemeId(v.id);
const isPageId = (v: unknown) => text(v) && /^[1-9]\d{0,11}$/.test(v) && !themePage(Number(v));
const isIds = (v: unknown): v is number[] => Array.isArray(v) && v.every((x) => Number.isInteger(x)) && new Set(v).size === v.length;
const isBody = (v: unknown) =>
  isObj(v) && hasExactly(v, ["config"], ["identity", "theme", "pages", "setupWhatsapp"]) && isObj(v.config) && maybe(v, "setupWhatsapp", text) && maybe(v, "identity", isIdentityChange) && maybe(v, "theme", isThemeId) && maybe(v, "pages", isPageChanges);
const isIdentityChange = (v: unknown) => {
  if (!isObj(v) || !hasExactly(v, ["was", "set"]) || !isObj(v.was) || !isObj(v.set)) return false;
  const [was, set] = [v.was, v.set];
  const fields = Object.keys(set);
  return fields.length > 0 && hasExactly(was, fields) && fields.every((x) => IDENTITY_FIELDS.includes(x as IdentityField) && text(set[x]) && (text(was[x]) || was[x] === null));
};

type Of<K extends DesignOp["kind"], O extends string> = Extract<DesignOp, { kind: K; op: O }>;
const rule = <T>(r: Omit<Rule, "run"> & { run: (now: DesignValues, op: T, f: Doing) => Partial<DesignValues> | Not }) => r as unknown as Rule;
const THEMED = () => ["design", "draft", "themes"] as const;
const PAGED = () => ["pages"] as const;

const RULES: Readonly<Record<DesignOp["kind"], Readonly<Record<string, Rule>>>> = {
  design: {
    publish: rule<Of<"design", "publish">>({
      read: (v) => hasExactly(v, ["op", "kind", "id", "v", "config"], ["identity", "pages", "theme", "setupWhatsapp", "kept"]) && v.id === "main" && text(v.v) && isObj(v.config) && maybe(v, "setupWhatsapp", text) && maybe(v, "identity", isIdentityChange) && maybe(v, "pages", isPageChanges) && maybe(v, "theme", isThemeId) && maybe(v, "kept", isKept),
      needs: (op) => ["design", "draft", "themes", "setup", "pause", ...(op.pages ? (["pages"] as const) : [])],
      seen: (op, live) => ({ ...designSeen(op, live), ...keptSeen(op) }),
      run(now, op, f) {
        const config = f.fit(designFrom(op.config));
        const mine = keepIn(now.themes, op.kept, f);
        if ("no" in mine) return mine;
        /* a theme he has no more changes nothing: the one in use stays */
        const themes = inUse(mine, op.theme, f);
        const no = notBought(themes, themes.active, f);
        if (no) return no;
        const pages = withHisPages(now, op.pages, f);
        if ("no" in pages) return pages;
        const whatsapp = savedPhone(config.footer.whatsapp ?? "");
        const { setup, waits, moved } = takeIdentity(now.setup, op.identity, whatsapp);
        if (Object.keys(waits).length) return invalid;
        if (moved || whatsappMoved(now.setup, op.setupWhatsapp, whatsapp)) return changed("setup");
        return {
          design: { config },
          themes: wornLook(themes, op.theme, config),
          ...pages,
          /* the footer's WhatsApp is the store's; the design is the setup's last step */
          setup: { ...setup, whatsapp, done: Array.from({ length: SETUP_STEPS }, (_, i) => i === SETUP_STEPS - 1 || now.setup.done[i] === true) },
          draft: { kept: null, work: null, language: null },
          ...(!isLive(now, f) && !now.pause.on && !f.opens ? { pause: { on: true, ready: true } } : {}),
        };
      },
    }),
    language: rule<Of<"design", "language">>({
      read: (v) => hasExactly(v, ["op", "kind", "id", "was", "set"]) && v.id === "main" && isLanguage(v.was) && isLanguage(v.set),
      needs: () => ["design", "draft"],
      run({ design, draft }, { was, set }) {
        const is = storeDesignLanguage(design.config ?? undefined, draft);
        if (is !== set && is !== was) return changed(design.config ? "design" : "draft");
        const body = (b: DraftBody | null) => b && { ...b, config: inLanguage(b.config, set) };
        /* his unsaved work too, or its Save would put the old one back */
        const work = body(draft.work);
        if (design.config) return { design: { config: inLanguage(design.config, set) }, draft: { ...draft, work } };
        return { draft: draft.kept ? { ...draft, kept: body(draft.kept), work } : { ...draft, work, language: set } };
      },
    }),
    whatsapp: rule<Of<"design", "whatsapp">>({
      read: (v) => hasExactly(v, ["op", "kind", "id"]) && v.id === "main",
      needs: () => ["design", "setup"],
      run({ design: { config }, setup }) {
        const whatsapp = setup.whatsapp ?? "";
        if (!config || savedPhone(config.footer.whatsapp ?? "") === whatsapp) return {};
        return { design: { config: { ...config, footer: { ...config.footer, whatsapp: whatsapp ? `+962 ${shownMobile(whatsapp)}` : "" } } } };
      },
    }),
  },
  draft: {
    keep: rule<Of<"draft", "keep">>({
      read: (v) => hasExactly(v, ["op", "kind", "id", "v", "body"], ["pages", "theme", "trying", "kept"]) && v.id === "kept" && text(v.v) && isBody(v.body) && maybe(v, "pages", isPageChanges) && maybe(v, "theme", isThemeId) && maybe(v, "trying", (x) => x === true) && maybe(v, "kept", isKept),
      needs: (op) => ["design", "draft", "themes", "setup", ...(op.pages ? (["pages"] as const) : [])],
      seen: (op) => ({ draft: op.v as string, ...keptSeen(op) }),
      run(now, op, f) {
        if (isLive(now, f)) return { no: "live" };
        const mine = keepIn(now.themes, op.kept, f);
        if ("no" in mine) return mine;
        const themes = inUse(mine, op.theme, f);
        const no = op.theme ? notBought(themes, themes.active, f) : null;
        if (no) return no;
        const pages = withHisPages(now, op.pages, f);
        if ("no" in pages) return pages;
        const config = f.fit(designFrom(op.body.config), true);
        /* what the setup can't take waits in the draft */
        const { setup, waits, moved } = takeIdentity(now.setup, op.body.identity, now.setup.whatsapp ?? "");
        if (moved || whatsappMoved(now.setup, op.body.setupWhatsapp, savedPhone(config.footer.whatsapp ?? ""))) return changed("setup");
        return { draft: { kept: bodyOf(op.body, setup, waits, config), work: null, language: null }, setup, themes: op.trying ? themes : wornLook(themes, op.theme, config), ...pages };
      },
    }),
    work: rule<Of<"draft", "work">>({
      read: (v) => hasExactly(v, ["op", "kind", "id", "v", "on", "body"]) && v.id === "work" && text(v.v) && text(v.on) && isBody(v.body),
      needs: () => ["design", "draft", "setup"],
      seen: (op) => ({ draft: op.v as string }),
      run({ draft, setup }, op, f) {
        /* a field the setup got another value for since is the setup's */
        const { was, set } = op.body.identity ?? { was: {}, set: {} };
        const his = Object.fromEntries(Object.entries(set).filter(([x]) => asSeen(setup, was, x as IdentityField)));
        const next = { ...draft, work: bodyOf(op.body, setup, his) };
        if (f.v && op.on !== f.v.design && !same(next, draft)) return changed("design");
        return { draft: next };
      },
    }),
    drop: rule<Of<"draft", "drop">>({
      read: (v) => hasExactly(v, ["op", "kind", "id"]) && v.id === "work",
      needs: () => ["draft"],
      run: (now) => ({ draft: { ...now.draft, work: null } }),
    }),
  },
  themes: {
    use: rule<Of<"themes", "use">>({
      read: (v) => hasExactly(v, ["op", "kind", "id", "v", "config"], ["kept"]) && isOwnTheme(v) && text(v.v) && isObj(v.config) && maybe(v, "kept", isKept),
      needs: THEMED,
      seen: (op, live) => ({ ...designSeen(op, live), ...keptSeen(op) }),
      run(now, op, f) {
        const mine = keepIn(now.themes, op.kept, f);
        if ("no" in mine) return mine;
        /* (what he changed in a theme, put on again: the copy just kept) */
        if (!has(mine, op.id, f)) return changed("themes");
        return notBought(mine, op.id, f) ?? { themes: { ...mine, active: op.id }, ...putOn(now, designFrom(op.config), f) };
      },
    }),
    customize: rule<Of<"themes", "customize">>({
      read: (v) => hasExactly(v, ["op", "kind", "id", "v", "copy", "config"], ["kept"]) && maybe(v, "kept", isKept) && isOwnTheme(v) && !(v.id as string).startsWith("mine-") && text(v.v) && isCopy(v.copy) && isObj(v.config),
      needs: THEMED,
      seen: (op, live) => ({ ...designSeen(op, live), ...keptSeen(op) }),
      run(now, op, f) {
        if (!f.known(op.id)) return changed("themes");
        const no = notBought(now.themes, op.id, f);
        if (no) return no;
        const his = keepIn(now.themes, op.kept, f);
        if ("no" in his) return his;
        const mine = copyFrom(his, op.id);
        if (!mine && his.custom.some((c) => c.id === op.copy.id)) return changed("themes");
        const custom = mine ? his.custom : [...his.custom, newTheme(op.copy.id, op.copy, f.now, { from: op.id })];
        return { themes: { ...now.themes, custom, active: mine?.id ?? op.copy.id }, ...putOn(now, designFrom(op.config), f) };
      },
    }),
    add: rule<Of<"themes", "add">>({
      /* (`from` alone is the one copy "Customize" makes: that is another op) */
      read: (v) => hasExactly(v, ["op", "kind", "id", "name", "look"], v.copyOf === undefined ? [] : ["from", "copyOf"]) && text(v.id) && OWN_ID.test(v.id) && isName(v.name) && isLook(v.look) && maybe(v, "from", (x) => isThemeId(x) && !x.startsWith("mine-")) && maybe(v, "copyOf", isName),
      needs: () => ["themes"],
      run({ themes }, op, f) {
        const made = newTheme(op.id, op, f.now, { ...(op.from ? { from: op.from } : {}), ...(op.copyOf ? { copyOf: op.copyOf.trim() } : {}) });
        made.look = f.plain(made.look);
        const there = themes.custom.find((c) => c.id === op.id);
        if (there) return same({ ...there, at: 0 }, { ...made, at: 0 }) ? {} : changed("themes");
        if (themes.custom.filter((c) => ownMade(c, f)).length >= MAX_SAVED) return { no: "limit" };
        return { themes: { ...themes, custom: [...themes.custom, made] } };
      },
    }),
    rename: rule<Of<"themes", "rename">>({
      read: (v) => hasExactly(v, ["op", "kind", "id", "was", "set"]) && isOwnTheme(v) && text(v.was) && text(v.set) && v.set.trim().length <= NAME_MAX,
      needs: () => ["themes"],
      run({ themes }, op, f) {
        const mine = themes.custom.find((c) => c.id === op.id);
        if (!mine && !has(themes, op.id, f)) return changed("themes");
        const name = op.set.trim();
        const is = mine ? mine.name : themes.names[op.id] ?? "";
        /* one of his own always has a name; an empty one gives a theme of Bastah its own back */
        if (is === name || (mine && !name)) return {};
        if (is !== op.was) return changed("themes");
        if (mine) return { themes: { ...themes, custom: themes.custom.map((c) => (c === mine ? { ...c, name } : c)) } };
        const { [op.id]: _own, ...names } = themes.names;
        return { themes: { ...themes, names: name ? { ...names, [op.id]: name } : names } };
      },
    }),
    reset: rule<Of<"themes", "reset">>({
      read: (v) => hasExactly(v, ["op", "kind", "id", "v", "look"], ["config"]) && isOwnTheme(v) && text(v.v) && isLook(v.look) && maybe(v, "config", isObj),
      needs: THEMED,
      seen: designSeen,
      run(now, op, f) {
        const mine = now.themes.custom.find((c) => c.id === op.id);
        /* put in use, or taken out of it, since he saw it */
        if (!mine || (now.themes.active === op.id) !== !!op.config) return changed("themes");
        if (!mine.from) return invalid;
        return (op.config && notBought(now.themes, op.id, f)) || { themes: withLook(now.themes, op.id, cleanLook(op.look)), ...(op.config ? putOn(now, designFrom(op.config), f) : {}) };
      },
    }),
    remove: rule<Of<"themes", "remove">>({
      read: (v) => hasExactly(v, ["op", "kind", "id", "v"], ["config"]) && isOwnTheme(v) && text(v.v) && maybe(v, "config", isObj),
      needs: THEMED,
      seen: designSeen,
      run(now, op, f) {
        const mine = now.themes.custom.find((c) => c.id === op.id);
        if (!mine) return {};
        if (!ownMade(mine, f)) return invalid;
        const used = now.themes.active === op.id;
        if (used !== !!op.config) return changed("themes");
        const custom = now.themes.custom.filter((c) => c !== mine);
        return { themes: { ...now.themes, custom, ...(used ? { active: FIRST_THEME } : {}) }, ...(op.config ? putOn(now, designFrom(op.config), f) : {}) };
      },
    }),
    leave: rule<Of<"themes", "leave">>({
      read: (v) => hasExactly(v, ["op", "kind", "id", "v", "config"], ["copy"]) && isOwnTheme(v) && !(v.id as string).startsWith("mine-") && text(v.v) && isObj(v.config) && maybe(v, "copy", isCopy),
      needs: THEMED,
      seen: designSeen,
      run(now, op, f) {
        const { themes } = now;
        if (baseOf(themes, themes.active) !== op.id) return {};
        if (f.owns(op.id)) return changed("themes");
        const lost = themes.active === op.id && !copyFrom(themes, op.id);
        /* his design is never lost: without the copy to keep it in, the theme stays */
        if (lost && (!op.copy || themes.custom.some((c) => c.id === op.copy?.id))) return changed("themes");
        const custom = lost && op.copy ? [...themes.custom, newTheme(op.copy.id, op.copy, f.now, { from: op.id })] : themes.custom;
        return { themes: { ...themes, custom, active: FIRST_THEME }, ...putOn(now, designFrom(op.config), f) };
      },
    }),
    putBack: rule<Of<"themes", "putBack">>({
      read: (v) => {
        const parts = isObj(v.to) ? Object.keys(v.to) : [];
        if (!hasExactly(v, ["op", "kind", "id", "v", "to"]) || v.id !== "undo" || !isObj(v.v) || !isObj(v.to) || !hasExactly(v.to, ["themes"], ["design", "draft"]) || !hasExactly(v.v, parts)) return false;
        /* a store is never taken back to one with no design */
        return parts.every((p) => text((v.v as Row)[p]) && isObj((v.to as Row)[p])) && (!v.to.design || !!designRule.read(v.to.design).config);
      },
      needs: THEMED,
      seen: (op) => op.v as Partial<Record<Seen, string>>,
      run(now, op, f) {
        const themes = { ...cleanThemes(op.to.themes), owned: now.themes.owned };
        /* only what it puts on is asked about: the theme in use, and how many he has, may be that way already */
        const other = themes.active !== now.themes.active;
        if (other && themes.active && !has(themes, themes.active, f)) return changed("themes");
        const no = other || op.to.design || op.to.draft ? notBought(themes, themes.active, f) : null;
        if (no) return no;
        /* (the customized copy of a theme Bastah has no more is his to delete, but was never one he added) */
        const added = (t: ThemesValue) => t.custom.filter((c) => c.copyOf !== undefined || !c.from || copyFrom(t, c.from) !== c).length;
        if (added(themes) > Math.max(MAX_SAVED, added(now.themes))) return { no: "limit" };
        const design = op.to.design && designRule.read(op.to.design).config;
        const draft = op.to.draft && draftRule.read(op.to.draft);
        /* only a Save publishes a store, and a live one has no kept draft */
        if (design && !isLive(now, f)) return changed("design");
        if (draft?.kept && isLive(now, f)) return changed("design");
        return { themes, ...(design ? { design: { config: f.fit(design) } } : {}), ...(draft ? { draft: { ...draft, kept: draft.kept && { ...draft.kept, config: f.fit(draft.kept.config, true) } } } : {}) };
      },
    }),
  },
  pages: {
    add: rule<Of<"pages", "add">>({
      read: (v) => hasExactly(v, ["op", "kind", "id", "value"]) && isPageId(v.id) && isObj(v.value) && hasExactly(v.value, ["title", "content"], ["rich", ...ALONE]) && maybe(v.value, "address", (x) => isPageAddress(x)),
      needs: PAGED,
      run(now, op, f) {
        const page = newPage(Number(op.id), op.value as Row, f.now);
        if (!page) return invalid;
        const list = listNow(now, f);
        const there = list.find((p) => p.id === page.id);
        if (there) return same(unmade(there), unmade(page)) ? {} : changed("pages");
        return pagesKept([page, ...list], [page.id]);
      },
    }),
    set: rule<Of<"pages", "set">>({
      read: (v) => hasExactly(v, ["op", "kind", "id", "was", "set"]) && isPageId(v.id) && isPageDiff(v.was, v.set),
      needs: PAGED,
      run(now, op, f) {
        const list = listNow(now, f);
        const there = list.find((p) => String(p.id) === op.id);
        const next = there ? putPageDiff(there, op) : "changed";
        if (typeof next === "string") return next === "changed" ? changed("pages") : invalid;
        return next === there ? {} : pagesKept(list.map((p) => (p === there ? next : p)), [next.id]);
      },
    }),
    remove: rule<Of<"pages", "remove">>({
      read: (v) => hasExactly(v, ["op", "kind", "id"]) && isPageId(v.id),
      needs: PAGED,
      run(now, op, f) {
        const list = listNow(now, f);
        const left = list.filter((p) => String(p.id) !== op.id);
        return left.length === list.length ? {} : { pages: { list: left, saved: true } };
      },
    }),
    order: rule<Of<"pages", "order">>({
      read: (v) => hasExactly(v, ["op", "kind", "id", "was", "set"]) && v.id === "order" && isIds(v.was) && isIds(v.set) && same([...v.was].sort((a, b) => a - b), [...v.set].sort((a, b) => a - b)),
      needs: PAGED,
      run(now, { was, set }, f) {
        const list = listNow(now, f);
        const there = (ids: number[]) => ids.filter((id) => list.some((p) => p.id === id));
        const is = list.filter((p) => was.includes(p.id)).map((p) => p.id);
        if (same(is, there(set))) return {};
        if (!same(is, there(was))) return changed("pages");
        /* his own pages take each other's places: a policy keeps its own, a page added since goes first */
        const own = (p: InfoPage) => was.includes(p.id) || (!legalOf(p) && !p.pol);
        const added = list.filter((p) => own(p) && !was.includes(p.id)).map((p) => p.id);
        const turn = [...added, ...there(set)].map((id) => list.find((p) => p.id === id) as InfoPage).values();
        return { pages: { list: list.map((p) => (own(p) ? (turn.next().value as InfoPage) : p)), saved: true } };
      },
    }),
  },
};

const ruleOf = (op: Row): Rule | null => {
  const ops = text(op.kind) && Object.hasOwn(RULES, op.kind) ? RULES[op.kind as DesignOp["kind"]] : null;
  return ops && text(op.op) && Object.hasOwn(ops, op.op) ? ops[op.op] : null;
};

/** An op as it was sent, exactly its parts, or null */
export function readDesignOp(v: unknown): DesignOp | null {
  return isObj(v) && ruleOf(v)?.read(v) ? (v as unknown as DesignOp) : null;
}

/** The op done on the values as they are now: what it changes, or why it is not done (then nothing is) */
export function runDesignOp(now: DesignValues, op: DesignOp, ask: DesignAsk): Ran | Not {
  const r = ruleOf(op as unknown as Row);
  if (!r) return invalid;
  let fixed: Row | undefined;
  const put = <T extends object>(sent: T, kept: T): T => {
    for (const k of Object.keys(kept)) if (!same((sent as Row)[k], (kept as Row)[k])) fixed = { ...fixed, [k]: (kept as Row)[k] };
    return kept;
  };
  const plain = <T extends object>(design: T): T => (ask.fixed ? { ...design, ...ask.fixed } : put(design, stripPaidLooks(design, ask.owns)));
  const fit = (config: StorefrontConfig, draft?: true) => {
    const kept = plain(config);
    return draft || ask.fixed || !ask.right ? kept : put(kept, ask.right(kept, now.design.config));
  };
  const done = r.run(now, op as never, { ...ask, plain, fit });
  if ("no" in done) return done as Not;
  const next = Object.fromEntries(Object.entries(done).filter(([k, v]) => !same(v, now[k as keyof DesignValues]))) as Partial<DesignValues>;
  const saw = ask.v ? r.seen?.(op as unknown as Row, isLive(now, ask)) ?? {} : {};
  const moved = (Object.keys(saw) as Seen[]).filter((k) => next[k] && saw[k] !== ask.v?.[k]);
  if (moved.length) return { no: "changed", more: { kinds: moved } };
  return { next, ...(fixed && Object.keys(next).length ? { fixed: JSON.stringify(fixed).length > FIXED_MOST ? null : fixed } : {}) };
}

/* ---------------- for the tables of ops.ts and categoryNames.ts, and for the pages ---------------- */

/* the values an op works on, as `Held` gives them once the kinds are in its tables */
type DesignHeld = Pick<Held, "text"> & { value: (kind: keyof DesignValues) => Promise<never>; setValue: (kind: keyof DesignValues, v: unknown) => void };
const VERSIONED: Readonly<Record<Seen, string>> = { design: designRule.key, draft: draftRule.key, themes: themesRule.key };

const opRule = (r: Rule): OpRule => ({
  read: (v) => (r.read(v) ? (v as Op) : null),
  async run(at: Held, op: Row, ctx): Promise<Did | Not | undefined> {
    const held = at as unknown as DesignHeld;
    const facts = (ctx.facts as { design?: DesignFacts }).design;
    if (!facts) throw new Error("a design op without its facts");
    const now: Partial<DesignValues> = {};
    const v: Partial<Record<Seen, string>> = {};
    for (const k of r.needs(op)) {
      now[k] = await held.value(k);
      if (!r.seen || !Object.hasOwn(VERSIONED, k)) continue;
      const saved = await held.text(VERSIONED[k as Seen]);
      v[k as Seen] = saved === null ? "" : (facts.version ?? String)(saved);
    }
    const done = runDesignOp(now as DesignValues, op as unknown as DesignOp, { ...facts, now: ctx.now, v });
    if ("no" in done) return done;
    for (const [k, value] of Object.entries(done.next)) held.setValue(k as keyof DesignValues, value);
    return done.fixed === undefined ? undefined : { data: { fixed: done.fixed } };
  },
});
const opsOf = (kind: DesignOp["kind"]) => Object.fromEntries(Object.entries(RULES[kind]).map(([name, r]) => [name, opRule(r)]));
export const designOps = opsOf("design");
export const draftOps = opsOf("draft");
export const themesOps = opsOf("themes");
export const pagesOps = opsOf("pages");

/** What his op made of the values this page has, once it is kept (`mine` of memory.ts send): the answer says only what the
    server put right. Nothing when the page lacks a value the op goes by: it is read again. */
export function designMine(op: DesignOp): (had: Partial<DesignValues>, r: { now: number; data: Row }) => Partial<Kinds> {
  return (had, { now, data }) => {
    /* that one goes by the setup as the change beside it left it */
    if (op.op === "whatsapp" || data.fixed === null || !ruleOf(op as unknown as Row)?.needs(op as unknown as Row).every((k) => had[k])) return {};
    /* it was kept, so its themes are there and his; the one that `leave` takes off is not */
    const done = runDesignOp(had as DesignValues, op, { known: () => true, owns: () => op.op !== "leave", now, fixed: isObj(data.fixed) ? data.fixed : {} });
    if ("no" in done) return {};
    /* only the server knows whether the first design leaves the store closed */
    const { pause: _pause, ...mine } = done.next;
    return mine as Partial<Kinds>;
  };
}

/** The Undo of a change of the themes: the values as he saw them before it (`saw`), over the versions it left (`left`, only
    of the values it changed) */
export function putBackOp(saw: Pick<DesignValues, "design" | "draft" | "themes">, left: { themes: string; design?: string; draft?: string }): DesignOp {
  const to = Object.fromEntries((Object.keys(left) as Seen[]).map((k) => [k, saw[k]])) as { themes: ThemesValue };
  return { op: "putBack", kind: "themes", id: "undo", v: left, to };
}

/** A background only this browser has ("bg-..."): the server refuses an op that names one, its file goes first */
export const holdsBrowserFile = (op: object): boolean => /"media":"bg-[a-z0-9]+"/i.test(JSON.stringify(op));

/** The categories he renamed or deleted, followed everywhere a design names them: his unsaved work, pages and themes too */
export const designHolders = (["design", "draft", "pages", "themes"] as const).map((kind) => ({
  kind,
  async rename(at: Held, renames: CategoryRenames): Promise<void> {
    const held = at as unknown as DesignHeld;
    const is: unknown = await held.value(kind);
    const next = designWithCategoryRenames(is, renames);
    if (next !== is) held.setValue(kind, next);
  },
}));
