import { sanitizeDesign, sanitizePages } from "../safeDesign";
import { publicSettings, shipCityLists } from "../platformPublic";
import type { PublicSettings } from "../diwan/platformSettings";
import { noteNoConnection } from "../connection";
import { loadSetup } from "../setup";
import { ANNOUNCE_MESSAGES_MAX, BAR_LINKS_MAX, defaultConfig, relinkPages, type Bi, type PageRef, type SectionConfig, type StorefrontConfig } from "./config";
import { keptPageChanges, withPageChanges } from "../pageChanges";
import type { InfoPage } from "../InfoPages";
import { draftLanguage, headerWithLanguage, type StoreLanguage } from "../storeEnglish";

/* The merchant's design, kept in this browser. Missing parts fall back to the starter design,
   so a design saved by an older version still loads after new options are added.

   There are two starter versions:
   - the ORIGINAL design, which is the one written in the code (`defaultConfig`) and never changes;
   - the TEMPLATE, an editable copy Bastah's staff change and save on the server (from Diwan, in /design?template=1).
     A store that has not saved a design of its own starts from the template, if there is one:
     the template is the default design of every new store. This browser keeps a copy of it (see refreshTemplate). */
const KEY = "seen-storefront";
const TEMPLATE_KEY = "bastah-template";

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

function read(key: string): StorefrontConfig | null {
  try {
    const raw = localStorage.getItem(key);
    /* A saved design is checked before it is used: it may have been changed by hand (see safeDesign.ts) */
    return raw ? merge(sanitizeDesign(JSON.parse(raw))) : null;
  } catch {
    return null;
  }
}

/** A design kept anywhere else (a theme made in Diwan, sent by the server) as a whole design: checked, missing parts filled in */
export const designFrom = (raw: unknown): StorefrontConfig => merge(sanitizeDesign(raw));

/** The platform's template: what new stores start from. Null when the admin has not made one. */
export const loadTemplate = () => read(TEMPLATE_KEY);

/* The template itself is kept on Bastah's server (staff edit it from Diwan); this browser keeps a copy under TEMPLATE_KEY so a
   design can be read at once. The copy is brought up to date once per page load (or right now, with force).
   That copy is only a cache: a browser that never had it (a merchant on another device, cleared storage) or has an older
   one would show, and then save, the wrong starting design. So when the server's template differs from the copy,
   TEMPLATE_EVENT is sent on window and pages showing a store with no design of its own read it again; and the designer
   waits for templateReady() before it opens such a store (see Designer.tsx). */
export const TEMPLATE_EVENT = "bastah-template-changed";
let templateAsked: Promise<void> | null = null;
export function refreshTemplate(force = false): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (templateAsked && !force) return templateAsked;
  /* the browser may answer from its own copy of under 30 s (the route says how long); a forced ask never does */
  return (templateAsked = fetch("/api/platform/template", { cache: force ? "no-store" : "default" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { template?: unknown } | null) => {
      if (!j || !("template" in j)) return;
      const before = rawTemplate();
      if (j.template && typeof j.template === "object") write(TEMPLATE_KEY, j.template as StorefrontConfig);
      else clearTemplate();
      if (rawTemplate() !== before) window.dispatchEvent(new Event(TEMPLATE_EVENT));
    })
    .catch(() => {
      /* offline: the copy this browser has */
    }));
}

function rawTemplate(): string | null {
  try {
    return localStorage.getItem(TEMPLATE_KEY);
  } catch {
    return null;
  }
}

/** Resolves once this page load has the server's template (or after a few seconds without an answer: the copy is used) */
export function templateReady(waitMs = 4000): Promise<void> {
  return Promise.race([refreshTemplate(), new Promise<void>((r) => setTimeout(r, waitMs))]);
}

/* What staff design (the starter template, a theme made in Diwan) is saved with the `version` it was opened on: when
   another staff member saved it since, the server keeps theirs and sends it back (`newer`), and the designer lets him choose. */
