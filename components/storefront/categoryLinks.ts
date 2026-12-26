import { linkKeys, shopTarget, type SectionConfig, type StorefrontConfig } from "./config";
import { listShowsAll, matchCategory, renamedCategories, renamedCategory, type CategoryItem, type CategoryRenames } from "./categories";

/* «القائمة الكبيرة والروابط للتصنيفات» / "Mega menu and category links" (owner, 16 Dec 2026).

   - A link can lead to a category of the store: it is kept as "cat:<the category's name>" (any link of the design: the
     header, the bar above it, the menu, the footer, the buttons of the page). The store opens that category's own page
     (its address: ?category=<name>, StorefrontTheme), a real link a visitor can share. A category he renamed or removed
     since: the link shows all the products instead (the products part of the home page), and the designer marks it.
   - A header link can be a dropdown (config.ts NavMenu): a full-width panel under the header on a computer, a group that
     opens in place on a phone (components/storefront/MegaMenu.tsx).

   Diwan's mega_menu switch (components/diwan/platformSettings.ts) off: the designer hides both, and the store draws every
   such link as a plain one (withoutMegaMenu below: on the server for the public store, server/publicStore.ts, and in the
   browser for his own preview). Nothing saved is changed, so turning it back on brings them back.
   Plain TypeScript, read by the server and the browser alike. */

const CATEGORY_LINK = "cat:";
/** The longest category name a link keeps (the store's address reads at most this much: StorefrontTheme viewInAddress) */
export const CATEGORY_LINK_MAX = 120;

/** The link that leads to a category */
export const categoryLink = (name: string) => `${CATEGORY_LINK}${name.trim().slice(0, CATEGORY_LINK_MAX)}`;

/** The category a link names ("cat:Women" → "Women"), or null when it is not a category link */
export function categoryOfLink(link: string | null | undefined): string | null {
  const l = (link ?? "").trim();
  if (!l.toLowerCase().startsWith(CATEGORY_LINK)) return null;
  const name = l.slice(CATEGORY_LINK.length).trim();
  return name ? name : null;
}

/* A link to one product of the store (owner 16 Dec 2026, missing-features #1 / menu test #8): kept as "product:<its id>"
   (any link of the design, like a category). The store opens that product's own page; a product he deleted since (or
   hid from customers) shows all the products instead, and the designer marks it. Not tied to Diwan's mega_menu switch:
   a product page is a plain page of every store. */
const PRODUCT_LINK = "product:";
/** The link that leads to a product */
export const productLink = (id: number) => `${PRODUCT_LINK}${id}`;
/** The product a link names ("product:12" → 12), or null when it is not a product link */
export function productOfLink(link: string | null | undefined): number | null {
  const m = /^product:(\d{1,12})$/i.exec((link ?? "").trim());
  return m ? Number(m[1]) : null;
}

/** Whether a link is a phone number the store calls (tel:): "0791234567", "079-123-4567", "+962 79 123 4567", with 7 or more
    digits. The store reads it so (StorefrontTheme resolveLink), so the designer never takes one for a part of the page. */
export const isPhoneLink = (link: string | null | undefined): boolean => {
  const l = (link ?? "").trim();
  return /^\+?[\d\s\-().]+$/.test(l) && l.replace(/\D/g, "").length >= 7;
};

/** THE one rule for a link to a block of the home page, read by every list of links customers see (the header, the side
    menu with its own links, the footer: StorefrontTheme partShows) and by the designer's notes beside those links
    (linkForms.tsx useLinkUnseen), so they can never say different things again. Such a link shows unless the block is one
    customers don't see (`partHidden`: switched off, nothing in it, or drawn only at the other screen size) AND its words
    name none of the store's categories: a link whose words name one ("Women" to the products) opens that category's
    own page instead (sectionBase.tsx nameOpensCategory, StorefrontTheme linkCategory), so customers do see it. Any other
    link (a page, a category, a product, a web address) is not about a block: `partHidden` says no for it. */
export function partLinkShows(link: string | null | undefined, labels: (string | undefined)[], partHidden: (id: string) => boolean, categories: string[], list: CategoryItem[] | undefined): boolean {
  const l = (link ?? "").trim();
  if (!l || !partHidden(l)) return true;
  return labels.some((x) => !!matchCategory(x, categories, list));
}

/** The design as the store draws it with Diwan's switch off: every dropdown is a plain link again (to its "View all"
    place, or the products), and every link to a category leads to the products instead. Unchanged (the same object)
    when it has neither. */
