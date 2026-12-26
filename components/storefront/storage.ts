import { sanitizePages } from "../safeDesign";
import { sendChange } from "../sendChange";
import { tellNote } from "../session";
import { picturesIn, swapKnown } from "../mediaRules";
import { publicSettings, shipCityLists } from "../platformPublic";
import type { PublicSettings } from "../diwan/platformSettings";
import { loadSetup } from "../setup";
import { defaultConfig, relinkPages, type Bi, type PageRef, type StorefrontConfig } from "./config";
import { designFrom } from "./designFrom";
import { keptPageChanges, withPageChanges } from "../pageChanges";
import type { InfoPage } from "../InfoPages";
import type { StoreLanguage } from "../storeEnglish";
import type { DraftBody } from "../store/design";
import { kindNow } from "../store/now";
import { isObj } from "../isObj";

export { designFrom };

/* The merchant's design, as the pages have it (store/memory.ts). Missing parts fall back to the starter design,
   so a design saved by an older version still loads after new options are added (designFrom.ts).

   There are two starter versions:
   - the ORIGINAL design, which is the one written in the code (`defaultConfig`) and never changes;
   - the TEMPLATE, an editable copy Bastah's staff change and save on the server (from Diwan, in /design?template=1).
     A store that has not saved a design of its own starts from the template, if there is one:
     the template is the default design of every new store. This browser keeps a copy of it (see refreshTemplate). */
const TEMPLATE_KEY = "bastah-template";

function read(key: string): StorefrontConfig | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? designFrom(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** The platform's template: what new stores start from. Null when the admin has not made one. A template made from a theme has
    no marks of that theme's links (themes.ts withMarks): they are all the starter design's. */
export function loadTemplate(): StorefrontConfig | null {
  const c = read(TEMPLATE_KEY);
  if (!c) return null;
  const plain = <T extends { by?: string }>({ by: _by, ...x }: T) => (void _by, x);
  return { ...c, nav: { ...plain(c.nav), made: undefined, links: c.nav.links.map(plain) }, footer: { ...plain(c.footer), ...(c.footer.columns ? { columns: c.footer.columns.map((x) => ({ ...plain(x), ...(x.links ? { links: x.links.map(plain) } : {}) })) } : {}) } };
}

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
  const r = await sendChange(url, method, body, { wait: 90_000 });
  const j = r.data as { result?: string; design?: unknown; version?: unknown } | null;
  if (r.ok) return { ok: true, version: typeof j?.version === "string" ? j.version : "" };
  return r.status === 409 && j?.result === "changed" ? { ok: false, newer: staffDesign(j) } : { ok: false };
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

/* A picture or background still inside the design goes to the server first (components/media.ts). A background only this
   browser has can't be saved by its name: every store would start with a page that shows nothing. */
async function putStaffDesign(url: string, config: StorefrontConfig, was: string | undefined): Promise<StaffSave> {
  const { sendBackground, sendNewPicture } = await import("../media");
  const files = new Map<string, string>();
  for (const p of picturesIn(JSON.stringify(config))) {
    const r = await sendNewPicture(p, "design");
    if ("url" in r) files.set(p, r.url);
  }
  let out = config;
  const bg = config.pageBackground;
  if (bg.media.startsWith("bg-")) {
    const r = await sendBackground(bg.media);
    if ("url" in r) files.set(bg.media, r.url);
    else if (r.waits !== "gone") return { ok: false };
    else {
      out = { ...config, pageBackground: { ...bg, kind: "none", media: "", name: "", size: 0, was: undefined } };
      if (bg.kind !== "none") tellNote("background-gone");
    }
  }
  return sendStaffDesign(url, "PUT", { config: swapKnown(out, files), was });
}

/** Saves the starter template on the server (Bastah staff only: the route checks the Diwan session) */
export const sendTemplate = (config: StorefrontConfig, was: string | undefined) => putStaffDesign("/api/diwan/settings/template", config, was);

/** Saves the design of a theme made in Diwan (/design?catalog=<id>; Bastah staff only, checked by the route) */
export const sendThemeDesign = (id: string, config: StorefrontConfig, was: string | undefined) => putStaffDesign(`/api/diwan/themes/${encodeURIComponent(id)}/design`, config, was);

/** New stores start from the original design again (staff only, like sendTemplate) */
export const dropServerTemplate = (was: string | undefined) => sendStaffDesign("/api/diwan/settings/template", "DELETE", { was });

/* The store's own pages. Null while they are not known, or when he has none saved yet: then only a theme's sample pages count
   as missing. */
function savedPages(): InfoPage[] | null {
  const p = kindNow("pages");
  return p && (p.saved || p.list.length) ? p.list : null;
}

/** A merchant's own design, or the template (or original) when he has not saved one. A design saved with links to pages his store
    does not have (a theme's sample pages, a page he deleted) has them led to his own pages, or to his products (see relinkPages).
    Asked once the design is known (store/memory.ts useKind or ready): before, it gives the template. */
export function loadConfig(): StorefrontConfig {
  void refreshTemplate();
  const own = kindNow("design")?.config;
  return withDeliveryLine(own ? relinkPages(own, savedPages()) : loadTemplate() ?? defaultConfig, loadSetup()?.shipping?.mode);
}

/** A store's design as its visitors see it (the public store, app/[slug]), from what Bastah's server sent: its own
    design (led to its published pages like loadConfig does), else the starter template the server sent, else the
    original. Nothing is read from this browser's storage, which belongs to the visitor. `platform`: Bastah's settings
    as the page has them (usePublicSettings), so the server's drawing and the browser's first one say the same. */
export function visitorDesign(own: unknown, template: unknown, pages: unknown[] | null, shipMode: "own" | "seen" | undefined, platform?: PublicSettings): StorefrontConfig {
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
export function withDeliveryLine(cfg: StorefrontConfig, shipMode: "own" | "seen" | undefined, platform?: PublicSettings): StorefrontConfig {
  const stock = [{ en: "Irbid, Amman and Salt", ar: "إربد وعمّان والسلط" }, bastahCities(platform), anyCity];
  const ours = (d?: Bi) => !!d && stock.some((x) => x.en === d.en && x.ar === d.ar);
  if (!cfg.sections.some((s) => s.type === "perks" && s.settings.items.some((p) => ours(p.desc)))) return cfg;
  const line = shipMode === "seen" ? bastahCities(platform) : anyCity;
  return { ...cfg, sections: cfg.sections.map((s) => (s.type === "perks" ? { ...s, settings: { ...s.settings, items: s.settings.items.map((p) => (ours(p.desc) ? { ...p, desc: { ...line } } : p)) } } : s)) };
}

/** Returns false when the browser could not keep it (for example, too many large pictures). */
function write(key: string, config: StorefrontConfig): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(designFrom(config)));
    return true;
  } catch {
    return false;
  }
}

