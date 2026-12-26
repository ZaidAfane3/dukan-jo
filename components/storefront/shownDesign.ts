import { drawerShows, type SectionConfig, type StorefrontConfig } from "./config";

/* The design as a store's visitors get it (server/publicStore.ts): what the merchant switched off leaves its words,
   pictures and links on the server, since everything sent is in the page's source. Only for the public store: his own
   preview and the designer read his saved design, whole. Nothing a visitor sees changes. */

const NO_WORDS = { en: "", ar: "" };

/* A hidden block keeps its place, id and kind: a link to it is still known as one to a block nobody sees (StorefrontTheme
   hiddenPart), not as one to a block of another theme. Reading the design fills it with a new block's own settings. */
const shownBlock = (s: SectionConfig): SectionConfig => {
  if (!s.visible) return { id: s.id, type: s.type, visible: false, settings: {} } as unknown as SectionConfig;
  /* reviews he typed, while the block shows his customers' ratings instead (config.ts showsRatings) */
  if (s.type === "reviews" && s.settings.source === "ratings" && s.settings.items?.length) return { ...s, settings: { ...s.settings, items: [] } };
  /* the thank-you pop-up, while signing up does something else */
  if (s.type === "newsletter" && s.settings.popup && s.settings.after !== "popup") {
    const { popup: _popup, ...settings } = s.settings;
    return { ...s, settings };
  }
  return s;
};

/** The blocks of a page (the home page, a page of his) with nothing of the hidden ones but their place */
export const shownBlocks = (list: SectionConfig[]): SectionConfig[] => list.map(shownBlock);

function shownFooter(f: Partial<StorefrontConfig["footer"]>, barSocial: boolean): Partial<StorefrontConfig["footer"]> {
  const off = (kind: string) => f.columns?.some((c) => c.kind === kind && c.visible === false) ?? false;
  const next = { ...f };
  /* a built-in column missing from the list is shown (footerColumns), so a hidden one keeps its place */
  if (f.columns) next.columns = f.columns.map((c) => (c.visible === false ? { id: c.id, kind: c.kind, visible: false } : c.links ? { ...c, links: c.links.filter((l) => l.visible) } : c));
  if (f.tabs) next.tabs = f.showLinks === false || off("pages") ? [] : f.tabs.filter((l) => l.visible);
  if (off("about") && f.about) next.about = NO_WORDS;
  if (f.showContact === false || off("contact")) {
    if (f.email) next.email = "";
    if (f.address) next.address = NO_WORDS;
    if (f.whatsapp) next.whatsapp = "";
    if (f.telegram) next.telegram = "";
  }
  /* (the announcement bar can show the same accounts) */
  if ((f.showSocial === false || off("social")) && !barSocial) delete next.social;
  if (off("licenses")) {
    delete next.certificate;
    delete next.moreCertificates;
  }
  return next;
}

/** The saved design without what customers never see of it. The same shape: every reader works as before. */
export function shownDesign<T extends Partial<StorefrontConfig>>(cfg: T): T {
  /* the designer's own "Needs English" tags are for nobody else */
  const { needsLang: _tags, ...rest } = cfg;
  const next = rest as T;
  if (cfg.sections) next.sections = shownBlocks(cfg.sections);
  if (cfg.pageBlocks) next.pageBlocks = Object.fromEntries(Object.entries(cfg.pageBlocks).map(([k, v]) => [k, Array.isArray(v) ? shownBlocks(v) : v])) as T["pageBlocks"];
  const bar = cfg.announcement;
  if (bar?.show === false) {
    /* the free delivery offer still shows in the bar, moving as he set it */
    const { messages: _messages, links: _links, ...how } = bar as NonNullable<typeof bar> & { text?: unknown; link?: unknown };
    delete how.text;
    delete how.link;
    next.announcement = { ...how, messages: [] } as unknown as T["announcement"];
  }
  if (cfg.drawer) {
    const items = cfg.drawer.items ?? [];
    const own = items.find((it) => it.kind === "custom");
    const shows = cfg.header?.showMenu !== false && (!own || drawerShows(own));
    next.drawer = {
      ...cfg.drawer,
      items: items.map((it) => {
        if (drawerShows(it) || !it.title) return it;
        const { title: _title, ...group } = it;
        return group;
      }),
      ...(cfg.drawer.custom ? { custom: shows ? cfg.drawer.custom.filter((l) => l.visible) : [] } : {}),
    } as T["drawer"];
  }
  if (cfg.footer) next.footer = shownFooter(cfg.footer, bar?.show !== false && bar?.social === true) as T["footer"];
  if (cfg.pageBackground?.kind === "none" && cfg.pageBackground.media) next.pageBackground = { ...cfg.pageBackground, media: "", name: "" } as T["pageBackground"];
  return next;
}