export function withoutMegaMenu<T extends Partial<StorefrontConfig>>(cfg: T): T {
  const shop = cfg.sections ? shopTarget(cfg as StorefrontConfig) : "";
  let changed = false;
  const fix = (link: unknown): unknown => {
    if (typeof link !== "string" || categoryOfLink(link) === null) return link;
    changed = true;
    return shop;
  };
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== "object") return v;
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) out[k] = linkKeys.includes(k) ? fix(x) : walk(x);
    return out;
  };
  const next: T = { ...cfg };
  if (cfg.nav?.links) {
    next.nav = {
      ...cfg.nav,
      links: cfg.nav.links.map((l) => {
        if (!l.menu) return categoryOfLink(l.to) !== null ? { ...l, to: (fix(l.to) as string) || undefined } : l;
        changed = true;
        const { menu, ...rest } = l;
        void menu;
        const to = categoryOfLink(rest.to) !== null ? shop : rest.to?.trim() || shop;
        return { ...rest, ...(to ? { to } : {}) };
      }),
    };
  }
  if (cfg.drawer) next.drawer = walk(cfg.drawer) as T["drawer"];
  if (cfg.footer) next.footer = walk(cfg.footer) as T["footer"];
  if (cfg.announcement) next.announcement = walk(cfg.announcement) as T["announcement"];
  if (cfg.sections) next.sections = walk(cfg.sections) as SectionConfig[];
  /* the blocks of his other pages (a product page, a category page) */
  if (cfg.pageBlocks) next.pageBlocks = walk(cfg.pageBlocks) as T["pageBlocks"];
  return changed ? next : cfg;
}

/** The design (or the designer's draft of it) once his categories window renamed or deleted categories (`r`:
    categories.ts categoryRenames): every place that keeps a category by its words takes its new name, wherever it is
    (the header and its dropdowns, the bar, the side menu, the footer, the home page's blocks and his other pages'):
    a link to it ("cat:<name>": the header, a dropdown's links and cards, the chips, any button) and its words when they
    are the category's name, a product block's and
    its tabs' categories, the categories a dropdown leaves out (hide) and the ones the side menu leaves out (hidden).
    A deleted category leaves the lists it was in; a link to it stays (the store shows all the products there, the
    designer marks it, and his categories window warned him first). Any other key is left as it is; the same object
    when nothing changed. Plain data in and out: the design as saved, not filled with the defaults. */
export function designWithCategoryRenames<T>(cfg: T, r: CategoryRenames): T {
  if (!r.size) return cfg;
  let changed = false;
  const names = (v: unknown): unknown => {
    if (!Array.isArray(v) || !v.every((x) => typeof x === "string")) return v;
    const next = renamedCategories(v as string[], r);
    if (next !== v) changed = true;
    return next;
  };
  const pics = (v: unknown[]): unknown[] =>
    v.flatMap((x) => {
      const o = x && typeof x === "object" ? (x as Record<string, unknown>) : null;
      if (!o || typeof o.name !== "string") return [x];
      const now = renamedCategory(o.name, r);
      if (now === o.name) return [x];
      changed = true;
      return now === null ? [] : [{ ...o, name: now }];
    });
  const link = (v: unknown): unknown => {
    const c = typeof v === "string" ? categoryOfLink(v) : null;
    const now = c === null ? null : renamedCategory(c, r);
    if (now === null || now === c) return v;
    changed = true;
    return categoryLink(now);
  };
  const word = (v: unknown): unknown => {
    const now = typeof v === "string" && v.trim() ? renamedCategory(v, r) : null;
    if (now === null || now === v) return v;
    changed = true;
    return now;
  };
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== "object") return v;
    const o = v as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    const toCategory = linkKeys.some((k) => typeof o[k] === "string" && categoryOfLink(o[k] as string) !== null);
    for (const [k, x] of Object.entries(o)) {
      if (linkKeys.includes(k)) out[k] = link(x);
      /* the words of a link to a category, when they are the category's name (a tile's label, a link's own words) */
      else if (toCategory && k === "label" && x && typeof x === "object") out[k] = Object.fromEntries(Object.entries(x).map(([l, w]) => [l, word(w)]));
      else if (toCategory && (k === "en" || k === "ar")) out[k] = word(x);
      /* a product block's (and its tab's) categories; a dropdown's left-out categories; the side menu's categories group's
         left-out ones (its other groups keep pages' ids and links' places there) */
      else if (k === "categories" || (k === "hide" && "kind" in o) || (k === "hidden" && o.kind === "categories")) out[k] = names(x);
      /* the merchant's own pictures of a category row's categories (a deleted one's goes) */
      else if (k === "catPics" && Array.isArray(x)) out[k] = pics(x);
      else out[k] = walk(x);
    }
    return out;
  };
  const next = walk(cfg);
  return changed ? (next as T) : cfg;
}

/* Words of his store design (a title, a link's name: Arabic and English) as his store shows them, to name a list or a
   link to him: in a store in both languages, in the dashboard's language (else the other one, which the store shows
   too); in a store in one language (`onlyLang`: storeEnglish.ts storeOnlyLang), in that one only, as its other words
   show nowhere ("" when it has none) */