export type StaffDesign = { config: StorefrontConfig; version: string | undefined };
export type StaffSave = { ok: true; version: string } | { ok: false; newer?: StaffDesign };
const staffDesign = (j: { design?: unknown; version?: unknown } | null): StaffDesign => ({
  config: j?.design ? designFrom(j.design) : defaultConfig,
  version: typeof j?.version === "string" ? j.version : undefined,
});
async function sendStaffDesign(url: string, method: "PUT" | "DELETE", body: object): Promise<StaffSave> {
  try {
    const r = await fetch(url, { method, credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = (await r.json().catch(() => null)) as { result?: string; design?: unknown; version?: unknown } | null;
    if (r.ok) return { ok: true, version: typeof j?.version === "string" ? j.version : "" };
    return r.status === 409 && j?.result === "changed" ? { ok: false, newer: staffDesign(j) } : { ok: false };
  } catch {
    noteNoConnection();
    return { ok: false };
  }
}

/** The starter template as the server has it now, for the designer (its copy in this browser follows). With no answer:
    the copy, with no version, so a save over a template he never saw is asked about. */
export async function openTemplate(): Promise<StaffDesign> {
  const j = await fetch("/api/diwan/settings/template", { cache: "no-store", credentials: "same-origin" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (j?.result !== "ok") return { config: loadTemplate() ?? defaultConfig, version: undefined };
  keepTemplateCopy(j.design ? designFrom(j.design) : null);
  return staffDesign(j);
}

/** This browser's copy of the starter template (null: the original design) */
export function keepTemplateCopy(config: StorefrontConfig | null) {
  if (config) saveTemplate(config);
  else clearTemplate();
}

/* A picture or background still inside the design goes to the server first (components/media.ts picturesOutOf). A
   background only this browser has can't be saved by its name: every store would start with a page that shows nothing. */
async function putStaffDesign(url: string, config: StorefrontConfig, was: string | undefined): Promise<StaffSave> {
  let sent: StorefrontConfig;
  try {
    const { picturesOutOf } = await import("../media");
    sent = JSON.parse(await picturesOutOf(KEY, JSON.stringify(config))) as StorefrontConfig;
    const media = sent.pageBackground?.media ?? "";
    if (media.startsWith("bg-") && (await (await import("./mediaStore")).getMedia(media))) return { ok: false };
  } catch {
    return { ok: false };
  }
  return sendStaffDesign(url, "PUT", { config: sent, was });
}

/** Saves the starter template on the server (Bastah staff only: the route checks the Diwan session) */
export const sendTemplate = (config: StorefrontConfig, was: string | undefined) => putStaffDesign("/api/diwan/settings/template", config, was);

/** Saves the design of a theme made in Diwan (/design?catalog=<id>; Bastah staff only, checked by the route) */
export const sendThemeDesign = (id: string, config: StorefrontConfig, was: string | undefined) => putStaffDesign(`/api/diwan/themes/${encodeURIComponent(id)}/design`, config, was);

/** New stores start from the original design again (staff only, like sendTemplate) */
export const dropServerTemplate = (was: string | undefined) => sendStaffDesign("/api/diwan/settings/template", "DELETE", { was });

/* The store's own pages as saved (see InfoPages). Null when he has none saved yet: then only a theme's sample pages count as missing. */
function savedPages(): PageRef[] | null {
  try {
    const raw = localStorage.getItem("seen-pages");
    return raw ? ((sanitizePages(JSON.parse(raw)) ?? null) as PageRef[] | null) : null;
  } catch {
    return null;
  }
}

/** A merchant's own design, or the template (or original) when he has not saved one. A design saved with links to pages his store
    does not have (a theme's sample pages, a page he deleted) has them led to his own pages, or to his products (see relinkPages). */
export function loadConfig(): StorefrontConfig {
  void refreshTemplate();
  const own = read(KEY);
  return withDeliveryLine(own ? relinkPages(own, savedPages()) : loadTemplate() ?? defaultConfig, loadSetup()?.shipping?.mode);
}

/** A store's design as its visitors see it (the public store, app/[slug]), from what Bastah's server sent: its own
    design (led to its published pages like loadConfig does), else the starter template the server sent, else the
    original. Nothing is read from this browser's storage, which belongs to the visitor. `platform`: Bastah's settings
    as the page has them (usePublicSettings), so the server's drawing and the browser's first one say the same. */
export function visitorDesign(own: unknown, template: unknown, pages: unknown[] | null, shipMode: "own" | "seen" | undefined, platform?: PublicSettings): StorefrontConfig {
  const isObj = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v);
  const cfg = isObj(own)
    ? relinkPages(designFrom(own), pages ? ((sanitizePages(pages) ?? null) as PageRef[] | null) : null)
    : isObj(template)
      ? designFrom(template)
      : defaultConfig;
  return withDeliveryLine(cfg, shipMode, platform);
}

/* The line under a delivery perk that Bastah wrote (he never changed it) follows how the store delivers: with Bastah's delivery,
   the cities it reaches (the list of the delivery setup); with his own delivery, or none chosen yet, no city at all. */
const cityList = (l: string[], and: string, comma: string) => (l.length > 1 ? `${l.slice(0, -1).join(comma)}${and}${l[l.length - 1]}` : l[0] ?? "");
/* Bastah Ship's cities as Bastah's staff set them in Diwan (platform settings, dukkan_ship) */
const bastahCities = (platform?: PublicSettings): Bi => {
  const l = shipCityLists(platform ?? publicSettings());
  return { en: cityList(l.en, " and ", ", "), ar: l.ar.join(" و") };
};
const anyCity: Bi = { en: "Straight to your door", ar: "حتى باب بيتك" };
/* `shipMode`: how the store delivers (none chosen yet: undefined); the merchant's own pages read it from his setup */
function withDeliveryLine(cfg: StorefrontConfig, shipMode: "own" | "seen" | undefined, platform?: PublicSettings): StorefrontConfig {
  const stock = [{ en: "Irbid, Amman and Salt", ar: "إربد وعمّان والسلط" }, bastahCities(platform), anyCity];
  const ours = (d?: Bi) => !!d && stock.some((x) => x.en === d.en && x.ar === d.ar);
  if (!cfg.sections.some((s) => s.type === "perks" && s.settings.items.some((p) => ours(p.desc)))) return cfg;
  const line = shipMode === "seen" ? bastahCities(platform) : anyCity;
  return { ...cfg, sections: cfg.sections.map((s) => (s.type === "perks" ? { ...s, settings: { ...s.settings, items: s.settings.items.map((p) => (ours(p.desc) ? { ...p, desc: { ...line } } : p)) } } : s)) };
}

/** Returns false when the browser could not keep it (for example, too many large pictures). */
function write(key: string, config: StorefrontConfig): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(merge(sanitizeDesign(config))));
    return true;
  } catch {
    return false;
  }
}

