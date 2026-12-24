import { sanitizeDesign } from "../safeDesign";
import { ANNOUNCE_MESSAGES_MAX, BAR_LINKS_MAX, defaultConfig, type Bi, type SectionConfig, type StorefrontConfig } from "./config";

/* A saved design as a whole one: every part checked (safeDesign.ts), what is missing taken from the starter design
   (`defaultConfig`), so a design saved before an option was there still loads. Plain functions, the same for the server,
   the store and the dashboard. */

/* Sections saved by an older version miss settings that were added later. */
function upgrade(sec: SectionConfig): SectionConfig {
  const base = defaultConfig.sections.find((d) => d.type === sec.type);
  if (!base) return sec;
  const merged = { ...base.settings, ...sec.settings } as Record<string, unknown>;
  /* The hero used to have one background color. It is now a list of backgrounds. */
  const old = (sec.settings as Record<string, unknown>).background;
  if (sec.type === "hero" && !Array.isArray((sec.settings as Record<string, unknown>).backgrounds)) {
    merged.backgrounds = [{ kind: "color", color: typeof old === "string" ? old : "", image: "" }];
  }
  return { ...sec, settings: merged } as SectionConfig;
}

/* A bar saved by an older version had one message with its own link and color */
function mergeAnnouncement(saved: unknown): StorefrontConfig["announcement"] {
  const d = defaultConfig.announcement;
  const a = (saved ?? {}) as Record<string, unknown>;
  const base = d.messages[0];
  const list = Array.isArray(a.messages) && a.messages.length
    ? (a.messages as Partial<typeof base>[])
    : a.text ? [{ text: a.text as typeof base.text, link: typeof a.link === "string" ? a.link : "", color: typeof a.color === "string" ? a.color : base.color }] : d.messages;
  return {
    show: typeof a.show === "boolean" ? a.show : d.show,
    motion: a.motion === "ticker" ? "ticker" : "fade",
    seconds: typeof a.seconds === "number" ? a.seconds : d.seconds,
    ...(a.speed === "slow" || a.speed === "normal" || a.speed === "fast" ? { speed: a.speed } : {}),
    ...(typeof a.arrows === "boolean" ? { arrows: a.arrows } : {}),
    ...(typeof a.social === "boolean" ? { social: a.social } : {}),
    ...(Array.isArray(a.links) ? { links: (a.links as ({ text?: Partial<Bi>; link?: unknown } | null)[]).slice(0, BAR_LINKS_MAX).map((l) => ({ text: { en: l?.text?.en ?? "", ar: l?.text?.ar ?? "" }, link: typeof l?.link === "string" ? l.link : "" })) } : {}),
    messages: list.slice(0, ANNOUNCE_MESSAGES_MAX).map((m) => ({ ...base, ...m, text: { ...base.text, ...m.text } })),
  };
}

/* A design saved before there was a choice of patterns has true (the stars) or false (none) */
function patternOf(v: unknown): StorefrontConfig["texture"]["pattern"] {
  if (v === true) return "stars";
  return typeof v === "string" && ["stars", "dots", "lines", "diamonds", "waves"].includes(v) ? (v as StorefrontConfig["texture"]["pattern"]) : "none";
}

/* A design saved before the store menu could be arranged gets the default one; a kind that is missing is added at the end */
function mergeDrawer(saved: unknown): StorefrontConfig["drawer"] {
  const items = Array.isArray((saved as { items?: unknown } | undefined)?.items) ? ((saved as { items: StorefrontConfig["drawer"]["items"] }).items) : [];
  const out = items.filter((x) => x && ["categories", "pages", "links", "custom"].includes(x.kind))/* his own heading, the items he left out and whether he used the switch himself stay (they were dropped on loading before) */
    .map((x) => ({ kind: x.kind, visible: x.visible !== false, ...(x.title ? { title: x.title } : {}), ...(Array.isArray(x.hidden) ? { hidden: x.hidden } : {}), ...(x.byHim ? { byHim: true } : {}) }));
  for (const d of defaultConfig.drawer.items) if (!out.some((x) => x.kind === d.kind)) out.push({ ...d });
  const custom = (saved as { custom?: unknown } | undefined)?.custom;
  return { items: out, custom: Array.isArray(custom) ? (custom as NonNullable<StorefrontConfig["drawer"]["custom"]>) : [] };
}

function merge(s: Partial<StorefrontConfig>): StorefrontConfig {
  return {
    drawer: mergeDrawer(s.drawer),
    theme: { ...defaultConfig.theme, ...s.theme },
    header: { ...defaultConfig.header, ...s.header },
    nav: { ...defaultConfig.nav, ...s.nav },
    texture: { ...defaultConfig.texture, ...s.texture, pattern: patternOf(s.texture?.pattern), watermark: { ...defaultConfig.texture.watermark, ...s.texture?.watermark } },
    identity: { ...defaultConfig.identity, ...s.identity, logo: { ...defaultConfig.identity.logo, ...s.identity?.logo } },
    footer: { ...defaultConfig.footer, ...s.footer, social: { ...defaultConfig.footer.social, ...s.footer?.social }, certificate: { ...defaultConfig.footer.certificate, ...s.footer?.certificate } },
    announcement: mergeAnnouncement(s.announcement),
    pageBackground: { ...defaultConfig.pageBackground, ...s.pageBackground },
    cards: { ...defaultConfig.cards, ...s.cards },
    cart: (({ off, ...rest }) => ({ ...rest, style: s.cart?.style ?? defaultConfig.cart?.style ?? "drawer", ...(Array.isArray(off) && off.length ? { off } : {}) }))(s.cart ?? ({} as NonNullable<typeof s.cart>)),
    productPage: (({ off, ...rest }) => ({ ...rest, style: s.productPage?.style ?? defaultConfig.productPage?.style ?? "classic", ...(Array.isArray(off) && off.length ? { off } : {}) }))(s.productPage ?? ({} as NonNullable<typeof s.productPage>)),
    /* the shoppers' filters and sorting (filters.ts); none saved: the default, both on with every filter */
    categoryPage: { ...defaultConfig.categoryPage, ...s.categoryPage },
    texts: { ...defaultConfig.texts, ...s.texts },
    /* the other pages' own blocks (none saved: none) */
    pageBlocks: Object.fromEntries(Object.entries(s.pageBlocks ?? {}).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, (v as SectionConfig[]).map(upgrade)])),
    /* a page he emptied on purpose stays empty (the designer asks before saving one); only a design with no list at all gets the starter blocks */
    sections: Array.isArray(s.sections) ? s.sections.map(upgrade) : defaultConfig.sections,
    /* the designer's "Needs English" tags (designer/translations.ts markNeeds), when there are some */
    ...(s.needsLang && (s.needsLang.en?.length || s.needsLang.ar?.length) ? { needsLang: s.needsLang } : {}),
  };
}

/** A design kept anywhere (the store's own, a draft, a theme made in Diwan) as a whole design. Done twice it is the same. */
export const designFrom = (raw: unknown): StorefrontConfig => merge(sanitizeDesign(raw));
