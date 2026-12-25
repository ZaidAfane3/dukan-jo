/* The looks that come with a paid theme. In the designer anyone can try them in the preview, but a store keeps them only
   when it bought that theme. The same rule runs in two places with this one function: the designer, when it saves
   (components/themes.ts withoutUnboughtLooks, asking what this browser knows), and the server, when it sends a store to
   its visitors (server/publicStore.ts, asking the purchases it recorded), so a design saved around the designer can't
   put a paid look on a store that did not buy it.

   Today only "lamma" has looks of its own: the "pop" hero, the "card" banners and the "pop" titles. The free "jawhar" is
   drawn with a "card" banner too, so a store that may use Jawhar may use that one. Round category
   pictures belong to the free Mada design, so every store keeps them. The round-photo hero ("orbit"), the centered
   statement text and the ornament titles came with a jewelry theme removed on 2026-10-28: no theme offers them any more,
   but a design that already uses one keeps it; the designer no longer offers them. */

import { categoryLook, defaultConfig, relinkPages, withThemeLook, type PageRef, type StorefrontConfig } from "./storefront/config";
import { isObj } from "./isObj";


/** His store design drawn with the look of another design (`base`: the free default theme), for the public store of a
    store whose theme in use is a paid one it did not buy (server/publicStore.ts). The same as putting a theme on in the
    dashboard (storefront/config.ts withThemeLook, the one list of the look's parts): it starts from his design and only
    the look's parts come from `base`; who the store is stays his (logo, tab icon, name, announcement bar, page
    background, his words, his page blocks, his menu links, his own side menu links and his footer details). Kept simple
    so it runs on the server: his menu links all stay (the base's fill a menu with none), the footer takes the base's
    layout. Links to pages the store does not have go to his own (relinkPages). */
export function withLookOf(cur: Partial<StorefrontConfig>, base: Partial<StorefrontConfig>, pages: PageRef[] | null): StorefrontConfig {
  /* a part either one leaves out is the starter design's, as when the store loads it (storage.ts) */
  const c = { ...defaultConfig, ...cur } as StorefrontConfig;
  const b = JSON.parse(JSON.stringify({ ...defaultConfig, ...base })) as StorefrontConfig;
  const f = b.footer;
  return relinkPages(
    /* a whole design: no category page look is the plain one */
    withThemeLook(c, { ...b, categoryPage: categoryLook(base.categoryPage) ?? {} }, {
      navLinks: c.nav?.links?.length ? c.nav.links : b.nav?.links ?? [],
      footer: { ...c.footer, background: f.background, text: f.text, style: f.style, columns: f.columns, sizes: f.sizes, labels: f.labels },
    }),
    pages,
  );
}

/** The design with every look of a theme `owns` says no to put back to the plain one. Anything else is left exactly as it
    is; a design with nothing to change comes back as the same object. */
export function stripPaidLooks<T>(c: T, owns: (themeId: string) => boolean): T {
  if (!isObj(c) || owns("lamma")) return c;
  const cards = owns("jawhar");
  let changed = false;
  /* one section with its paid look put back (the same for the home page's sections and the blocks of the product,
     category and search pages) */
  const plain = (s: unknown): unknown => {
    if (!isObj(s) || !isObj(s.settings)) return s;
    if (s.type === "hero" && s.settings.layout === "pop") {
      changed = true;
      return { ...s, settings: { ...s.settings, layout: "banner" } };
    }
    if (!cards && s.type === "banners" && Array.isArray(s.settings.items) && s.settings.items.some((b: unknown) => isObj(b) && b.variant === "card")) {
      changed = true;
      return { ...s, settings: { ...s.settings, items: s.settings.items.map((b: unknown) => (isObj(b) && b.variant === "card" ? { ...b, variant: "photo" } : b)) } };
    }
    return s;
  };
  const sections = Array.isArray(c.sections) ? c.sections.map(plain) : c.sections;
  const pageBlocks = isObj(c.pageBlocks)
    ? Object.fromEntries(Object.entries(c.pageBlocks).map(([page, list]) => [page, Array.isArray(list) ? list.map(plain) : list]))
    : c.pageBlocks;
  let theme = c.theme;
  if (isObj(theme) && theme.titleStyle === "pop") {
    changed = true;
    theme = { ...theme, titleStyle: "bold" };
  }
  return changed ? ({ ...c, sections, theme, ...(isObj(c.pageBlocks) ? { pageBlocks } : {}) } as T) : c;
}