/* The pages a design in the draft leads to, as the designer shows them: the saved pages with his unsaved changes to them
   that the draft keeps (pages he made or deleted in the designer, pageChanges.ts) on top. A link to a new page of his not
   saved yet is his, so it is never led elsewhere. Null when no pages are saved and the draft changes none (see savedPages). */
function draftPages(d: DraftBody): InfoPage[] | null {
  const saved = savedPages();
  const changes = keptPageChanges({ pageChanges: d.pages }, saved ?? []);
  return changes && (changes.put.length || changes.gone.length) ? withPageChanges(saved ?? [], changes) : saved;
}

/** The design of a store not live yet, kept in the draft (led to his pages, with the unsaved ones it keeps), or null when
    there is none */
export function loadDesignDraft(): StorefrontConfig | null {
  const kept = kindNow("draft")?.kept;
  return kept ? relinkPages(kept.config, draftPages(kept)) : null;
}

/** The store language picked in setup before the store had any design (store/design.ts `language`), for the designer to put
    on the design it makes (Designer.tsx initial); null when the draft has a design (its own language counts) or the store
    is live (its own design counts) */
export function pendingDraftLanguage(): StoreLanguage | null {
  const d = kindNow("draft");
  return d && !d.kept && !storeIsLive() ? d.language : null;
}

/** The pages the draft's design leads to (see draftPages), or null when there is no draft or it changes no page */
export function loadDesignDraftPages(): InfoPage[] | null {
  const kept = kindNow("draft")?.kept;
  return kept ? draftPages(kept) : null;
}

/** Whether customers can see the store: once its design has been saved one time. The designer's badge and the dashboard's
    "Visit store" both ask this, so they always agree. While the design is not known yet: no. */
export const storeIsLive = (): boolean => !!kindNow("design")?.config;

export const saveTemplate = (config: StorefrontConfig) => write(TEMPLATE_KEY, config);

function clearTemplate() {
  try {
    localStorage.removeItem(TEMPLATE_KEY);
  } catch {
    /* storage unavailable */
  }
}