export const saveConfig = (config: StorefrontConfig) => write(KEY, config);

/* The designer's draft: work not on the store yet, that the designer opens on next time (designer/Designer.tsx
   loadDraft, which keeps it under this key with the store's name and contact as `identity`). Kept on the server too, as
   every account key. */
const DRAFT_KEY = "seen-design-draft";

/* the designer's draft as this browser keeps it (any object), or null */
function readDraft(): Record<string, unknown> | null {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as unknown;
    return d && typeof d === "object" && !Array.isArray(d) ? (d as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/* The pages a design in the draft leads to, as the designer shows them: the saved pages with his unsaved changes to them
   that the draft keeps (pages he made or deleted in the designer, pageChanges.ts) on top. A link to a new page of his not
   saved yet is his, so it is never led elsewhere. Null when no pages are saved and the draft changes none (see savedPages). */
function draftPages(d: Record<string, unknown>): InfoPage[] | null {
  const saved = savedPages() as InfoPage[] | null;
  const changes = keptPageChanges(d, saved ?? []);
  return changes && (changes.put.length || changes.gone.length) ? withPageChanges(saved ?? [], changes) : saved;
}

/** The design kept in the designer's draft (led to his pages, with the unsaved ones the draft keeps), or null when there is none */
export function loadDesignDraft(): StorefrontConfig | null {
  try {
    const d = readDraft();
    return d && d.config && typeof d.config === "object" ? relinkPages(designFrom(d.config), draftPages(d)) : null;
  } catch {
    return null;
  }
}

/** The store language picked in setup before the store had any design (storeLanguageNow.ts saveMyStoreLanguage keeps it
    alone in the draft), for the designer to put on the design it makes (Designer.tsx initial); null when the draft has a
    design (its own language counts) or the store is live (its own design counts) */
export function pendingDraftLanguage(): StoreLanguage | null {
  const d = readDraft();
  return d && !d.config && !storeIsLive() ? draftLanguage(d) : null;
}

/** The pages the draft's design leads to (see draftPages), or null when there is no draft or it changes no page */
export function loadDesignDraftPages(): InfoPage[] | null {
  const d = readDraft();
  return d && d.config && typeof d.config === "object" ? draftPages(d) : null;
}

/** Puts a design in the draft. Only the design is this one's: everything else the draft keeps beside it (the store's name
    and contact, his unsaved page changes, and anything a later version adds) stays as it is. False when the browser could
    not keep it. `newTheme`: a theme put on, so the one an older draft was made with (its `theme`) goes. */
export function saveDesignDraft(config: StorefrontConfig, newTheme = false): boolean {
  try {
    /* a draft with no design yet, only the language picked in setup (pendingDraftLanguage): the design takes it */
    const { language: _language, ...rest } = readDraft() ?? {};
    if (newTheme) delete rest.theme;
    const pending = rest.config ? null : draftLanguage({ language: _language });
    const cfg = pending ? { ...config, header: headerWithLanguage(config.header, pending) } : config;
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...rest, config: merge(sanitizeDesign(cfg)) }));
    return true;
  } catch {
    return false;
  }
}

/** Whether customers can see the store: in this prototype, once its design has been saved one time. The designer's badge and the
    dashboard's "Visit store" both ask this, so they always agree; a backend answers it from the store's real published state. */
export function storeIsLive(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

/** Forgets the store's own design, so the store starts again from the starter template. Used when a new account is created. */
export function resetToStarterDesign() {
  void refreshTemplate(true);
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
}
export const saveTemplate = (config: StorefrontConfig) => write(TEMPLATE_KEY, config);

export function clearTemplate() {
  try {
    localStorage.removeItem(TEMPLATE_KEY);
  } catch {
    /* storage unavailable */
  }
}