const storeWords = (lang: "en" | "ar", onlyLang: "ar" | "en" | null) => {
  const order: ("en" | "ar")[] = onlyLang ? [onlyLang] : lang === "ar" ? ["ar", "en"] : ["en", "ar"];
  return (b: unknown): string => {
    if (!b || typeof b !== "object") return "";
    const o = b as Record<string, unknown>;
    for (const l of order) if (typeof o[l] === "string" && (o[l] as string).trim()) return (o[l] as string).trim();
    return "";
  };
};

/** The product lists of designs (`designs`: the design, its draft, his pages, as saved; each Product grid's own list and
    each of its tabs) that show a category his categories window is deleting (`r`: categoryRenames, a deleted one is
    null), named as he sees them: the grid's title, with the tab's name ("New in › Women"), else nothing. `count`: every
    such list once (the same grid in the design and its draft is one); `emptied`: those that will show all the products
    then, so he is told before he saves: by the store grid's own rule (categories.ts listShowsAll, sections.tsx
    Products), with `products` (his products on show once saved, named as the store names them) and `list` (his
    categories list once saved): no category left, or none left that a product on show is in. */
export function designListsLosing(designs: unknown[], r: CategoryRenames, products: { id: number; category: string; categories?: string[] }[], list: CategoryItem[], lang: "en" | "ar", onlyLang: "ar" | "en" | null = null): { names: string[]; count: number; emptied: number } {
  const say = storeWords(lang, onlyLang);
  const names: string[] = [];
  const seen = new Set<string>();
  let count = 0;
  let emptied = 0;
  const check = (key: string, name: string, l: Record<string, unknown>) => {
    const cats = l.categories;
    if (l.source !== "categories" || !Array.isArray(cats) || !cats.every((c) => typeof c === "string")) return;
    if (!(cats as string[]).some((c) => c.trim() && renamedCategory(c, r) === null)) return;
    if (seen.has(key)) return;
    seen.add(key);
    count++;
    if (listShowsAll({ source: "categories", categories: renamedCategories(cats as string[], r) }, products, list)) emptied++;
    if (name && !names.includes(name)) names.push(name);
  };
  const walk = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    const st = o.settings;
    if (o.type === "products" && st && typeof st === "object") {
      const s = st as Record<string, unknown>;
      const tabs = Array.isArray(s.tabs) ? s.tabs.filter((t): t is Record<string, unknown> => !!t && typeof t === "object") : [];
      const title = say(s.title);
      const id = typeof o.id === "string" ? o.id : JSON.stringify(s.title ?? "");
      check(`${id}:0`, tabs.length ? [title, say(s.tabName)].filter(Boolean).join(" › ") : title, s);
      tabs.forEach((t, i) => check(`${id}:${typeof t.key === "string" ? t.key : i + 1}`, [title, say(t.label)].filter(Boolean).join(" › "), t));
      return;
    }
    for (const x of Object.values(o)) walk(x);
  };
  designs.forEach(walk);
  return { names, count, emptied };
}

/** The links of a design that lead to one of `gone` (a category or a product the store is about to lose: menu test #5),
    named as he sees them: the link's own words where it has some (the header's "Menswear › Old Collection", a footer
    link's name), else nothing. `count`: every such link, named or not (buttons, tiles, pictures). */
export function designLinksTo(cfg: Partial<StorefrontConfig>, gone: (link: string) => boolean, lang: "en" | "ar", onlyLang: "ar" | "en" | null = null): { names: string[]; count: number } {
  const say = storeWords(lang, onlyLang);
  const names: string[] = [];
  let count = 0;
  const hit = (link: unknown, name: string) => {
    if (typeof link !== "string" || !link.trim() || !gone(link)) return;
    count++;
    if (name && !names.includes(name)) names.push(name);
  };
  for (const l of cfg.nav?.links ?? []) {
    const top = say(l);
    hit(l.to, top);
    for (const x of l.menu?.links ?? []) {
      hit(x.link, [top, say(x.label)].filter(Boolean).join(" › "));
      for (const k of x.links ?? []) hit(k.link, [top, say(x.label), say(k.label)].filter(Boolean).join(" › "));
    }
    for (const k of l.menu?.cards ?? []) hit(k.link, [top, say(k.label)].filter(Boolean).join(" › "));
  }
  /* everything else: any link field, named by the words beside it */
  const walk = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== "object") return;
    const r = v as Record<string, unknown>;
    for (const k of ["link", "link2"]) if (k in r) hit(r[k], say(r.label) || say(r.title) || say(r.text));
    if ("photoLink" in r) hit(r.photoLink, say(r.photoButton) || say(r.photoTitle) || say(r.title));
    for (const [k, x] of Object.entries(r)) if (k === "to" || !linkKeys.includes(k)) walk(x);
  };
  walk(cfg.drawer);
  walk(cfg.footer);
  walk(cfg.announcement);
  walk(cfg.sections);
  walk(cfg.pageBlocks);
  return { names, count };
}
