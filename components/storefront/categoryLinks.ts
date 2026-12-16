import { shopTarget, type NavLink, type SectionConfig, type StorefrontConfig } from "./config";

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

export const CATEGORY_LINK = "cat:";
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
export const PRODUCT_LINK = "product:";
/** The link that leads to a product */
export const productLink = (id: number) => `${PRODUCT_LINK}${id}`;
/** The product a link names ("product:12" → 12), or null when it is not a product link */
export function productOfLink(link: string | null | undefined): number | null {
  const m = /^product:(\d{1,12})$/i.exec((link ?? "").trim());
  return m ? Number(m[1]) : null;
}

/** Whether a header link is a dropdown */
export const isDropdown = (l: Pick<NavLink, "menu">): boolean => !!l.menu;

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
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) out[k] = k === "link" || k === "link2" || k === "to" ? fix(x) : walk(x);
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
  return changed ? next : cfg;
}
