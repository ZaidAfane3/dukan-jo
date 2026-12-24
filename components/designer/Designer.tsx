"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { brandName } from "../content";
import { onCategoryRenames } from "../categoryChanges";
import { refreshCatalog, useCatalog } from "../catalog";
import { demoActive, setOwnCopy, storageEventIs } from "../demoSandbox";
import { adoptTheme, baseTheme, defaultTheme, draftThemeInUse, findTheme, themeAddress, keepActiveLook, loadThemeState, markThemeInUse, notBought, previewProducts, refreshThemeAccess, renameTheme, saveDesignAsTheme, unboughtBase, withoutUnboughtLooks, type ThemeInfo } from "../themes";
import { NewPageDialog, OpenPage, pageLinksNote } from "./PageLink";
import { keptPageChanges, load as loadPages, loadSaved as loadSavedPages, pageChanges, savePages, saveSavedPages, setDesignerPages, withPageChanges, type InfoPage, type PageChanges } from "../InfoPages";
import { usePrefs } from "../Prefs";
import { arabicUpdate, arabicView, markNeeds, NeedsTexts, needsTexts, oneSided, startingWords, TextLang, textsNow, TRANSLATE_WORDS } from "./translations";
import { headerWithLanguage, storeOnlyLang } from "../storeEnglish";
import { accountPhone, loadSetup, stepDoneHere, type SavedSetup } from "../setup";
import { StorefrontTheme, type DesignView } from "../storefront/StorefrontTheme";
import { dismissToast, toast, ToastHost } from "../dash/Toast";
import { holdDesignerFiles } from "../storefront/mediaStore";
import { DesignerSkeleton } from "../StoreSkeletons";
import { DESIGN_NOW, DESIGN_NOW_PARAM, STAFF_NOW, type DesignNow } from "../storefront/designNow";
import { PhoneView } from "./PhoneView";
import { keepLanguageOnly } from "../storefront/storeLanguageNow";
import { dropServerTemplate, keepTemplateCopy, loadConfig, loadTemplate, openTemplate, saveConfig, saveTemplate, sendTemplate, sendThemeDesign, designFrom, storeIsLive, templateReady, pendingDraftLanguage, type StaffDesign, type StaffSave } from "../storefront/storage";
import { defaultConfig, dropPageLinks, headingFamily, type BlockPage, type PicEdit, type SectionMove } from "../storefront/config";
import { Canvas, DeviceSwitch } from "./Canvas";
import { HEX, input } from "./controls";
import { dc } from "./copy";
import { DraftLeaveDialog } from "./DraftLeaveDialog";
import { ownDialogOpen } from "./ownDialog";
import { setupEndStep } from "./setupEnd";
import { countStep, cutCancelling, dropCut, handOf, onCutCancel, watchPointer, type Steps } from "./hand";
import { keptSteps, withKeptBackground } from "./heldVideo";
/* loaded only when they are shown: a page being edited, the "report a problem" button after the page is up */
const PageEditor = dynamic(() => import("./PageEditor").then((m) => m.PageEditor), { ssr: false });
const BugReport = dynamic(() => import("./BugReport").then((m) => m.BugReport), { ssr: false });
import { legibleOn } from "../storefront/footerColors";
import { lightPage } from "../storefront/lightPage";
import { byItem, drawnBlock } from "../storefront/moveKeys";
import { designWithCategoryRenames } from "../storefront/categoryLinks";
import { OptionsPanel, StorePagePanel, storePageList, storePageT, type StorePage, PageLookNow, PreviewProducts, HomeShopNow, SampleProducts, StoreColorNow, UsingTheme, TextColorNow, PagesPanel, ProductPicturePanel, TextsPanel, okEmail, okPhone, okSocial, type Draft, type Focus, type OptionsScreen, type Update } from "./panels";
import { hasStoreContact, pageAccess, visibleLength } from "../safe";
import { SellNeeds, useSellReady } from "../ReadyToSell";
import { usePublicSettings } from "../platformPublic";
import { changed, withFields } from "../store/apply";
import type { Outcome } from "../store/backend";
import type { Kinds } from "../store/kinds";
import { change, closedByFirstDesign, kindNow, reload as reloadKinds, setItem, useKind } from "../store/memory";
import { STEP } from "../store/setup";
import { KindFailed, notKept } from "../store/words";
import type { Design } from "../storefront/sections";

/* What can stop a save. The last five live in the footer (its contact form, and its social accounts). */
type Problem = "name" | "color" | "background" | "text" | "email" | "social" | "whatsapp" | "phone" | "contact";
const footerProblem = { email: "email", whatsapp: "whatsapp", phone: "phone", contact: "phone" } as const;
import { readProducts, StoreShownIn, useStoreLists, type StoreProduct } from "../storefront/useStoreData";
import type { SectionConfig, StorefrontConfig } from "../storefront/config";
import type { Lang } from "../content";
import { shownMobile } from "../phone";
import { withSetupFill } from "./setupFill";
import { savedPhone } from "../safeAccount";
import { canSendPictures, keepPicture } from "../media";
import { picturesIn, swapKnown } from "../mediaRules";
import { keptInBrowser, picturesReading, pictureWaitWords, tooBigToKeepMoving } from "./image";
import { onHandOver } from "../oneTab";
import { BACKGROUND_WAITS, DESIGN_CHANGED_ELSEWHERE, DESIGN_TOO_BIG, pictureSavesHeld, SAVE_REFUSED, SAVE_WAITING, THEME_NOT_BOUGHT, VIDEO_HELD } from "../serverSync";
import { SAVED_CLOSE_MS, StatefulButton } from "../StatefulButton";
import { useSendSave } from "../useSendSave";
import { usePageTitle } from "../pageTitle";
import { leaveAsking, leaveFirst, releaseLeave, useLeaveGuard } from "../leaveGuard";
import { LeaveAsk } from "../LeaveAsk";
import { askOnBack, dropLeaveStep, onLeaveStep } from "../leaveStep";
import { staffStorePage } from "../staffStore";
import { NAME_MAX } from "../themes";

/* The design as text for "is anything changed?": keys in one order, and what draws the same as nothing (a value taken away, an
   empty group of settings, words left empty in both languages) left out, so a value changed and then put back by hand is no change */
const isBlankWords = (o: Record<string, unknown>) => {
  const k = Object.keys(o);
  return k.length === 2 && o.en === "" && o.ar === "";
};
/* a cover whose one background is the store's color draws the same as one with none (left so by a cancelled new picture) */
const isNoBackground = (x: unknown) => {
  const b = Array.isArray(x) && x.length === 1 ? (x[0] as { kind?: string; color?: string; image?: string } | null) : null;
  return b?.kind === "color" && !b.color && !b.image;
};
function sameAs(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sameAs);
  if (!v || typeof v !== "object") return v;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(v).sort()) {
    const x = sameAs((v as Record<string, unknown>)[k]);
    if (x === undefined || (k === "backgrounds" && isNoBackground(x))) continue;
    if (x && typeof x === "object" && !Array.isArray(x) && (!Object.keys(x).length || isBlankWords(x as Record<string, unknown>))) continue;
    out[k] = x;
  }
  return out;
}
const designText = (d: unknown) => JSON.stringify(sameAs(d));

const ico = { viewBox: "0 0 24 24", className: "h-5 w-5", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

/* The switch that fills the preview with sample products (see sampleChoice) */
const SAMPLE_WORDS = {
  en: { label: "Preview with sample products", hint: "Only in this preview. They are never saved or shown in your store." },
  ar: { label: "معاينة بمنتجات تجريبية", hint: "في هذه المعاينة فقط، ولا تُحفظ ولا تظهر في متجرك." },
};

const railIcons = {
  collapse: <svg {...ico}><path d="M4 7h16M4 12h10M4 17h16" /></svg>,
  pages: <svg {...ico}><rect x="4" y="3" width="16" height="18" rx="2.500" /><path d="M8 8h8M8 12h8M8 16h5" /></svg>,
  identity: <svg {...ico}><path d="M4 9 5.500 4h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6" /></svg>,
  texts: <svg {...ico}><path d="M5 6h14M12 6v13M9 19h6" /></svg>,
  options: <svg {...ico}><path d="M12 3a9 9 0 1 0 0 18c1.100 0 1.500-.8 1.200-1.600-.4-1 .2-2 1.300-2H17a4 4 0 0 0 4-4c0-5-4-10.400-9-10.400Z" /><circle cx="7.500" cy="11" r="1" /><circle cx="10.500" cy="7" r="1" /><circle cx="15.500" cy="7.500" r="1" /></svg>,
  more: <svg {...ico}><circle cx="5" cy="12" r="1.200" /><circle cx="12" cy="12" r="1.200" /><circle cx="19" cy="12" r="1.200" /></svg>,
  eye: <svg {...ico}><path d="M2 12s3.500-6 10-6 10 6 10 6-3.500 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.500" /></svg>,
  back: <svg {...ico}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>,
  chevron: <svg {...ico} className="h-4 w-4"><path d="m6 9 6 6 6-6" /></svg>,
  undo: <svg {...ico} className="h-4 w-4"><path d="M9 14 4 9l5-5M4 9h10.500a5.500 5.500 0 0 1 0 11H11" /></svg>,
  redo: <svg {...ico} className="h-4 w-4"><path d="m15 14 5-5-5-5M20 9H9.500a5.500 5.500 0 0 0 0 11H13" /></svg>,
  check: <svg {...ico} className="h-4 w-4" strokeWidth={2.2}><path d="m5 12.500 4.500 4.500L19 7" /></svg>,
  /* save: an arrow down into a tray */
  save: <svg {...ico} className="h-4 w-4" strokeWidth={2}><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>,
  /* back to the original: an arrow turning back */
  reset: <svg {...ico} className="h-4 w-4"><path d="M4 12a8 8 0 1 0 2.300-5.700M4 4v4.500h4.500" /></svg>,
  /* keep this design as a theme */
  bookmark: <svg {...ico} className="h-4 w-4"><path d="M7 4h10v16l-5-3.500L7 20V4Z" /></svg>,
  /* opens in a new tab */
  external: <svg {...ico} className="h-4 w-4"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>,
};

/* Texts of the top bar that live only in this file */
const barText = {
  en: {
    undo: "Undo (Ctrl+Z)",
    redo: "Redo (Ctrl+Shift+Z)",
    savedExcept: "Everything was saved except looks from themes you haven't bought",
    elsewhere: "Not saved: this store design was changed in another window or device after you opened it here. Your changes are still here.",
    elsewhereStaff: "Not saved: another staff member changed this design after you opened it here. Your changes are still here.",
    loadNewest: "Load the newest design",
    keepMine: "Save mine over it",
    restored: "We brought back changes you didn't save. Your store still shows the saved design until you save.",
    restoreShort: "Restore",
    restoredKeep: "Keep them",
    restoredDrop: "Throw them away",
  },
  ar: {
    undo: "تراجع (Ctrl+Z)",
    redo: "إعادة (Ctrl+Shift+Z)",
    savedExcept: "حُفظ كل شيء، ما عدا أشكال الثيمات غير المشتراة",
    elsewhere: "لم يُحفظ: تغيّر تصميم المتجر من نافذة أو جهاز آخر بعد أن فتحته هنا. تعديلاتك ما زالت هنا.",
    elsewhereStaff: "لم يُحفظ: غيّر أحد أعضاء الفريق هذا التصميم بعد أن فتحته هنا. تعديلاتك ما زالت هنا.",
    loadNewest: "اعرض أحدث تصميم",
    keepMine: "احفظ تصميمي فوقه",
    restored: "رجّعنا تعديلات لم تحفظها. متجرك يعرض التصميم المحفوظ حتى تحفظ.",
    restoreShort: "استعادة",
    restoredKeep: "أبقِها",
    restoredDrop: "تجاهلها",
  },
};

/* ?theme= (a theme being tried) taken out of the address, with nothing loaded again */
function dropThemeAddress() {
  const q = new URLSearchParams(window.location.search);
  if (!q.has("theme")) return;
  q.delete("theme");
  const rest = q.toString();
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest ? `?${rest}` : ""}${window.location.hash}`);
}

type Tab = "pages" | "identity" | "options" | "texts";

/* the settings panel's width on a big screen (px): the usual one, and how narrow and wide he can drag it */
const PANEL_W = 320;
const PANEL_MIN = 288;
const PANEL_MAX = 640;
const PANEL_KEY = "bastah-designer-panel";

/** Where two designs differ, as paths ("config.footer.about"). `leaf` says what kind of value changed there:
    "text", "number", or null when it is not a single value (a toggle, a list that grew or shrank, a part added or removed). */
function changedPaths(a: unknown, b: unknown, path = "", out: { path: string; leaf: "text" | "number" | null }[] = []) {
  if (a === b || out.length > 12) return out;
  if (a && b && typeof a === "object" && typeof b === "object" && Array.isArray(a) === Array.isArray(b) && !(Array.isArray(a) && a.length !== (b as unknown[]).length)) {
    const x = a as Record<string, unknown>;
    const y = b as Record<string, unknown>;
    for (const k of Array.from(new Set([...Object.keys(x), ...Object.keys(y)]))) changedPaths(x[k], y[k], `${path}.${k}`, out);
    return out;
  }
  out.push({ path, leaf: typeof a === "string" && typeof b === "string" ? "text" : typeof a === "number" && typeof b === "number" ? "number" : null });
  return out;
}

/* Work he left before it could be saved (the store name or a contact number was missing, or the store could not sell yet),
   so the store does not go live with it; the designer opens on it next time, and a real save or "leave without saving"
   clears it. A design the server did not keep because the store was not ready to sell is kept here too (serverSync.ts
   keepRefusedDesign), without the store's name and contact: those come from the setup, as when the designer opens. */
const DRAFT_KEY = "seen-design-draft";
/* the page of the store the preview shows, for this tab only (sessionStorage): an info page's id, or one of the store's
   other pages (the page menu's: product, cart, category, search ...); neither is the home page */
const VIEW_KEY = "seen-design-view";
const STORE_PAGES: readonly StorePage[] = ["product", "cart", "checkout", "thanks", "category", "search", "searchNone", "notFound"];
type KeptView = { page: number | null; view: StorePage | null };
function readView(): KeptView | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(VIEW_KEY) ?? "null") as Partial<KeptView> | null;
    if (!v || typeof v !== "object") return null;
    return {
      page: typeof v.page === "number" && Number.isFinite(v.page) ? v.page : null,
      view: STORE_PAGES.includes(v.view as StorePage) ? (v.view as StorePage) : null,
    };
  } catch {
    return null;
  }
}
function keepView(v: KeptView) {
  try {
    if (v.page === null && v.view === null) sessionStorage.removeItem(VIEW_KEY);
    else sessionStorage.setItem(VIEW_KEY, JSON.stringify(v));
  } catch {
    /* storage blocked: the designer opens on the home page */
  }
}
function loadDraft():(Omit<Draft, "identity"> & { identity?: Draft["identity"] }) | null {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");
    return d && typeof d === "object" && d.config && typeof d.config === "object" && (d.identity === undefined || (d.identity && typeof d.identity === "object")) ? d : null;
  } catch {
    return null;
  }
}
/* Beside the design, every keep of the draft writes the setup's WhatsApp it was kept against (setupFill.ts
   withSetupFill): a WhatsApp he removed stays removed when the draft opens again, and one changed in the setup since still
   reaches it. The setup's own copy changes only with a real Save (the footer's then) or the setup's Service step. */
const WA_BASE = "setupWhatsapp";
const waBase = (setup: SavedSetup | null = loadSetup()) => ({ [WA_BASE]: setup?.whatsapp ?? "" });
function keepDraft(d: Draft | null) {
  try {
    if (d) localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...storedDraft(d), ...waBase() }));
    else localStorage.removeItem(DRAFT_KEY);
    return true;
  } catch {
    return false;
  }
}

/* the store's name, description, colour and phone as the setup has them (the store name is only what he typed himself,
   in setup or here, never his own name from signup) */
function setupIdentity(s: Pick<SavedSetup, "name" | "description" | "descriptionEn" | "color" | "phone" | "whatsapp"> | null): Draft["identity"] {
  return { name: s?.name ?? "", description: s?.description ?? "", descriptionEn: s?.descriptionEn ?? "", color: s?.color ?? "#ae72ff", phone: shownMobile(s?.phone || (s?.whatsapp === undefined ? accountPhone() : "")) };
}

function initial(): Draft {
  const s = loadSetup();
  /* the store language picked in setup before any design was made goes on the one made here (storage.ts pendingDraftLanguage) */
  const made = loadConfig();
  const lang = pendingDraftLanguage();
  const config = lang ? { ...made, header: headerWithLanguage(made.header, lang) } : made;
  /* what the setup gave fills the design, until the design has its own (setupFill.ts: the WhatsApp number) */
  return { config: withSetupFill(config, s), identity: setupIdentity(s) };
}

/* THE SETUP BESIDE THE DESIGN: what he types in Store identity, and the footer's WhatsApp, are fields of his setup and go
   there as changes (store/memory.ts). `seen`: the setup as his typing here started from it, so only what differs from it is
   sent. `onWay`: the setup as each change still on its way leaves it; they go one after the other, each on what the one
   before it left. */
type Setup = Kinds["setup"];
let seen: Setup | null = null;
let onWay: Setup[] = [];
let line: Promise<Outcome> = Promise.resolve({ result: "ok", data: {} });
export const setupFrom = (now: Setup | null) => void (seen = now);
/* `make`: the setup with what he typed in it */
function sendSetup(make: (s: Setup) => Setup) {
  const last = onWay[onWay.length - 1] ?? seen;
  const diff = last && changed("setup", last, make(last));
  if (!diff) return;
  const left = withFields("setup", last, diff.set);
  onWay.push(left);
  line = line.then(async () => {
    const saw = seen ?? last;
    const mine = changed("setup", saw, make(saw))?.set ?? {};
    const r = await change("setup", saw, { ...saw, ...mine });
    if (r.result === "ok") seen = withFields("setup", saw, mine);
    /* changed elsewhere: his next Save goes over what is there now */
    const now = r.result === "changed" ? kindNow("setup") : null;
    if (now) seen = withFields("setup", saw, Object.fromEntries((Object.keys(mine) as (keyof Setup)[]).map((k) => [k, now[k]])));
    onWay = onWay.filter((x) => x !== left);
    if (r.result === "ok" && !onWay.length) draftOnSetup();
    return r;
  });
}
/* what becomes of those on their way; null: none is */
export const setupSent = () => (onWay.length ? line : null);

/* Store identity as a draft keeps it, with `base`, the setup's values it was kept against, and `sent`, what the changes on
   their way make of them (see keepWork). `saved`: the design it is with is on the store, only these words were still on
   their way */
type KeptIdentity = Draft["identity"] & { base?: Draft["identity"]; sent?: Draft["identity"][]; saved?: true };
const keptIdentity = (id: Draft["identity"]): KeptIdentity => ({ ...id, base: setupIdentity(seen), ...(onWay.length ? { sent: onWay.map(setupIdentity) } : {}) });
/* the setup has what was sent: the kept draft is on that now, or has nothing left to keep */
function draftOnSetup() {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as { identity?: KeptIdentity } | null;
    if (!d?.identity?.sent) return;
    if (d.identity.saved) return void keepDraft(null);
    const { sent: _sent, ...identity } = d.identity;
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...d, identity: { ...identity, base: setupIdentity(seen) } }));
  } catch {
    /* storage blocked: the draft stays as it was kept */
  }
}
const IDENTITY_FIELDS = ["name", "description", "descriptionEn", "color", "phone"] as const;

/* Which Store identity fields the setup can take as they are: only what the designer's own Save accepts (firstProblem):
   a name of 2 letters or more, a colour that is a colour, a phone that is a Jordan number (or none), and the store still
   reachable by phone or WhatsApp with the setup's WhatsApp (the setup keeps its own until the real Save) */
function setupTakes(id: Draft["identity"], s: Setup): Record<(typeof IDENTITY_FIELDS)[number], boolean> {
  return {
    name: visibleLength(id.name) >= 2,
    description: true,
    descriptionEn: true,
    color: HEX.test(id.color),
    phone: okPhone(id.phone) && hasStoreContact(id.phone, s.whatsapp ?? ""),
  };
}

/* Keeps his work as the draft; false when this browser could not. A store not live yet has its name, description, colour
   and phone in the setup, which the setup page changes too: what he changed in Store identity here is sent there (only
   what passes the Save's checks, setupTakes), so the setup never gets a cleared name or half a phone number while its step
   still counts as done. The draft is written first and keeps Store identity with the setup's values it was kept against
   (`base`, `sent`): on reopening, a field comes back from the draft only while the setup still has one of those, so words
   that were not kept are still offered, and an older draft never brings back a name or colour over one set in the setup
   since. A live store's draft keeps them with the design, unsaved until its Save. */
function keepWork(d: Draft): boolean {
  if (storeIsLive() || !seen || !loadSetup()) return keepDraft(d);
  const id = d.identity;
  sendSetup((s) => {
    const was = setupIdentity(s);
    const ok = setupTakes(id, s);
    return {
      ...s,
      ...(id.name !== was.name && ok.name ? { name: id.name.trim() } : {}),
      ...(id.description !== was.description && ok.description ? { description: id.description.trim() } : {}),
      ...((id.descriptionEn ?? "") !== was.descriptionEn && ok.descriptionEn ? { descriptionEn: (id.descriptionEn ?? "").trim() } : {}),
      ...(id.color !== was.color && ok.color ? { color: id.color } : {}),
      ...(id.phone !== was.phone && ok.phone ? { phone: savedPhone(id.phone) } : {}),
    };
  });
  return keepDraft({ ...d, identity: keptIdentity(id) });
}

/* Store identity when a draft kept beside the setup opens: the setup's, except a field the draft kept against the value the
   setup still has (a name too short, a phone number not finished, words that were not kept: keepWork) */
export function identityFromDraft(kept: KeptIdentity | undefined, setup: Draft["identity"]): Draft["identity"] {
  const base = kept?.base;
  if (!kept || !base || typeof base !== "object") return setup;
  const from = [base, ...(Array.isArray(kept.sent) ? kept.sent : [])];
  const out = { ...setup };
  for (const f of IDENTITY_FIELDS) if (typeof kept[f] === "string" && from.some((x) => x?.[f] === setup[f])) out[f] = kept[f];
  return out;
}

/* Store identity without what the draft keeps beside it (`base`) */
const plainIdentity = (k: KeptIdentity): Draft["identity"] => ({ name: k.name, description: k.description, descriptionEn: k.descriptionEn ?? "", color: k.color, phone: k.phone });

/* The draft without its unsaved pages (they were just saved, or he is leaving them) */
function withoutPages(d: Draft): Draft {
  if (!d.pages) return d;
  const { pages: _gone, ...rest } = d;
  return rest;
}
/* His pages in the draft are the saved pages with his changes on top. The saved pages they were made from are remembered
   by the list (so Undo and Redo keep theirs): what he changed is told from what the Info pages dashboard changed since,
   and only his changes are kept and saved, on top of the pages saved then (a page added or changed there since stays). */
const pagesFrom = new WeakMap<InfoPage[], InfoPage[]>();
/* a list of his pages made from the draft `d`'s (or from the saved pages, when it has none yet) */
function pagesMade(d: Draft, list: InfoPage[]): InfoPage[] {
  pagesFrom.set(list, (d.pages && pagesFrom.get(d.pages)) || loadSavedPages());
  return list;
}
/* his changes in a list of his pages (the pages it was made from not known: no page counts as deleted, so a page added
   since is never taken away) */
function changesOf(pages: InfoPage[]): PageChanges {
  const from = pagesFrom.get(pages);
  return from ? pageChanges(pages, from) : pageChanges(pages, loadSavedPages(), false);
}
/* his pages on top of the pages saved now (for the Save and the preview) */
const pagesNow = (pages: InfoPage[]): InfoPage[] => withPageChanges(loadSavedPages(), changesOf(pages));
/* the draft as this browser keeps it: his changes to the pages, never a whole copy of them */
function storedDraft(d: Draft) {
  if (!d.pages) return d;
  const { pages, ...rest } = d;
  return { ...rest, pageChanges: changesOf(pages) };
}
/* The unsaved pages a kept draft brings back: his changes (checked like the saved pages, safeDesign.ts) on top of the
   pages saved now. An older draft kept the whole list: the pages in it that differ from the saved ones count as his
   changes, and none as deleted (a page added since it was kept stays). */
function keptPages(left: { pages?: unknown; pageChanges?: unknown }): InfoPage[] | undefined {
  const saved = loadSavedPages();
  const changes = keptPageChanges(left, saved);
  if (!changes) return undefined;
  const list = withPageChanges(saved, changes);
  if (JSON.stringify(list) === JSON.stringify(saved)) return undefined;
  pagesFrom.set(list, saved);
  return list;
}

/* "Leave without saving": the draft goes back to the one he last saved. A store not live yet keeps the Store identity its
   draft has (with the setup values it was kept against, keepWork) rather than this page's copy, which has none. His
   pages stay as that draft keeps them (his changes, with the pages he deleted): `d` is a copy read back from text, whose
   pages no longer know the saved pages they were made from, so a deleted page would come back. */
function keepSavedDraft(d: Draft | null) {
  const stored = d ? (loadDraft() as (ReturnType<typeof loadDraft> & { pageChanges?: unknown; pages?: unknown; [WA_BASE]?: unknown }) | null) : null;
  const left = d && !storeIsLive() && loadSetup() ? stored : null;
  const next = d && left?.identity ? { ...d, identity: left.identity } : d;
  /* the WhatsApp of the setup that draft was kept against stays its own (setupFill.ts) */
  const base = typeof stored?.[WA_BASE] === "string" ? { [WA_BASE]: stored[WA_BASE] } : waBase();
  if (!next?.pages || !stored || (stored.pageChanges === undefined && stored.pages === undefined)) {
    if (!next) return keepDraft(null);
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...storedDraft(next), ...base }));
      return true;
    } catch {
      return false;
    }
  }
  const { pages: _pages, ...rest } = next;
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...rest, ...(stored.pageChanges !== undefined ? { pageChanges: stored.pageChanges } : { pages: stored.pages }), ...base }));
    return true;
  } catch {
    return false;
  }
}

/* The same, wherever the designer keeps a draft (Save, leaving, another tab taking over): on a store not live yet the
   draft is his store's design, so a theme of his own in use keeps what he made too, as the store's Save does (without the
   looks of themes he has not bought). A live store's draft is not saved yet: its theme stays. */
export function keepWorkAndTheme(d: Draft, trying: boolean): boolean {
  if (!keepWork(d)) return false;
  if (!trying && !storeIsLive()) keepActiveLook(withoutUnboughtLooks(d.config));
  return true;
}

export function Designer() {
  /* the starter template (/design?template=1) and a theme made in Diwan (/design?catalog=<id>) are staff work, never locked by the tour */
  setOwnCopy(typeof window !== "undefined" && (new URLSearchParams(window.location.search).get("template") === "1" || !!new URLSearchParams(window.location.search).get("catalog")));
  useEffect(() => () => setOwnCopy(false), []);
  const { lang, setLang } = usePrefs();
  const t = dc[lang];
  const tb = barText[lang];
  const router = useRouter();

  const [draft, setDraft] = useState<Draft | null>(null);
  /* Ctrl+Z takes back the last edit, Ctrl+Shift+Z (or Ctrl+Y) puts it back. Typing in one field (or dragging one slider) is one step;
     moving on to another field starts the next one. */
  const draftRef = useRef<Draft | null>(null);
  draftRef.current = draft;
  /* His changes to the store's pages (text, blocks, a new page, a deleted one) stay in the draft until Save, like the rest
     of the design: while the designer is open, the pages are read from the draft and written to it (InfoPages.tsx) */
  const pagesWrite = useRef<((list: InfoPage[]) => void) | null>(null);
  useEffect(() => {
    setDesignerPages(() => draftRef.current?.pages, (list) => pagesWrite.current?.(list));
    return () => setDesignerPages(null, null);
  }, []);
  /* `key`: the field the last step is still typing in (null: the next change is a step of its own); `tick`: changes made by one click together */
  /* `el`: the box the last step was typed in (typing on in the same box stays that step, even when its first letter also
     made what it is written in, such as the first change to a page's text) */
  /* `at`: when the last step was typed (typing again after a pause starts a step of its own) */
  /* `hand`: the drag or the cut of a picture it was part of, all of it one step (hand.ts) */
  const hist = useRef<Steps<Draft>>({ past: [], future: [], key: null, tick: false });
  useEffect(() => watchPointer(window), []);
  /* the background files its Undo steps can bring back stay in this browser while it is open */
  useEffect(() => holdDesignerFiles(), []);
  /* a cut of a picture he cancelled leaves no step behind */
  useEffect(
    () =>
      onCutCancel((hand) => {
        const cur = draftRef.current;
        const was = cur && dropCut(hist.current, cur, hand, (a, b) => designText(a) === designText(b));
        if (!was) return;
        draftRef.current = was;
        setDraft(was);
      }),
    [],
  );
  /* Each edit of a box is its own Undo step: leaving the box ends the step it was typing (a number box changed, left, then
     changed again was one step, so one Undo took back both) */
  useEffect(() => {
    const end = () => {
      hist.current.key = null;
      hist.current.el = null;
    };
    document.addEventListener("focusout", end);
    return () => document.removeEventListener("focusout", end);
  }, []);
  /* The last change was typing a text: the preview follows a moment later instead of on every key (see Preview) */
  const [typing, setTyping] = useState(false);
  const [saved, setSaved] = useState("");
  const [tab, setTab] = useState<Tab>("pages");
  /* asks the design options to open one of its screens (a new n each time it is asked; null when a rail button was pressed) */
  const [optionsAsk, setOptionsAsk] = useState<{ screen: OptionsScreen; n: number } | null>(null);
  const [panelOpen, setPanelOpenRaw] = useState(true);
  /* the panel's width on a big screen: he can drag its edge; remembered on this computer */
  const [panelW, setPanelW] = useState(PANEL_W);
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(PANEL_KEY));
      if (saved) setPanelW(Math.min(PANEL_MAX, Math.max(PANEL_MIN, saved)));
    } catch {
      /* storage blocked: the usual width */
    }
  }, []);
  const sizePanel = useCallback((w: number) => {
    const next = Math.round(Math.min(PANEL_MAX, Math.max(PANEL_MIN, w)));
    setPanelW(next);
    try {
      localStorage.setItem(PANEL_KEY, String(next));
    } catch {
      /* storage blocked: it lasts for this visit */
    }
  }, []);
  /* the panel itself: while its edge is dragged, its width is set on it directly (once a frame), and the page draws
     again and the width is remembered only when the drag ends */
  const panelAside = useRef<HTMLElement>(null);
  /* dragging the edge: in Arabic the panel is on the right, so moving left makes it wider. The handle holds the pointer
     (pointer capture), so the drag always ends: let go anywhere, the browser taking the pointer away, or the handle
     losing it */
  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const handle = e.currentTarget;
    const id = e.pointerId;
    const rtl = getComputedStyle(handle).direction === "rtl";
    const x0 = e.clientX, w0 = panelW;
    const widthAt = (x: number) => Math.round(Math.min(PANEL_MAX, Math.max(PANEL_MIN, w0 + (rtl ? x0 - x : x - x0))));
    let w = w0;
    let frame = 0;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      w = widthAt(ev.clientX);
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        panelAside.current?.style.setProperty("--panel-w", `${w}px`);
      });
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      handle.removeEventListener("lostpointercapture", end);
      if (frame) cancelAnimationFrame(frame);
      /* where the drag ended, even back where it started (React's own value would not change then) */
      panelAside.current?.style.setProperty("--panel-w", `${w}px`);
      if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      if (w !== w0) sizePanel(w);
    };
    try {
      handle.setPointerCapture(id);
    } catch {
      /* the pointer is already gone: no drag */
      return;
    }
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
    handle.addEventListener("lostpointercapture", end);
  };
  /* On a phone or a tablet (under 1024px) the panel takes the whole height and the store is shown instead of it, by the Settings / Preview switch.
     Anything that opens the panel (a tap on the store, a rail button) brings the settings back. */
  const [phoneStore, setPhoneStore] = useState(false);
  /* the store shown as a phone shows it (PhoneView.tsx), instead of the computer canvas where clicks edit */
  const [phoneView, setPhoneView] = useState(false);
  const setPanelOpen = (v: boolean | ((o: boolean) => boolean)) => {
    setPanelOpenRaw(v);
    if (v === true) setPhoneStore(false);
  };
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(max-width: 1023px)");
    const on = () => setPhone(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  const [editing, setEditingRaw] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<Focus>(null);
  const [pagesMenu, setPagesMenu] = useState(false);
  /* The dialog that makes a page of the store */
  const [makingPage, setMakingPage] = useState(false);
  /* The page of the store open in the preview and in the side panel (null: the home page) */
  const [openedPage, setOpenedPage] = useState<number | null>(null);
  const [pagesVersion, setPagesVersion] = useState(0);
  /* One of the store's other pages open in the preview and in the side panel (the page menu): the product page (the first
     product's), the cart and its checkout steps, a category, the search results, the page not found (null: none) */
  const [sysView, setSysView] = useState<StorePage | null>(null);
  const productView = sysView === "product";
  /* the product whose page the preview shows (null: the newest); only on screen, never saved */
  const [previewProduct, setPreviewProduct] = useState<number | null>(null);
  const cartView = sysView === "cart" || sysView === "checkout" || sysView === "thanks";
  /* the page whose own blocks are being edited (the search with no results shares the search results' blocks) */
  const blockPage: BlockPage | null = sysView === "product" || sysView === "category" || sysView === "search" ? sysView : sysView === "searchNone" ? "search" : null;
  /* the sidebar settings are open: the store shows its sidebar open, to see the changes live */
  const [menuView, setMenuView] = useState(false);
  const onSub = useCallback((sub: string | null) => setMenuView(sub === "sidebarSettings"), []);
  const showCartPage = useCallback(() => { setOpenedPage(null); setSysView((v) => (v === "cart" || v === "checkout" || v === "thanks" ? v : "cart")); }, []);
  /* The page asked about in the trash question of the page menu */
  const [delAsk, setDelAsk] = useState<number | null>(null);
  /* The page open in the designer, with its elements */
  const draftPages = draft?.pages;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pageRec = useMemo(() => (openedPage === null ? null : loadPages().find((p) => p.id === openedPage) ?? null), [openedPage, pagesVersion, draftPages]);
  /* the draft's pages changed (an edit, undo, redo): the page list, the link lists and the preview read them again */
  const pagesSeen = useRef(draftPages);
  useEffect(() => {
    if (pagesSeen.current === draftPages) return;
    pagesSeen.current = draftPages;
    setPagesVersion((v) => v + 1);
    window.dispatchEvent(new Event("storage"));
  }, [draftPages]);
  /* A click in the preview on the header, the footer or the product cards edits the whole store, even while a page is open */
  const [pagePanel, setPagePanel] = useState(true);
  useEffect(() => {
    setEditingRaw(null);
    setPagePanel(true);
  }, [openedPage, sysView]);
  /* If the page open in the designer is gone (deleted from the menu or from the dashboard), go back to the home page */
  useEffect(() => {
    if (openedPage !== null && !loadPages().some((p) => p.id === openedPage)) setOpenedPage(null);
  }, [openedPage, pagesVersion]);
  /* The page shown in the preview is kept for this tab (VIEW_KEY), so the designer opens on it again after a reload or
     after signing in again (accounts.ts sends a signed-out tab to sign in and back here), never back on the home page */
  const viewRead = useRef(false);
  useEffect(() => {
    if (viewRead.current) return;
    viewRead.current = true;
    const v = readView();
    if (!v) return;
    if (typeof v.page === "number") setOpenedPage(v.page);
    else if (v.view) setSysView(v.view);
  }, []);
  useEffect(() => {
    if (!viewRead.current) return;
    keepView({ page: openedPage, view: sysView });
  }, [openedPage, sysView]);
  const [moreMenu, setMoreMenu] = useState(false);
  /* A "are you sure?" asked in the page (never the browser's own window): what it asks, the button that goes on, and what
     that does. Cancel has the focus first. */
  const [ask, setAsk] = useState<{ text: string; yes: string; run: () => void } | null>(null);
  /* The name being typed to save this design as a theme (null: the form is closed) */
  const [themeName, setThemeName] = useState<string | null>(null);
  /* The name of the theme in use, as My themes shows it (his own name for it, a saved design's name, or the theme's) */
  const [activeTheme, setActiveTheme] = useState("");
  /* the theme this page is (or is built over): the options of a theme show only while that theme is used */
  const [usingTheme, setUsingTheme] = useState("");
  /* read again whenever the design on screen becomes the store's own once more (see "Load the newest design") */
  const showThemeInUse = useCallback(() => {
    /* the starter template or a Diwan theme: not the theme of the merchant signed in here */
    if (staffStorePage()) return setUsingTheme(defaultTheme.id);
    const s = loadThemeState();
    const id = s.active;
    setActiveTheme(s.names?.[id] || s.custom.find((c) => c.id === id)?.name || findTheme(id)?.name[lang] || "");
    setUsingTheme(baseTheme(id));
  }, [lang]);
  useEffect(showThemeInUse, [showThemeInUse]);
  const [sample, setSample] = useState(false);
  /* whether the store has products of its own (it has, while they are not known) */
  const ownProducts = useStoreLists().products;
  const hasOwnProducts = !staffStorePage() && (ownProducts.state !== "ready" || ownProducts.shown.some((p) => !p.deletedAt));
  /* /design?template=1: the admin edits the starter template, the default design that every new store begins with */
  const [templateMode, setTemplateMode] = useState(false);
  /* the server did not keep the last save of the starter template */
  const [templateErr, setTemplateErr] = useState(false);
  /* the starter template or Diwan theme: the version the work here started from, the newer one another staff member
     saved meanwhile (the bar lets him choose, as `elsewhere` does for a store), and the saves on their way, one after
     another so each names the version the one before it made */
  const staffVersion = useRef<string | undefined>(undefined);
  const [staffNewer, setStaffNewer] = useState<StaffDesign | null>(null);
  const staffSending = useRef<{ n: number; last: Promise<boolean> }>({ n: 0, last: Promise.resolve(true) });
  const sendStaff = (send: () => Promise<StaffSave>): Promise<boolean> => {
    const q = staffSending.current;
    q.n++;
    return (q.last = q.last.then(send).then((r) => {
      q.n--;
      if (r.ok) staffVersion.current = r.version;
      else if (r.newer) {
        const { config, version } = r.newer;
        setStaffNewer(r.newer);
        /* compared with what is saved now, so his work counts as not saved */
        setSaved((s0) => (s0 ? JSON.stringify({ ...(JSON.parse(s0) as Draft), config }) : s0));
        if (!catalogTheme) keepTemplateCopy(version ? config : null);
      }
      return r.ok;
    }));
  };
  /* a store with no design of its own opens once this page has the server's starter template (see the effect below) */
  const [templateFresh, setTemplateFresh] = useState(false);
  /* /design?catalog=<id>: staff edit the design of a theme made in Diwan (the theme store's list). It works like the
     starter template (templateMode), but it is saved to that theme on the server. */
  const [catalogTheme, setCatalogTheme] = useState<{ id: string; name: string } | null>(null);
  const [exiting, setExiting] = useState(false);
  const [, setShowErrors] = useState(false);
  const [attn, setAttn] = useState<{ id: Problem; tab: Tab; n: number } | null>(null);
  const [flash, setFlash] = useState<"saved" | "savedExcept" | "errors" | "full" | "demo" | "theme" | "themeFail" | "empty" | null>(null);
  /* the top bar's Save shows the design reaching the server (StatefulButton.tsx) */
  const saving = useSendSave();
  /* the More menu's "Save as a theme" box: its Save shows the theme reaching the server, and the box closes once it says
     "Saved"; `themeKept`: the theme already kept from this box (its id and the name it was kept with), so Save again
     (after "Try again") only sends it again, renaming it first when he changed the name since (as My themes' namingKept) */
  const themeSave = useSendSave();
  const themeKept = useRef<{ id: string; title: string } | null>(null);
  /* a name he typed there is not lost by closing the box, the menu or the page (leaveGuard.ts) */
  const leaveName = useLeaveGuard(themeName !== null && themeName !== t.themeDefaultName && themeSave.state !== "success" && themeSave.state !== "loading");
  /* whether customers can see the store yet (it opens with its first save) */
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => setIsOpen(storeIsLive()), []);
  /* the work counted as saved is his draft, not a design on the store: a store not live yet keeps its saves there
     (saveAsDraft below) and opens on it next time, so "Leave without saving" goes back to that draft, never deletes it */
  const draftBase = useRef(false);
  /* saved but closed: the bar says so, not "Published". "ready": the setup's end left it closed and it was never opened
     (he opens it on his home page); "paused": he took it offline himself (the account menu's switch makes it live again) */
  const { value: pause, state: pauseRead } = useKind("pause");
  const closed = !pause.on ? null : pause.ready ? "ready" : "paused";
  /* Diwan's switch: whether the first save opens the store by itself (off: it stays closed until he opens it) */
  const autoOpen = usePublicSettings().setup_auto_open.on;
  /* The server did not keep the save that opened the store (it can't sell yet, app/api/store PUT "not-ready"): this
     browser no longer has the design (serverSync.ts takes the server's copy back, and keeps the design as the draft), so
     the store is not live here either, the bar says what is missing, and once it can sell, Save opens it with this design */
  useEffect(() => {
    const again = (e: Event) => {
      const key = e instanceof StorageEvent ? e.key : null;
      if (e.type === SAVE_REFUSED || key === null || storageEventIs(e, "seen-storefront")) setIsOpen(storeIsLive());
    };
    window.addEventListener("storage", again);
    window.addEventListener(SAVE_REFUSED, again);
    return () => {
      window.removeEventListener("storage", again);
      window.removeEventListener(SAVE_REFUSED, again);
    };
  }, []);
  /* His save of the design was not kept: the design was saved from another window or device since this page opened it
     (serverSync.ts DESIGN_CHANGED_ELSEWHERE, QA EDGE-035). The store keeps that newer design, and this browser has it
     now; his work stays on screen, counted as not saved (and kept as the draft, should he leave), and the bar says so
     and lets him choose: load the newest design (Undo brings his back), or save his own over it on purpose. */
  const [elsewhere, setElsewhere] = useState(false);
  /* A live store's designer opened on changes he left unsaved last time (the draft, loadDraft): the bar says so, so they
     never go live with his next Save by accident. Holds the saved design that "Throw them away" goes back to. */
  const [restored, setRestored] = useState<Draft | null>(null);
  useEffect(() => {
    const on = (e: Event) => {
      /* the starter template or a Diwan theme is not the store's design: the general note says it */
      if (templateMode) return;
      e.preventDefault();
      const newest = initial();
      newest.config = withoutUnboughtLooks(newest.config);
      setSaved(JSON.stringify(newest));
      setFlash(null);
      setElsewhere(true);
    };
    window.addEventListener(DESIGN_CHANGED_ELSEWHERE, on);
    return () => window.removeEventListener(DESIGN_CHANGED_ELSEWHERE, on);
  }, [templateMode]);
  /* His new page background could not be uploaded now, and the store keeps the one it has (serverSync.ts
     BACKGROUND_WAITS; SaveNotice.tsx says it): the new one stays on screen, counted as not saved. When he is leaving, it
     is kept as the draft instead. */
  useEffect(() => {
    if (templateMode) return;
    const on = (e: Event) => {
      if (leavingPage.current) return;
      const d = (e as CustomEvent<{ sent: string; kept: string }>).detail;
      let was: Draft["config"]["pageBackground"], kept: Draft["config"]["pageBackground"];
      try {
        was = designFrom(JSON.parse(d.sent)).pageBackground;
        kept = designFrom(JSON.parse(d.kept)).pageBackground;
      } catch {
        return;
      }
      e.preventDefault();
      setSaved((s0) => {
        const s = s0 ? (JSON.parse(s0) as Draft) : null;
        return s && s.config.pageBackground.media === was.media ? JSON.stringify({ ...s, config: { ...s.config, pageBackground: kept } }) : s0;
      });
      setFlash(null);
    };
    window.addEventListener(BACKGROUND_WAITS, on);
    return () => window.removeEventListener(BACKGROUND_WAITS, on);
  }, [templateMode]);
  /* The design, or the draft of a store not live yet, was refused for its size (serverSync.ts DESIGN_TOO_BIG; SaveNotice.tsx
     says it): his work stays on screen, counted as not saved against what the server has, so leaving asks. */
  useEffect(() => {
    if (templateMode) return;
    const on = (e: Event) => {
      if (leavingPage.current) return;
      const { key, kept } = (e as CustomEvent<{ key: string; kept: string | null }>).detail;
      /* a live store's draft is only what he left with: nothing here was saved as it */
      if (key === DRAFT_KEY && storeIsLive()) return;
      const was = initial();
      was.config = withoutUnboughtLooks(was.config);
      let onServer = key !== DRAFT_KEY;
      if (key === DRAFT_KEY && kept) {
        try {
          const d = JSON.parse(kept) as { config?: unknown };
          if (d.config) {
            was.config = lightPage(withoutUnboughtLooks(designFrom(d.config)));
            onServer = true;
          }
        } catch {
          /* no draft there */
        }
      }
      e.preventDefault();
      if (key !== DRAFT_KEY || !onServer) draftBase.current = false;
      setSaved(JSON.stringify(was));
      setFlash(null);
    };
    window.addEventListener(DESIGN_TOO_BIG, on);
    return () => window.removeEventListener(DESIGN_TOO_BIG, on);
  }, [templateMode]);
  /* whether the store can sell (safeOrder readyToSell): the first save, which opens the store, waits until it can */
  /* his own courier counts once Bastah approved its proof, as the server checks it (useSellReady proof) */
  const sell = useSellReady({ designSaving: true, proof: true });
  /* In the platform tour the designer can be opened and looked at, but nothing in it can be changed or uploaded */
  const [readOnly, setReadOnly] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  /* The side panel is one scrolling area for every tab. When a click in the preview opens a panel, it must start where that click
     belongs (the top, or the product card settings), not wherever the last panel was scrolled to. */
  const panelBox = useRef<HTMLDivElement>(null);
  const scrollPanel = (to: "top" | "cards" | "productPage" | "categoryPage") =>
    setTimeout(() => {
      const box = panelBox.current;
      if (!box) return;
      const el = to === "top" ? null : box.querySelector<HTMLElement>(`[data-section="${to}"]`);
      const top = el ? el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 8 : 0;
      box.scrollTo({ top, behavior: "auto" });
    }, 60);
  /* /design?theme=... opens the designer with a theme from the theme store loaded and ready to edit (kept only if he saves) */
  const [trying, setTrying] = useState<ThemeInfo | null>(null);
  /* Saved, that theme is the store's own: ?theme= leaves the address, or a reload would put the theme as it first came
     over his saved work. Once the extra step of the Back question below is gone (it takes its address with it). */
  const [tryKept, setTryKept] = useState(false);
  /* and once the server answered that it kept it, nothing is left to press Save for: the "trying a theme" badge goes */
  const [tryDone, setTryDone] = useState(false);
  /* The theme that was being tried in a step of the undo list that "Load the newest design" left behind (null: none was).
     The newest design is not the tried theme, so it is no longer tried; Undo back to his try-out tries that theme again,
     so its Save still names it (markThemeInUse) and still checks that it was bought. */
  const triedIn = useRef(new WeakMap<Draft, ThemeInfo | null>());
  /* The picture editor: the product whose picture was clicked in the preview (null: closed), and the points chosen for the sample products */
  const [pic, setPic] = useState<{ id: number; name: string; image: string; focus: { x: number; y: number } } | null>(null);
  const [focusOverrides, setFocusOverrides] = useState<Record<number, { x: number; y: number }>>({});
  const tryProducts = useMemo(
    () => (trying ? previewProducts(lang, trying).map((p) => (focusOverrides[p.id] ? { ...p, focus: focusOverrides[p.id] } : p)) : undefined),
    [trying, lang, focusOverrides],
  );
  const bar = useRef<HTMLDivElement>(null);
  /* the theme store's list (themes made in Diwan, their names and prices): this browser's copy at once, the server's after */
  useCatalog();
  /* which paid themes this store bought, from the server: a paid theme he has not bought can be tried, not saved */
  useEffect(() => void refreshThemeAccess(), []);

  usePageTitle(`${brandName(lang)} | ${t.title}`);

  /* his setup, which the design opens with (never in staff work on the starter template or a Diwan theme) */
  const setupRead = useKind("setup", !staffStorePage()).state;
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    /* the starter template is staff work (checked below and by the server), never locked by the platform tour */
    const catalogId = q.get("catalog");
    const catalog = catalogId && /^[a-z][a-z0-9-]{1,30}$/.test(catalogId) ? catalogId : null;
    const template = q.get("template") === "1" || !!catalog;
    const ro = template ? false : demoActive();
    /* A store with no design of its own starts from the starter template, which this browser only has a copy of (maybe
       none yet on this device, or an older one): it opens once the server's template is here, so the design he sees and
       then saves is the one Bastah's staff set (storage.ts templateReady). */
    if (!template && !ro && !templateFresh && !storeIsLive()) {
      void templateReady().then(() => setTemplateFresh(true));
      return;
    }
    if (!template && setupRead !== "ready") return;
    setupFrom(template ? null : kindNow("setup"));
    setReadOnly(ro);
    const d: Draft = template ? { config: loadTemplate() ?? defaultConfig, identity: setupIdentity(null) } : initial();
    /* a look of a theme he has not bought is never in his design (an older save, or one picked before they were hidden) */
    if (!template) d.config = withoutUnboughtLooks(d.config);
    const baseline = JSON.stringify(d);
    const themeId = !ro && !template ? q.get("theme") : null;
    const found = findTheme(themeId);
    /* A theme made in Diwan is only known once the theme store's list is here. On a first visit (no copy in this browser
       yet) wait for the server's list, so the link opens that theme instead of quietly opening his own design. */
    if (themeId && !found) {
      void refreshCatalog().then(() => begin(findTheme(themeId)));
      return;
    }
    begin(found);

    function begin(tryTheme: ThemeInfo | null) {
      /* The theme's look on his store: his contact details, socials and pages stay (see adoptTheme) */
      if (tryTheme) d.config = adoptTheme(d.config, tryTheme.build(lang, { samples: true, storeName: d.identity.name }));
      setTrying(tryTheme);
      setTemplateMode(template);
      /* Without his own products the template would look empty, so it is shown with sample products */
      setSample(template || q.get("sample") === "1");
      if (template) {
        /* Bastah's staff only (a Diwan session with the settings permission); the template itself comes from the server */
        void (async () => {
          const me = await fetch("/api/diwan/auth/me", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
          if (!me?.staff?.verified) return window.location.replace("/diwan/login");
          if (catalog) {
            /* a theme made in Diwan: its design comes from the server (the route checks the staff member may change themes) */
            const r = await fetch(`/api/diwan/themes/${catalog}/design`, { cache: "no-store" }).catch(() => null);
            const j = r?.ok ? await r.json().catch(() => null) : null;
            if (!j || j.result !== "ok") return window.location.replace("/diwan/themes");
            d.config = j.design ? designFrom(j.design) : defaultConfig;
            staffVersion.current = j.version;
            setCatalogTheme({ id: catalog, name: (lang === "ar" ? j.name?.ar : j.name?.en) || j.name?.en || j.name?.ar || catalog });
          } else {
            if (!me.staff.settings) return window.location.replace("/diwan");
            const now = await openTemplate();
            d.config = now.config;
            staffVersion.current = now.version;
          }
          setDraft(d);
          setSaved(JSON.stringify(d));
        })();
        return;
      }
      /* the unfinished work he left last time comes back, still unsaved (the store keeps what was saved before). A store
         not live yet has no design of its own to compare with: its draft is what he saved (Save as draft, a theme put on
         in My themes), so it opens as saved, and the first real Save puts it on the store. */
      const left = !ro && !tryTheme ? loadDraft() : null;
      if (left) {
        /* a store not live yet: its name, colour and contact come from the setup (see keepWork), never from an older
           draft; only a field the setup could not take comes back, while the setup still has what it was kept against */
        const own = storeIsLive() || !loadSetup();
        const pagesLeft = keptPages(left as { pages?: unknown; pageChanges?: unknown });
        /* the setup's values fill the draft as they fill a new design (setupFill.ts): a draft made outside the designer
           from the store's design (the setup's language step, a theme put on in My themes) never had them */
        const back: Draft = { config: withSetupFill(lightPage(withoutUnboughtLooks(left.config)), loadSetup(), (left as { [WA_BASE]?: unknown })[WA_BASE]), identity: own && !(left.identity as KeptIdentity | undefined)?.base ? (left.identity ? plainIdentity(left.identity) : d.identity) : identityFromDraft(left.identity, d.identity), ...(pagesLeft ? { pages: pagesLeft } : {}), ...(typeof left.theme === "string" && left.theme ? { theme: left.theme } : {}) };
        draftBase.current = !storeIsLive();
        setDraft(back);
        setSaved(JSON.stringify(draftBase.current ? back : d));
        if (!draftBase.current && designText(back) !== designText(d)) setRestored(d);
        return;
      }
      setDraft(d);
      setSaved(tryTheme ? baseline : JSON.stringify(d));
    }
    /* runs again when his setup has come, and when a store with no design of its own has the server's starter template */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateFresh, setupRead]);

  /* Kept from one render to the next: the whole design is turned into text only when it changes */
  const savedText = useMemo(() => (saved ? designText(JSON.parse(saved)) : ""), [saved]);
  const dirty = useMemo(() => draft !== null && designText(draft) !== savedText, [draft, savedText]);
  /* the brought-back changes were saved (or undone by hand): the bar about them is done, and never comes back with a later edit */
  /* (not before the design is here: the first look, with no design yet, would take back the bar as it is put up) */
  useEffect(() => {
    if (draftRef.current && !dirty) setRestored(null);
  }, [dirty]);

  /* A signed-in store keeps its pictures on Bastah's server as files (components/media.ts). A picture just put in the design
     is picture data: once he stops for a moment (and is not cutting a picture), it is sent, and the design names it by its
     address from then on, in the undo steps and in the saved copy it is compared with too, so nothing looks changed and the
     save stays small. In the tour, pictures stay as they are. One that stays in this browser (signed out, or it could not be
     sent) is kept as this browser keeps pictures: a big moving one as its first frame (image.ts keptInBrowser), so the
     design can still be kept. */
  useEffect(() => {
    if (!draft || readOnly) return;
    const text = JSON.stringify(draft);
    if (!text.includes("data:image/")) return;
    const server = canSendPictures();
    const found = picturesIn(text).filter((u) => server || tooBigToKeepMoving(u));
    if (!found.length) return;
    let alive = true;
    const t = setTimeout(async () => {
      if (pictureSavesHeld()) return;
      const map = new Map<string, string>();
      for (const u of found) {
        const sent = server ? await keepPicture(u, "design") : u;
        const url = sent === u ? await keptInBrowser(u, { type: "image/webp" }) : sent;
        if (url !== u) map.set(u, url);
      }
      /* changed meanwhile: the next look starts again (the pictures already sent are not sent twice) */
      if (!alive || !map.size || !draftRef.current) return;
      const swap = <T,>(v: T): T => swapKnown(v, map);
      /* a step keeps the theme that was tried in it (see triedIn) */
      const step = (d: Draft): Draft => {
        const n = swap(d);
        if (n !== d && triedIn.current.has(d)) triedIn.current.set(n, triedIn.current.get(d) ?? null);
        /* his pages keep the saved pages they were made from */
        const from = d.pages && n.pages !== d.pages && pagesFrom.get(d.pages);
        if (from && n.pages) pagesFrom.set(n.pages, swap(from));
        return n;
      };
      const next = step(draftRef.current);
      draftRef.current = next;
      hist.current.past = hist.current.past.map(step);
      hist.current.future = hist.current.future.map(step);
      setDraft(next);
      setSaved((s0) => (s0 ? JSON.stringify(swap(JSON.parse(s0))) : s0));
    }, 1_500);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [draft, readOnly]);

  /* His categories window (on the Products page, maybe in another tab) renamed or deleted categories: the design's copies
     here take the same renames as the saved ones did (ProductCategories.tsx renameInDesign): his draft with all he
     typed, each Undo and Redo step, the saved design it is compared with and the one "Throw them away" goes back to. So
     the next Save never brings an old name back (a tab of products showing all, a link to a category leading nowhere),
     and nothing is saved for it. The starter template and a Diwan theme are not his store's: they keep theirs. */
  useEffect(() => {
    if (templateMode) return;
    return onCategoryRenames((r) => {
      const cur = draftRef.current;
      if (!cur) return;
      /* a step keeps the theme tried in it (triedIn), and his pages the saved pages they were made from (pagesFrom) */
      const step = (d: Draft): Draft => {
        const n = designWithCategoryRenames(d, r);
        if (n === d) return d;
        if (triedIn.current.has(d)) triedIn.current.set(n, triedIn.current.get(d) ?? null);
        const from = d.pages && n.pages !== d.pages && pagesFrom.get(d.pages);
        if (from && n.pages) pagesFrom.set(n.pages, designWithCategoryRenames(from, r));
        return n;
      };
      const next = step(cur);
      hist.current.past = hist.current.past.map(step);
      hist.current.future = hist.current.future.map(step);
      if (next !== cur) {
        draftRef.current = next;
        setDraft(next);
      }
      setSaved((s0) => (s0 ? JSON.stringify(designWithCategoryRenames(JSON.parse(s0) as Draft, r)) : s0));
      setRestored((x) => (x ? designWithCategoryRenames(x, r) : x));
    });
  }, [templateMode]);

  /* His plan has no background video, so the server kept the store's own background in place of the one he saved
     (serverSync.ts VIDEO_HELD, SaveNotice.tsx says it): the design here takes it too, with his other changes as they are,
     in the Undo and Redo steps, the saved design it is compared with and the one "Throw them away" goes back to. */
  useEffect(() => {
    if (templateMode) return;
    const on = (e: Event) => {
      const cur = draftRef.current;
      if (!cur) return;
      const d = (e as CustomEvent<{ sent: string; kept: string }>).detail;
      let video: Draft["config"]["pageBackground"], kept: Draft["config"]["pageBackground"];
      try {
        video = designFrom(JSON.parse(d.sent)).pageBackground;
        kept = designFrom(JSON.parse(d.kept)).pageBackground;
      } catch {
        return;
      }
      /* a step keeps the theme tried in it (triedIn) */
      const step = (x: Draft): Draft => {
        const n = withKeptBackground(x, video, kept);
        if (n !== x && triedIn.current.has(x)) triedIn.current.set(n, triedIn.current.get(x) ?? null);
        return n;
      };
      const h = hist.current;
      const next = keptSteps({ past: h.past, cur, future: h.future }, step, (a, b) => !triedIn.current.has(a) && designText(a) === designText(b));
      h.past = next.past;
      h.future = next.future;
      h.key = null;
      h.el = null;
      h.hand = 0;
      if (next.cur !== cur) {
        draftRef.current = next.cur;
        setDraft(next.cur);
      }
      setSaved((s0) => (s0 ? JSON.stringify(withKeptBackground(JSON.parse(s0) as Draft, video, kept)) : s0));
      setRestored((x) => (x ? withKeptBackground(x, video, kept) : x));
    };
    window.addEventListener(VIDEO_HELD, on);
    return () => window.removeEventListener(VIDEO_HELD, on);
  }, [templateMode]);

  /* Texts written in one language only (changed since the designer opened, or before: his words in one language, the sample
     words of the design the store started from in the other): the other language still shows the old words */
  const startTexts = useRef<ReturnType<typeof textsNow> | null>(null);
  if (draft && !startTexts.current) startTexts.current = textsNow(draft.config);
  const samples = useMemo(
    () => startingWords([usingTheme, trying?.id], []),
    [usingTheme, trying],
  );
  /* the language reminder he dismissed: it stays hidden until a new text is changed in one language only */
  const [ignored, setIgnored] = useState({ en: 0, ar: 0 });
  /* the "store is in Arabic only" / "in English only" note closed with Ignore: it takes the panel's room, so he can put it away until he comes back */
  const [oneLangSeen, setOneLangSeen] = useState(false);
  const changedIn = useMemo(() => (draft && startTexts.current ? oneSided(startTexts.current, samples, draft.config) : { en: 0, ar: 0 }), [draft, samples]);
  /* texts written in both languages again lower what was dismissed, so the next one-sided change shows the reminder */
  useEffect(() => {
    setIgnored((g) => (changedIn.en < g.en || changedIn.ar < g.ar ? { en: Math.min(g.en, changedIn.en), ar: Math.min(g.ar, changedIn.ar) } : g));
  }, [changedIn]);
  /* his store in one language, Arabic or English (its «لغة المتجر» / "Store language" while Diwan's store_english is on:
     components/storeEnglish.ts): no reminder to write both languages, and in the designer's other language a note that his
     customers read the texts in the store's language. A theme of the theme store or Bastah's template is written in both
     languages, as before. */
  const englishFeature = usePublicSettings().store_english.on;
  const onlyLang = draft && !catalogTheme && !templateMode ? storeOnlyLang(draft.config, englishFeature) : null;
  /* and the designer in the other language: the preview shows the store in its own language as his customers see it, and
     the boxes write its texts in that language under their names in the designer's (owner, 17 Dec 2026, decision #10, for
     an Arabic-only store in the English designer; the same mirrored for an English-only store in the Arabic designer:
     translations.ts arabicView swaps the two languages either way) */
  const arabicText = !!onlyLang && lang !== onlyLang;
  /* what the side panel is given: the design, or its swapped-boxes view */
  const forPanels = (d: Draft, u: Update): [Draft, Update] => (arabicText ? [arabicView(d), arabicUpdate(u)] : [d, u]);
  /* the language the boxes write: every box and window that writes his words reads it (translations.ts TextLang) */
  const textLang: Lang = onlyLang ?? lang;
  /* the store's own words the designer shows (his pages' titles, the words of links): in the language the boxes write */
  const textOther: Lang = textLang === "ar" ? "en" : "ar";
  /* his pages, the ones he turned off too (marked hidden): the one he is editing stays open when he turns it off */
  const storePages = useMemo(() => {
    const other = textLang === "ar" ? "en" : "ar";
    return loadPages().map((p) => ({ id: p.id, title: p.title[textLang] || p.title[other], hidden: !p.published }));
  }, [textLang, pagesVersion]);
  /* the texts whose boxes carry the "Needs English" / «يحتاج ترجمة» tag (decisions #11 and #66; none in a store in one
     language, which has no other language to write) */
  const needsHere = useMemo(() => (draft && !onlyLang ? needsTexts(draft.config, lang) : new Set<object>()), [draft, lang, onlyLang]);
  /* the tagged texts he started writing in the typing going on now (markNeeds): emptied when that typing ends */
  const answered = useRef(new Set<string>());

  /* One step back (or forward again), from the keys or from the arrows next to the save button */
  const travel = (redo: boolean) => {
    const h = hist.current;
    const cur = draftRef.current;
    if (!cur) return;
    const target = redo ? h.future.pop() : h.past.pop();
    if (!target) return;
    (redo ? h.past : h.future).push(cur);
    h.key = null;
    h.el = null;
    h.hand = 0;
    draftRef.current = target;
    setTyping(false);
    setDraft(target);
    if (triedIn.current.has(target)) setTrying(triedIn.current.get(target) ?? null);
  };

  const saveKey = useRef<() => void>(() => {});
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      /* Ctrl/Cmd+S saves his design (as the Save button), not the browser's "save page" */
      if (k === "s") {
        e.preventDefault();
        if (!ownDialogOpen(document)) saveKey.current();
        return;
      }
      const redo = (k === "z" && e.shiftKey) || k === "y";
      if (k !== "z" && k !== "y") return;
      /* A picture or dialog is open on top: leave the keys to it (never the store's own inside the preview: ownDialog.ts) */
      if (ownDialogOpen(document)) return;
      e.preventDefault();
      travel(redo);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* Another tab takes over this account's Bastah (oneTab.ts): the unsaved work is kept as the draft the designer opens
     on there, so nothing is lost and this tab's own warning about leaving no longer applies */
  useEffect(() => onHandOver(() => {
    /* the starter template or a Diwan theme is never kept as the merchant's own draft */
    if (templateMode) return;
    if (dirty && draft && !readOnly && keepWorkAndTheme(draft, !!trying)) setSaved(JSON.stringify(draft));
  }), [dirty, draft, readOnly, templateMode, trying]);

  /* The tab Preview opens (in the ⋯ menu; app/store/StorePreview.tsx, /preview?draft=1) shows the design as it is here now, his
     unsaved changes too (owner's rule: Preview shows what he sees in the designer; nothing goes live before Save): that
     tab reads it from this window, which opened it, once as it opens. Nothing is saved or sent for it. */
  const designNow = useRef<DesignNow | null>(null);
  useEffect(() => {
    const host = window as Window & { [DESIGN_NOW]?: () => DesignNow | null };
    /* his pages on top of the pages saved now (the Info pages dashboard may have changed them since) */
    const read = () => {
      const now = designNow.current;
      return now?.pages ? { ...now, pages: pagesNow(now.pages) } : now;
    };
    host[DESIGN_NOW] = read;
    return () => {
      if (host[DESIGN_NOW] === read) delete host[DESIGN_NOW];
    };
  }, []);

  /* Closing the tab or reloading with unsaved changes asks first. */
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [dirty]);
  /* The browser's Back button moves inside the site without closing the page, so the question above is never asked: with
     unsaved changes, one extra step of this same page is put in the history, and Back takes only that step and asks
     the leave question instead, as every form of the dashboard does (leaveStep.ts; QA: leaving the designer lost the uploaded logo and other changes without a warning) */
  const leavingPage = useRef(false);
  /* where leaving goes: his dashboard; from the starter template or a Diwan theme, the Diwan page it was opened from */
  const home = catalogTheme ? "/diwan/themes" : templateMode ? "/diwan/settings" : "/dashboard";
  const homeNow = useRef(home);
  homeNow.current = home;
  /* the page before this one, when it is the browser's Back that asks (null: a button of the designer, leaveTo) */
  const goBack = useRef<(() => void) | null>(null);
  const dirtyNow = useRef(dirty);
  useEffect(() => {
    dirtyNow.current = dirty;
  }, [dirty]);
  const namingNow = useRef(false);
  useEffect(() => {
    namingNow.current = moreMenu && themeName !== null;
  }, [moreMenu, themeName]);
  /* the setup's end waiting to come up (save below): dropped when he leaves the designer, also while the save is on its way */
  const hereNow = useRef(false);
  const setupEndTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    hereNow.current = true;
    return () => {
      hereNow.current = false;
      clearTimeout(setupEndTimer.current);
    };
  }, []);
  useEffect(() => {
    if (!dirty) return dropLeaveStep();
    return askOnBack({
      held: () => dirtyNow.current,
      ask: (then) => {
        goBack.current = then;
        leaveTo.current = homeNow.current;
        setExiting(true);
      },
      home: () => router.push(homeNow.current),
    });
  }, [dirty, router]);
  useEffect(() => {
    if (!tryKept || dirty) return;
    if (!onLeaveStep()) return dropThemeAddress();
    window.addEventListener("popstate", dropThemeAddress, { once: true });
    return () => window.removeEventListener("popstate", dropThemeAddress);
  }, [tryKept, dirty]);
  /* a save that could not reach the server goes again by itself: once it has gone, and was not refused, it is kept too */
  useEffect(() => {
    if (!trying || !tryKept || tryDone) return;
    let no = false;
    const refused = (e: Event) => void (no ||= e.type === THEME_NOT_BOUGHT || !/^(plan|slug)-/.test(String((e as CustomEvent).detail)));
    const waiting = (e: Event) => ((e as CustomEvent).detail ? (no = false) : no || setTryDone(true));
    window.addEventListener(SAVE_REFUSED, refused);
    window.addEventListener(THEME_NOT_BOUGHT, refused);
    window.addEventListener(SAVE_WAITING, waiting);
    return () => {
      window.removeEventListener(SAVE_REFUSED, refused);
      window.removeEventListener(THEME_NOT_BOUGHT, refused);
      window.removeEventListener(SAVE_WAITING, waiting);
    };
  }, [trying, tryKept, tryDone]);

  /* The leave question keeps the keyboard inside it: it starts on "keep editing", Escape closes it, and Tab goes round its buttons.
     When it closes, the exit button gets the keyboard back. */
  const exitDialog = useRef<HTMLDivElement>(null);
  const exitBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!exiting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setExiting(false);
        return;
      }
      if (e.key !== "Tab") return;
      const btns = Array.from(exitDialog.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])") ?? []);
      if (btns.length === 0) return;
      const i = btns.indexOf(document.activeElement as HTMLButtonElement);
      e.preventDefault();
      btns[(i + (e.shiftKey ? -1 : 1) + btns.length) % btns.length].focus();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      exitBtn.current?.focus();
    };
  }, [exiting]);

  /* An element just added is shown in the preview: it scrolls down to it (see Canvas) */
  const [reveal, setReveal] = useState<{ id: string; n: number } | null>(null);

  /* Menus close on an outside click or Escape. */
  useEffect(() => {
    if (!pagesMenu && !moreMenu) return;
    const close = () => {
      if (leaveAsking()) return;
      setPagesMenu(false);
      leaveName(() => {
        setMoreMenu(false);
        setThemeName(null);
      });
    };
    const onDown = (e: MouseEvent) => {
      if (!bar.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [pagesMenu, moreMenu, leaveName]);

  /* The panel and the preview share one idea of "what is being edited". */
  const setEditing = (id: string | null) => {
    setEditingRaw(id);
    setSelected(id);
  };
  /* The panel opens an element it has just added: the preview selects it and scrolls down to it */
  const setEditingView = (id: string | null) => {
    setEditing(id);
    if (id && draft && !(pageRec ? pageRec.sections ?? [] : blockPage ? draft.config.pageBlocks?.[blockPage] ?? [] : draft.config.sections).some((s) => s.id === id)) setReveal({ id, n: Date.now() });
  };
  /* The home page's panel (shown over another page when that page's own panel is closed): a block it has just added is on the
     home page, so the preview goes there first and then scrolls down to it (it stayed on the product page, the block unseen) */
  const setEditingHome = (id: string | null) => {
    setEditing(id);
    if (!id || !draft || draft.config.sections.some((s) => s.id === id)) return;
    if (openedPage !== null || sysView) {
      setOpenedPage(null);
      setSysView(null);
    }
    setReveal({ id, n: Date.now() });
  };

  /* Clicking a part of the store in the preview opens its settings in the panel. */
  const select = (id: string, field?: string) => {
    setPic(null);
    setPanelOpen(true);
    setSelected(id);
    if (id === "identity" || id === "cards") setPagePanel(false);
    /* a product card: the Product card screen of the design options */
    if (id === "cards") {
      setTab("options");
      setOptionsAsk({ screen: "cards", n: Date.now() });
      scrollPanel("top");
      return;
    }
    /* the logo and name: Store identity, the first screen of the design options */
    if (id === "identity") {
      setTab("options");
      setEditingRaw(null);
      setOptionsAsk({ screen: "identity", n: Date.now() });
      scrollPanel("top");
      return;
    }
    /* the header, its Store identity screen, the announcement bar and the footer are not parts of the page */
    const frame = id === "header" || id === "footer" || id === "announcement";
    setPagePanel(!frame);
    setTab("pages");
    scrollPanel("top");
    setFocus({ id, field, n: Date.now() });
    setEditingRaw(frame ? null : id);
  };

  /* In the tour nothing can be changed: every field is switched off (an upload button says it is not available in the demo),
     and buttons that would change the design show a note instead. */
  const ready = draft !== null;
  useEffect(() => {
    if (!readOnly || !ready) return;
    const el = root.current;
    if (!el) return;
    const lockAll = () => {
      el.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input, textarea, select").forEach((f) => {
        if (!f.disabled) f.disabled = true;
        if (f.type === "file") {
          const label = f.closest("label");
          if (label && !label.dataset.demoOff) label.dataset.demoOff = t.demoNoUpload;
          f.title = t.demoNoUpload;
        } else {
          f.title = t.demoBlocked;
        }
      });
    };
    lockAll();
    const watcher = new MutationObserver(lockAll);
    watcher.observe(el, { childList: true, subtree: true });
    return () => watcher.disconnect();
  }, [readOnly, ready, t.demoBlocked, t.demoNoUpload]);

  /* "Save and see it in the theme store" under a look of a theme he has not bought: his design is saved, then that theme opens */
  const saveRef = useRef<() => boolean>(() => false);
  const acts = useRef<Acts>({ select: () => {}, selectProduct: () => {}, moveBit: () => {}, editPic: () => {}, reorderChips: () => {}, openPage: () => {}, openProduct: () => {}, sampleProducts: () => {} });
  /* A form of the footer is open in the side panel (its contact, social or licenses forms too): on a phone the preview zooms in on the footer */
  const [footerForm, setFooterForm] = useState(false);
  useEffect(() => {
    const box = panelBox.current;
    if (!box || !panelOpen) return setFooterForm(false);
    const names = [t.rows.footerSettings, t.rows.service, t.rows.social, t.rows.certificate];
    /* the title at the top of an open form (see SubShell in panels.tsx) */
    const check = () => setFooterForm(names.includes(box.querySelector(":scope > div > div:first-child p.font-bold")?.textContent ?? ""));
    check();
    const watcher = new MutationObserver(check);
    watcher.observe(box, { childList: true, subtree: true, characterData: true });
    return () => watcher.disconnect();
  }, [panelOpen, ready, t]);
  useEffect(() => {
    const go = (e: Event) => {
      if (staffStorePage() || !saveRef.current()) return;
      leavingPage.current = true;
      releaseLeave();
      router.push((e as CustomEvent<string>).detail);
    };
    window.addEventListener("dk-save-go", go);
    return () => window.removeEventListener("dk-save-go", go);
  }, [router]);

  /* where leaving goes: the dashboard, or the theme store (from its button at the top) */
  const leaveTo = useRef("/dashboard");
  /* he was told the page has no blocks and chose to save it anyway (asked again for every save) */
  const emptyOk = useRef(false);
  /* the page's background and the store color, for the color boxes that warn when a text color vanishes on them */
  const pageBgNow = draft?.config.theme.background ?? "#ffffff";
  const primaryNow = draft ? draft.config.theme.primary || (/^#[0-9a-f]{6}$/i.test(draft.identity.color) ? draft.identity.color : "#ae72ff") : "#ae72ff";
  /* the colors the store draws now where nothing is chosen (the same rules as StorefrontTheme): the page's text and titles,
     and the accent, so an "Auto" color box shows the color really used */
  const textNowD = draft ? legibleOn(draft.config.theme.text, pageBgNow) : "#1f0433";
  const titleNowD = draft ? legibleOn(draft.config.theme.titleColor || textNowD, pageBgNow, textNowD) : textNowD;
  const accentNowD = draft?.config.theme.accent || primaryNow;
  const pageLook = useMemo(() => ({ bg: pageBgNow, primary: primaryNow, text: textNowD, title: titleNowD, accent: accentNowD }), [pageBgNow, primaryNow, textNowD, titleNowD, accentNowD]);

  if (!draft && setupRead === "failed") return <div className="grid min-h-screen place-items-center bg-white px-5 text-center"><KindFailed lang={lang} /></div>;
  if (!draft) return <DesignerSkeleton />;

  /* The language notes' button puts the whole designer in the other language (where those texts are written). A press by
     mistake mid-edit is easy to miss, so it is said in a toast, with a way back in the language he left (nothing is lost:
     the draft is the same in both) */
  const switchFromNote = (to: Lang) => {
    const from = lang;
    setLang(to);
    toast({
      key: "designer-lang-note",
      title: TRANSLATE_WORDS[to].nowIn,
      tone: "info",
      action: (
        <button
          type="button"
          onClick={() => {
            dismissToast("designer-lang-note");
            setLang(from);
          }}
          className="rounded-md px-2 py-1 text-sm font-bold text-primary hover:bg-primary/10"
        >
          {TRANSLATE_WORDS[to].back}
        </button>
      ),
    });
  };

  /* The one way the panels change the design. In the tour it changes nothing and says why. */
  const update = (fn: (d: Draft) => Draft) => {
    if (readOnly) {
      setFlash("demo");
      setTimeout(() => setFlash((f) => (f === "demo" ? null : f)), 3000);
      return;
    }
    const cur = draftRef.current;
    if (!cur) return;
    const made = fn(cur);
    if (made === cur) return;
    const h = hist.current;
    /* What changed: typing (or a slider) in fields gives their paths; a click, a toggle or a list that grew or shrank gives none */
    const changed = changedPaths(cur, made);
    /* nothing at all (a block that is not there, a picture put back where it was): no step, and Redo stays */
    if (!changed.length) return;
    const typed = typeof window !== "undefined" && window.event?.type === "input" && changed.length > 0 && changed.every((c) => c.leaf !== null);
    const key = typed ? changed.map((c) => c.path).join("|") : null;
    const el = typeof window !== "undefined" && window.event?.type === "input" ? window.event.target : null;
    /* the typing that answered a tag ends when he types in another box or does anything else: a later change of that text
       tags the other language again (a pause in the same box is still the same translation) */
    if (!((key !== null && key === h.key) || (el && el === h.el))) answered.current.clear();
    /* a text changed in one language only: the other one, written before, is tagged until he writes it (decisions #11, #66) */
    const marked = markNeeds(cur.config, made.config, answered.current);
    const next = marked === made.config ? made : { ...made, config: marked };
    /* typing on after a pause of a few seconds in the same box is a new edit: a step of its own, as after leaving the box */
    /* Changes made by one click (several updates at once), by one drag or by one cut of a picture are one step too */
    countStep(h, cur, { key, el, hand: handOf(window.event?.type), now: Date.now(), pause: UNDO_PAUSE_MS });
    if (!h.tick) {
      h.tick = true;
      Promise.resolve().then(() => (hist.current.tick = false));
    }
    /* the next update in this same click builds on this one */
    draftRef.current = next;
    setTyping(typed && changed.every((c) => c.leaf === "text"));
    setDraft(next);
    /* a block or a banner taken away: said, with a way back (while nothing changed since) */
    const gone = cutCancelling() ? null : removedOf(cur.config, next.config);
    if (gone) {
      const w = gone === "banner" ? (lang === "ar" ? "أُزيل البنر" : "Banner removed") : lang === "ar" ? "أُزيل العنصر" : "Block removed";
      toast({
        key: "designer-removed",
        title: w,
        tone: "info",
        action: (
          <button
            type="button"
            onClick={() => {
              dismissToast("designer-removed");
              if (draftRef.current === next) travel(false);
              else toast({ key: "designer-removed", title: lang === "ar" ? "تعذّر التراجع: تغيّر التصميم منذ ذلك الحين." : "Can't undo: the design changed since.", tone: "warn" });
            }}
            className="rounded-md px-2 py-1 text-sm font-bold text-primary hover:bg-primary/10"
          >
            {lang === "ar" ? "تراجع" : "Undo"}
          </button>
        ),
      });
    }
  };

  /* The pages written into the draft (InfoPages.tsx savePages while the designer is open). The same pages as they were
     made from: none of his own any more, so nothing shows as unsaved. */
  pagesWrite.current = (list) =>
    !templateMode &&
    update((d) => {
      const next = { ...d, pages: pagesMade(d, list) };
      const c = changesOf(list);
      return c.put.length || c.gone.length ? next : withoutPages(next);
    });
  /* Deleting a page (from the page menu or its own panel): the page and every link that leads to it go together, in the
     draft (undo brings both back; the store keeps them until Save) */
  const removePage = (id: number) => {
    update((d) => ({ ...d, config: dropPageLinks(d.config, id), pages: pagesMade(d, (d.pages ?? loadSavedPages()).filter((p) => p.id !== id)) }));
    if (openedPage === id) setOpenedPage(null);
  };
  /* the words of the links that lead to a page, for the question before it is deleted */
  const linksTo = (id: number): string[] => {
    const found: { en: string; ar: string }[] = [];
    dropPageLinks(draft.config, id, found);
    return Array.from(new Set(found.map((b) => (b[textLang] || b[textOther] || "").trim()).filter(Boolean)));
  };

  /* Clicking a product's picture opens its picture editor */
  const selectProduct = (p: StoreProduct) => {
    if (!p.image) return;
    setPanelOpen(true);
    setSelected("cards");
    setPic({ id: p.id, name: p.name, image: p.image, focus: focusOverrides[p.id] ?? p.focus ?? { x: 50, y: 50 } });
    scrollPanel("top");
  };
  /* A block changed in the preview: one of the info page open there is kept with that page (as its panel keeps it), any
     other in the design */
  const editShown = (fn: (s: SectionConfig) => SectionConfig) =>
    pageRec ? viewUpdate((d) => ({ ...d, config: { ...d.config, sections: d.config.sections.map(fn) } })) : update((d) => ({ ...d, config: mapBlocks(d.config, fn) }));
  /* a word or a picture moved in the preview, sideways and up or down (null: back to its place) */
  const moveBit = (sectionId: string, key: string, at: SectionMove | null) =>
    editShown((sec) => {
      if (sec.id !== sectionId) return sec;
      const moves = byItem(drawnBlock(sectionId), { ...(sec.moves ?? {}) });
      if (at === null) delete moves[key];
      else moves[key] = at;
      return { ...sec, moves: Object.keys(moves).length ? moves : undefined };
    });
  /* a picture edited inside its frame in the preview (null: back as it was) */
  const editPic = (sectionId: string, key: string, at: PicEdit | null) =>
    editShown((sec) => {
      if (sec.id !== sectionId) return sec;
      const pics = byItem(drawnBlock(sectionId), { ...(sec.pics ?? {}) });
      if (at === null) delete pics[key];
      else pics[key] = at;
      return { ...sec, pics: Object.keys(pics).length ? pics : undefined };
    });
  /* Dragging a colored button in the preview: it moves to the place of the one it is dropped over */
  const reorderChips = (sectionId: string, from: number, to: number) =>
    editShown((sec) => {
      if (sec.id !== sectionId || sec.type !== "chips" || to < 0 || to >= sec.settings.items.length) return sec;
      const items = [...sec.settings.items];
      const [x] = items.splice(from, 1);
      items.splice(to, 0, x);
      return { ...sec, settings: { ...sec.settings, items } };
    });
  /* a point he moved, sent a moment after the last move, and at once when he goes; not kept, it is back where it was */
  const focusWaits = useRef<{ id: number; f: { x: number; y: number }; timer: ReturnType<typeof setTimeout> } | null>(null);
  const sendFocus = useRef(async (_leaving?: boolean) => {});
  sendFocus.current = async (leaving = false) => {
    const w = focusWaits.current;
    if (!w) return;
    clearTimeout(w.timer);
    focusWaits.current = null;
    const saw = kindNow("products")?.find((p) => p.id === w.id);
    if (!saw) return;
    const r = await setItem("products", saw, { ...saw, focus: w.f }, { leaving, show: (now) => now.map((p) => (p.id === w.id ? { ...p, focus: w.f } : p)) });
    if (r.result === "ok") return;
    toast({ key: "designer-focus", title: notKept[lang][r.result], tone: "bad" });
    setPic((p) => (p?.id === w.id ? { ...p, focus: saw.focus ?? { x: 50, y: 50 } } : p));
  };
  useEffect(() => {
    const leaves = () => void sendFocus.current(true);
    window.addEventListener("pagehide", leaves);
    return () => {
      window.removeEventListener("pagehide", leaves);
      void sendFocus.current();
    };
  }, []);
  /* The chosen point is kept with the product (sample products of a theme try-out live only on screen) */
  const setPicFocus = (f: { x: number; y: number }) => {
    if (!pic) return;
    setPic({ ...pic, focus: f });
    if (pic.id < 0 || trying) setFocusOverrides((m) => ({ ...m, [pic.id]: f }));
    else {
      if (focusWaits.current?.id !== pic.id) void sendFocus.current();
      if (focusWaits.current) clearTimeout(focusWaits.current.timer);
      focusWaits.current = { id: pic.id, f, timer: setTimeout(() => void sendFocus.current(), 600) };
    }
  };
  /* Designing a page: its elements are edited with the same panel as the home page's, and saved with the page */
  /* The product, category and search pages: their own blocks, edited with the same panel and kept in the design (they wait
     for Save like the home page's) */
  const viewDraft: Draft = pageRec ? { ...draft, config: { ...draft.config, sections: pageRec.sections ?? [] } } : blockPage ? { ...draft, config: { ...draft.config, sections: draft.config.pageBlocks?.[blockPage] ?? [] } } : draft;
  const viewUpdate = (fn: (d: Draft) => Draft) => {
    if (!pageRec && blockPage) {
      return update((d) => {
        const next = fn({ ...d, config: { ...d.config, sections: d.config.pageBlocks?.[blockPage] ?? [] } });
        return { ...d, config: { ...d.config, pageBlocks: { ...d.config.pageBlocks, [blockPage]: next.config.sections } } };
      });
    }
    if (!pageRec) return update(fn);
    if (readOnly) {
      setFlash("demo");
      setTimeout(() => setFlash((f) => (f === "demo" ? null : f)), 3000);
      return;
    }
    /* the page as it is now: a drag can change it again before the designer draws */
    const pages = loadPages();
    const now = pages.find((p) => p.id === pageRec.id);
    if (!now) return;
    const next = fn({ ...draft, config: { ...draft.config, sections: now.sections ?? [] } });
    savePages(pages.map((p) => (p.id === pageRec.id ? { ...p, sections: next.config.sections } : p)));
    window.dispatchEvent(new Event("storage"));
    setPagesVersion((v) => v + 1);
  };
  /* The page menu (and the design options' Product page and Cart rows): the home page (null) or one of the store's other
     pages, in the preview with its own settings beside it */
  const openStore = (v: StorePage | null) => {
    setPagesMenu(false);
    setOpenedPage(null);
    setSysView(v);
    setPic(null);
    setEditing(null);
    if (v) {
      setPanelOpen(true);
      setPagePanel(true);
      setTab("pages");
      scrollPanel("top");
    }
  };
  const blockedNote = () => {
    setFlash("demo");
    setTimeout(() => setFlash((x) => (x === "demo" ? null : x)), 3000);
  };

  /* The first thing that stops a save, and where it lives */
  const firstProblem = (d: Draft): { id: Problem; tab: Tab } | null => {
    if (!templateMode && visibleLength(d.identity.name) < 2) return { id: "name", tab: "options" };
    if (!templateMode && !HEX.test(d.identity.color)) return { id: "color", tab: "options" };
    if (!HEX.test(d.config.theme.background)) return { id: "background", tab: "options" };
    if (!HEX.test(d.config.theme.text)) return { id: "text", tab: "options" };
    /* The store's own contact details (a template has none) */
    if (!templateMode) {
      const f = d.config.footer;
      if (!okEmail(f.email)) return { id: "email", tab: "pages" };
      /* an account the footer can't show (it would be left out quietly while the panel counted it) */
      if (Object.values(f.social).some((v) => !okSocial(v ?? ""))) return { id: "social", tab: "pages" };
      if (!okPhone(f.whatsapp)) return { id: "whatsapp", tab: "pages" };
      if (!okPhone(d.identity.phone)) return { id: "phone", tab: "pages" };
      if (!hasStoreContact(d.identity.phone, f.whatsapp)) return { id: "contact", tab: "pages" };
    }
    return null;
  };

  /* Take him to the field: open its panel, scroll to it, put the cursor in it, and make it shake and glow. */
  const showProblem = (p: { id: Problem; tab: Tab }) => {
    if (p.id === "social") {
      /* the footer's social accounts open with the cursor in the first one written wrong */
      const bad = Object.entries(draft.config.footer.social).find(([, v]) => !okSocial(v ?? ""))?.[0] ?? "instagram";
      select("footer", `social-${bad}`);
      setAttn({ ...p, n: Date.now() });
      setTimeout(() => setAttn((a) => (a && a.id === p.id ? null : a)), 6000);
      return;
    }
    if (p.id === "email" || p.id === "whatsapp" || p.id === "phone" || p.id === "contact") {
      /* Open the footer's contact form with the cursor in the field */
      select("footer", footerProblem[p.id]);
      setAttn({ ...p, n: Date.now() });
      setTimeout(() => setAttn((a) => (a && a.id === p.id ? null : a)), 6000);
      return;
    }
    /* the name and the store color are in Store identity, in the design options */
    if (p.id === "name" || p.id === "color") select("identity");
    else {
      setTab(p.tab);
      setPanelOpen(true);
      setEditingRaw(null);
    }
    setAttn({ ...p, n: Date.now() });
    setTimeout(() => {
      const el = document.querySelector<HTMLElement>(`[data-attn="${p.id}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.querySelector<HTMLElement>("input, textarea")?.focus({ preventScroll: true });
    }, 120);
    setTimeout(() => setAttn((a) => (a && a.id === p.id ? null : a)), 6000);
  };

  /* asked before a page with no blocks is saved */
  const emptyAsk = (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-amber-500/15 px-3 py-1.5 text-amber-800">
      {lang === "ar" ? "الصفحة بلا عناصر: لن يرى العملاء إلا رأس الصفحة وتذييلها." : "This page has no blocks: customers will see only the header and footer."}
      <button type="button" onClick={() => { emptyOk.current = true; setFlash(null); save(); }} className="font-bold underline">{lang === "ar" ? "احفظ على أي حال" : "Save anyway"}</button>
      <button type="button" onClick={() => setFlash(null)} className="font-bold underline">{lang === "ar" ? "إلغاء" : "Cancel"}</button>
    </span>
  );

  /* the paid theme he has not bought that saving this design would put on his store: the theme being tried, or (not
     trying one) the theme in use or the theme under his copy in use; "" when there is none (themes.ts notBought) */
  const unbought = (): string => (trying ? (notBought(trying.id) ? trying.id : "") : unboughtBase(loadThemeState().active) ?? "");
  const tellNotBought = (id: string) => window.dispatchEvent(new CustomEvent(THEME_NOT_BOUGHT, { detail: id }));

  /* the store has never been saved (its first save opens it to customers) and it can't sell yet: Save keeps the work as
     the draft (saveAsDraft) and never publishes it, the button says so, and the bar lists what is missing (the server
     holds the store to the same rule: app/api/store PUT "not-ready") */
  const notReadyToOpen = !templateMode && !readOnly && !isOpen && sell.read && !sell.ok;
  /* Save while the store can't open (owner, 16 Dec 2026): the design goes to the designer's draft (the key My themes
     also puts a theme in while the store is not live, themes.ts designGoesToDraft), never on the store. The designer
     opens on it next time, and the first real Save, once the setup is finished, puts it on the store. Nothing in it is
     checked yet (a name or number still missing is asked for by that Save, and stays in the draft, not in the setup:
     keepWork); a paid theme he has not bought is not kept. */
  /* The pages he changed here go to the store's saved pages with the Save (what customers see from then on) */
  const keepPages = (list: InfoPage[]): boolean => {
    if (!saveSavedPages(list)) {
      setFlash("full");
      setTimeout(() => setFlash(null), 4000);
      return false;
    }
    return true;
  };
  /* Saved: the pages are the saved ones now, so every page list in the Undo and Redo steps counts from them. A step taken
     back then saves what the canvas shows: a page deleted before the Save comes back (with the links Undo brings back),
     and a page edit taken back is taken back. A step with no pages of its own meant "the pages as saved before this Save"
     (`before`): it gets that list, or Undo to it would show (and the next Save keep) the pages as saved now. Only once the
     Save went through: a Save that stopped half way leaves his pages counted from where they were. */
  const pagesSavedNow = (before: InfoPage[]) => {
    const now = loadSavedPages();
    const same = JSON.stringify(before) === JSON.stringify(now);
    if (!same) pagesFrom.set(before, now);
    const step = (d: Draft): Draft => {
      if (d.pages) {
        pagesFrom.set(d.pages, now);
        return d;
      }
      if (same) return d;
      const n: Draft = { ...d, pages: before };
      /* the step keeps the theme that was tried in it (see triedIn) */
      if (triedIn.current.has(d)) triedIn.current.set(n, triedIn.current.get(d) ?? null);
      return n;
    };
    hist.current.past = hist.current.past.map(step);
    hist.current.future = hist.current.future.map(step);
  };
  /* What became of his Store identity in the setup: not kept, it is said, and it counts as not saved */
  const identityKept = async (): Promise<boolean> => {
    const r = await setupSent();
    if (!r || r.result === "ok") return true;
    toast({ key: "designer-identity", title: notKept[lang][r.result], tone: "bad" });
    setSaved((s0) => (s0 ? JSON.stringify({ ...(JSON.parse(s0) as Draft), identity: setupIdentity(seen) }) : s0));
    return false;
  };
  const saveAsDraft = (): boolean => {
    const held = unbought();
    if (held) {
      tellNotBought(held);
      return false;
    }
    const config = withoutUnboughtLooks(draft.config);
    /* his pages are saved as they are (the store is not open to customers yet, so nobody sees them before it is) */
    /* the pages as saved before this Save (for the Undo steps that have none of their own: pagesSavedNow) */
    const before = loadSavedPages();
    if (draft.pages && !keepPages(pagesNow(draft.pages))) return false;
    const kept = withoutPages(config === draft.config ? draft : { ...draft, config });
    if (!keepWorkAndTheme(kept, !!trying)) {
      setFlash("full");
      setTimeout(() => setFlash(null), 4000);
      return false;
    }
    draftBase.current = true;
    if (draft.pages) pagesSavedNow(before);
    /* a theme being tried is the one his draft is made with now, as "Use this theme" in My themes makes it */
    if (trying && markThemeInUse(trying.id)) {
      setActiveTheme(trying.name[lang]);
      setUsingTheme(trying.id);
      setTryKept(true);
    }
    setElsewhere(false);
    if (kept !== draft) setDraft(kept);
    setSaved(JSON.stringify(kept));
    setFlash("saved");
    void saving.send((ok) => ok && trying && setTryDone(true), identityKept());
    setTimeout(() => setFlash((f) => (f === "saved" ? null : f)), 3000);
    return true;
  };
  /* a picture he just chose is still being read: the design would be saved without it */
  const waitsForPicture = () => {
    if (!picturesReading()) return false;
    toast({ key: "designer-picture-wait", title: pictureWaitWords[lang], tone: "warn" });
    return true;
  };
  const save = (): boolean => {
    if (waitsForPicture()) return false;
    if (notReadyToOpen) return saveAsDraft();
    const problem = firstProblem(draft);
    if (problem) {
      setShowErrors(true);
      setFlash("errors");
      showProblem(problem);
      setTimeout(() => setFlash(null), 6000);
      return false;
    }
    /* a home page with no blocks shows customers only the header and footer: he confirms it once before it is saved */
    if (!draft.config.sections.length && !emptyOk.current) {
      setFlash("empty");
      return false;
    }
    emptyOk.current = false;
    /* A paid theme he has not bought can be tried here (the preview), not published: nothing is saved, and the page says
       so with a way to buy it (SaveNotice.tsx). The server holds a save to the same rule (app/api/store PUT). */
    const held = templateMode ? "" : unbought();
    if (held) {
      tellNotBought(held);
      return false;
    }
    /* A look of a theme he has not bought can be tried in the preview, but the store keeps only what he owns */
    const kept = withoutPages(templateMode ? draft : { ...draft, config: withoutUnboughtLooks(draft.config) });
    /* the pages as saved before this Save (for the Undo steps that have none of their own: pagesSavedNow) */
    const before = loadSavedPages();
    if (draft.pages && !keepPages(pagesNow(draft.pages))) return false;
    /* the first save of his store: it finishes the setup, and the store stays closed until he opens it (owner, 15 Dec 2026) */
    const firstSave = !templateMode && !storeIsLive();
    /* the starter template's own copy is on the server (sent below); this browser's copy is only a cache, so a full storage doesn't stop it */
    if (!(templateMode ? catalogTheme || saveTemplate(draft.config) || true : saveConfig(kept.config))) {
      setFlash("full");
      setTimeout(() => setFlash(null), 4000);
      return false;
    }
    setIsOpen(storeIsLive());
    if (templateMode) {
      /* The template belongs to the platform, not to any store, so the store's own data stays as it is */
      if (templateMode) {
        const before = saved;
        setTemplateErr(false);
        /* "Save mine over it": the newer one was shown to him, so this save counts from it */
        if (staffNewer) staffVersion.current = staffNewer.version;
        setStaffNewer(null);
        /* not kept by the server (signed out, or no right to): the changes show as unsaved again */
        saving.start();
        let newer = false;
        void sendStaff(async () => {
          /* the original design (Restore the main design): nothing is kept for it, so new stores follow the one in the code */
          const original = !catalogTheme && designText(draft.config) === designText(defaultConfig);
          const r = await (catalogTheme ? sendThemeDesign(catalogTheme.id, draft.config, staffVersion.current) : original ? dropServerTemplate(staffVersion.current) : sendTemplate(draft.config, staffVersion.current));
          newer = !r.ok && !!r.newer;
          if (original && r.ok) keepTemplateCopy(null);
          return r;
        }).then((ok) => {
          saving.finish(ok);
          if (ok) return;
          setFlash(null);
          if (newer) return;
          setSaved(before);
          setTemplateErr(true);
        });
      }
      if (draft.pages) pagesSavedNow(before);
      if (kept !== draft) setDraft(kept);
      setSaved(JSON.stringify(kept));
      setFlash("saved");
      setTimeout(() => setFlash((f) => (f === "saved" ? null : f)), 3000);
      return true;
    }
    const id: Draft["identity"] = { name: draft.identity.name.trim(), description: draft.identity.description.trim(), descriptionEn: (draft.identity.descriptionEn ?? "").trim(), color: draft.identity.color, phone: draft.identity.phone };
    /* the footer's WhatsApp is now the one: setup follows it, so a number removed here does not come back from setup */
    sendSetup((s) => ({ ...s, ...id, phone: savedPhone(id.phone), whatsapp: savedPhone(kept.config.footer.whatsapp ?? "") }));
    /* the design finishes the setup's last step (the server does it with the design, server/store/rules/live.ts) */
    if (firstSave) stepDoneHere(STEP.design);
    /* the setup's end leaves the store closed, "ready", until he opens it himself on his home page (unless Diwan's
       setup_auto_open is on): the server closes it itself with the design's first save (server/store/rules/live.ts), and
       the pages show it closed now and ask the server once the save is answered. */
    /* the last setup step: once it is kept, the setup's end («متجرك جاهز», StoreReadyCard.tsx) comes up (owner, 22 Dec 2026) */
    const setupEnds = firstSave && loadSetup()?.done.every((d, i) => d || i === STEP.design) === true;
    if (setupEnds && leaveTo.current === "/dashboard") {
      leaveTo.current = "/onboarding";
      goBack.current = null;
    }
    if (firstSave && !autoOpen) closedByFirstDesign();
    /* the theme in use, when it is one of his own (a copy or a design he saved), keeps what he just saved; a theme being tried
       (?theme=) is not the one in use, so nothing of his is changed by it. Saved, the theme being tried is the store's
       theme now: it becomes the one in use (as "Use this theme" makes it), so My themes, Diwan and the server's check of a
       paid theme all see it. */
    /* (a draft of a refused save: the theme it was put on with is in use now, while he still has it) */
    if (!trying && draftThemeInUse(kept.theme)) setUsingTheme(baseTheme(kept.theme ?? ""));
    if (!trying) keepActiveLook(kept.config);
    else if (markThemeInUse(trying.id)) {
      setActiveTheme(trying.name[lang]);
      setUsingTheme(trying.id);
      setTryKept(true);
    }
    /* the draft (his Save as draft too) is on the store now, once the setup has his Store identity too: until then it
       keeps his words */
    const waits: KeptIdentity = { ...keptIdentity(id), saved: true };
    keepDraft(setupSent() ? { ...kept, identity: waits } : null);
    draftBase.current = false;
    if (draft.pages) pagesSavedNow(before);
    setElsewhere(false);
    if (kept !== draft) setDraft(kept);
    setSaved(JSON.stringify(kept));
    /* Looks of themes he has not bought were left out: say so, so he does not think they were kept */
    const what = JSON.stringify(kept) !== JSON.stringify(withoutPages(draft)) ? "savedExcept" : "saved";
    setFlash(what);
    const sayNotOpen = () =>
      toast({
        key: "designer-not-open",
        title: t.closedHint,
        tone: "info",
        action: (
          <a href="/dashboard" className="rounded-md px-2 py-1 text-sm font-bold text-primary hover:bg-primary/10">
            {lang === "ar" ? "افتح متجرك" : "Open your store"}
          </a>
        ),
      });
    const setupKept = identityKept();
    void saving.send((ok) => {
      if (ok && trying) setTryDone(true);
      /* open or closed is what the server says, also when the design was not kept */
      if (firstSave) void reloadKinds();
      /* after a moment for the button to say "Saved"; not when he left, or started something else meanwhile (setupEnd.ts) */
      if (ok && setupEnds && hereNow.current) {
        setupEndTimer.current = setTimeout(() => {
          const step = setupEndStep({ here: hereNow.current, leaving: leavingPage.current, dirty: dirtyNow.current, dialog: ownDialogOpen(document), cutting: pictureSavesHeld(), naming: namingNow.current });
          if (step === "stay" && kindNow("pause")?.ready) sayNotOpen();
          if (step !== "go") return;
          leavingPage.current = true;
          releaseLeave();
          router.push("/onboarding");
        }, 900);
      }
    }, setupKept);
    setTimeout(() => setFlash((f) => (f === what ? null : f)), what === "savedExcept" ? 6000 : 3000);
    /* saved, but the store is not open yet (the setup's end leaves it closed until he opens it): said with the save, not
       only in the bar's hover hint, so he doesn't think customers see it now (designer notes: "coming soon" after saving) */
    if (!templateMode && !setupEnds && ((firstSave && !autoOpen) || closed === "ready")) sayNotOpen();
    return true;
  };

  saveRef.current = save;
  /* What a click in the preview does. The preview keeps one set of these (see Preview), and they always call the latest ones. */
  acts.current = { select, selectProduct, moveBit, editPic, reorderChips, openPage: (id) => { setOpenedPage(id); setSysView(null); if (id !== null) setPanelOpen(true); }, openProduct: (id) => { openStore("product"); setPreviewProduct(id); }, sampleProducts: setSample };
  /* the preview with sample products: offered while the store has no products of its own (a theme try-out and his own copy of a
     theme already show the theme's sample products, the starter template always shows them); it is only on screen, never saved */
  /* what the preview's products are, for the link list (it tells a link to a part customers see empty) */
  const previewOfLinks: { sample: boolean; products?: StoreProduct[] } = { sample, products: tryProducts };
  const sampleChoice = !trying && !templateMode && (!hasOwnProducts || sample) ? { on: sample, set: setSample } : null;
  /* the design this page is built on, as it first came (a design he made himself goes back to Bastah's): the "original design" of the menu */
  const originalTheme = findTheme(trying?.id ?? (draft.theme ? baseTheme(draft.theme) : usingTheme)) ?? defaultTheme;

  /* where leaving goes: the dashboard, or the theme store from its button at the top left */
  const leave = () => {
    leavingPage.current = true;
    releaseLeave();
    const back = goBack.current;
    goBack.current = null;
    if (back) back();
    else router.push(leaveTo.current);
  };
  const tryExit = (to = home) => { goBack.current = null; leaveTo.current = to; if (dirty) setExiting(true); else if (staffSending.current.n) void staffSending.current.last.then((ok) => ok && leave()); else leaveFirst(leave); };

  /* The red frame and the red dot go away as soon as the field they point at is fixed */
  const problemNow = firstProblem(draft);
  /* leaving with the name or a contact number missing: the work is kept as a draft, and the store does not go live with it */
  const asDraft = (notReadyToOpen && !trying) || (!!problemNow && !templateMode && !trying && (problemNow.id === "name" || problemNow.id === "whatsapp" || problemNow.id === "phone" || problemNow.id === "contact" || problemNow.id === "email" || problemNow.id === "social"));
  /* the leave question's two ways out: keep (as a draft, or saved to the store) and leave, or drop the changes and leave */
  const exitSave = () => { if (waitsForPicture()) return setExiting(false); if (asDraft) { if (keepWorkAndTheme(draft, !!trying)) { setSaved(JSON.stringify(draft)); void identityKept(); leave(); } else setExiting(false); return; } if (!save()) return setExiting(false);
    /* a staff design not kept (somebody else saved it meanwhile) stays here with his work: he leaves once it is saved */
    if (templateMode) void staffSending.current.last.then((ok) => (ok ? leave() : setExiting(false)));
    else leave();
  };
  const exitLeave = () => {
    /* his saved draft (a store not live yet) stays as he saved it; only the changes since go. The store language he
       picked in setup (kept alone in the draft, storage.ts pendingDraftLanguage) is not one of those changes: it stays */
    if (!templateMode) {
      const lang = pendingDraftLanguage();
      keepSavedDraft(draftBase.current && saved ? (JSON.parse(saved) as Draft) : null);
      if (lang && !pendingDraftLanguage()) keepLanguageOnly(lang);
    }
    setSaved(JSON.stringify(draft));
    leave();
  };
  const attnNow = attn && problemNow?.id === attn.id ? attn : null;
  /* The save button turns green and says "Saved" for a moment once the server has the save */
  const justSaved = !dirty && saving.state === "success";
  /* A save here goes straight to the store customers visit (not the starter template, a private template or the fake demo), so the bar says so */
  const live = !templateMode && !readOnly;
  /* a store that was never saved can be saved as it is: that first save opens it to customers. Until it can open, Save
     keeps the changes as the draft (saveAsDraft), so it works whenever there are changes. */
  const canSave = notReadyToOpen ? dirty : dirty || (live && !isOpen);
  /* Ctrl/Cmd+S (the keys effect above): the Save button's own press, when it can be pressed */
  saveKey.current = () => {
    if (canSave || saving.unsent) save();
  };

  const colorOk = HEX.test(draft.identity.color) ? draft.identity.color : undefined;
  /* what the Preview tab shows: the design as it is here now, saved or not (see showNowInPreview) */
  designNow.current = {
    config: draft.config,
    store: { name: draft.identity.name, description: draft.identity.description, descriptionEn: draft.identity.descriptionEn ?? "", color: colorOk, phone: draft.identity.phone },
    ...(draft.pages ? { pages: draft.pages } : {}),
    sample,
  };
  const railBtn = (key: Tab, label: string, ic: React.ReactNode) => (
    <button
      type="button"
      onClick={() => {
        setTab(key);
        setOptionsAsk(null);
        /* on a page of the store, Design options and Store wording open their own panels; Page elements is the page's */
        setPagePanel(key === "pages");
        setPanelOpen(true);
        setEditing(null);
        setSelected(null);
        setPic(null);
        scrollPanel("top");
      }}
      aria-label={label}
      title={label}
      aria-pressed={tab === key && panelOpen && !(phone && phoneStore)}
      className={`relative grid h-9 w-9 place-items-center rounded-xl transition ${tab === key && panelOpen && !(phone && phoneStore) ?"bg-primary/15 text-primary" : "text-muted hover:bg-fg/10 hover:text-fg"}`}
    >
      {ic}
      {attnNow && attnNow.tab === key && <span aria-hidden className="absolute end-1.5 top-1.5 h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500 ring-2 ring-card" />}
    </button>
  );

  /* the way to other themes, a small market stall under its striped awning (بسطة), an icon unlike every other button
     (owner, 22 Dec 2026). It asks first when there are changes not saved. */
  const themeStore = (
    <button type="button" onClick={() => tryExit("/themes")} title={t.themeStore} aria-label={t.themeStore} className="dz-stall">
      {/* the stall: its Dark body with a doorway, and the awning of five stripes over it */}
      <svg viewBox="0 0 34 30" width="34" height="30" aria-hidden>
        <path d="M4 11h26v15a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3Z" className="fill-fg" />
        <path d="M13 29v-7.500a4 4 0 0 1 8 0V29Z" className="fill-lavender" />
        <g className="dz-awning">
          {[0, 1, 2, 3, 4].map((i) => (
            <path key={i} d={`M${2 + i * 6} 2h6v9.500a3 3 0 0 1-6 0Z`} className={i % 2 ? "fill-white" : "fill-lavender"} />
          ))}
          <path d="M2 11.500V4a2 2 0 0 1 2-2h26a2 2 0 0 1 2 2v7.500M2 11.500a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" className="fill-none stroke-fg" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>
    </button>
  );

  const pill = "rounded-xl border border-fg/15 px-2 py-2 sm:px-3 text-sm font-semibold transition hover:bg-soft";

  return (
    /* the store's one language, for what the panels check of his store (its pages: useStoreData StoreShownIn) */
    <StoreShownIn.Provider value={onlyLang}>
    <div
      ref={root}
      /* the starter template or a Diwan theme: no way into a merchant's pages (his products, his subscribers) from the panels */
      onClickCapture={templateMode ? stayInDiwan : undefined}
      className={`dash relative flex h-screen flex-col overflow-hidden bg-page ${templateMode ? "[&_a[href='/products'][rel=noreferrer]]:hidden [&_a[href^='/marketing/']]:hidden" : ""}`}
    >
      {/* Top bar */}
      {/* On a phone the bar takes two rows: the buttons above, the theme's name, its badge and the page being edited below */}
      <div ref={bar} className="relative z-40 flex shrink-0 flex-wrap items-center gap-1 border-b border-fg/10 bg-card px-2 py-1.5 sm:gap-2 sm:px-4 lg:h-12 lg:flex-nowrap lg:gap-3 lg:py-0">
        {/* the way out comes first, as an arrow back (it asks first when there are changes not saved) */}
        <button ref={exitBtn} type="button" onClick={() => tryExit()} aria-label={t.exit} title={t.exit} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-fg/10 hover:text-fg">
          <span className="rtl:-scale-x-100">{railIcons.back}</span>
        </button>
        <div className="order-last mt-1.5 flex w-full min-w-0 items-center gap-2 border-t border-fg/10 pt-1.5 lg:order-none lg:mt-0 lg:w-auto lg:flex-[1_1_0%] lg:gap-3 lg:border-t-0 lg:pt-0">
        <span className="min-w-[4rem] max-w-[12rem] truncate text-sm font-extrabold">{activeTheme || t.themeName}</span>
        {templateMode ? (
          <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-lavender-wash px-3 py-1 text-xs font-bold text-primary">
            <span className="truncate">{catalogTheme ? `${t.catalogBadge}: ${catalogTheme.name}` : t.templateBadge}</span>
          </span>
        ) : readOnly ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-lavender-wash px-3 py-1 text-xs font-bold text-primary">
            {t.demoView}
          </span>
        ) : trying && !tryDone ? (
          <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-lavender-wash px-3 py-1 text-xs font-bold text-primary">
            <span className="truncate">{t.trying}: {trying.name[lang]}</span>
          </span>
        ) : isOpen && pauseRead !== "ready" ? (
        /* open or closed is not known yet: neither is said */
        null
        ) : isOpen && closed ? (
        <span title={closed === "ready" ? t.closedHint : t.pausedHint} className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-800">
          {closed === "ready" ? t.closed : t.paused}
        </span>
        ) : isOpen ? (
        <span title={t.publishedHint} className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-success-tint px-3 py-1 text-xs font-bold text-success">
          {t.published}
        </span>
        ) : (
        /* never saved yet: customers cannot see the store until the first save */
        <span title={autoOpen ? t.notLiveHint : t.notLiveHintClosed} className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-fg/10 px-3 py-1 text-xs font-bold text-muted">
          {t.notLive}
        </span>
        )}

        {/* On a phone the page being edited sits at the end of the second row, with room for its name */}
        <div className="relative ms-auto min-w-0 shrink-0 lg:ms-0 lg:shrink">
          <button type="button" onClick={() => { setPagesMenu((o) => !o); setMoreMenu(false); }} aria-expanded={pagesMenu} className={`${pill} flex max-w-full items-center gap-2 whitespace-nowrap`}>
            <span className="min-w-0 max-w-[8rem] truncate sm:max-w-[14rem] lg:max-w-[10rem] xl:max-w-none">{openedPage !== null ? storePages.find((p) => p.id === openedPage)?.title ?? t.pages[0] : sysView ? storePageT[lang][sysView][0] : t.pages[0]}</span>
            <span className={`transition-transform ${pagesMenu ? "rotate-180" : ""}`}>{railIcons.chevron}</span>
          </button>
          {pagesMenu && (
            <ul className="absolute end-0 top-full z-40 mt-2 max-h-[min(70vh,34rem)] w-60 overflow-y-auto rounded-2xl bg-card p-1.5 shadow-2xl ring-1 ring-fg/10 lg:end-auto lg:start-0">
              <li>
                <button
                  type="button"
                  onClick={() => openStore(null)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-start text-sm font-bold transition ${openedPage === null && !sysView ? "bg-primary/15 text-primary" : "hover:bg-soft"}`}
                >
                  {t.pages[0]}
                </button>
              </li>
              {/* the store's other pages: each opens in the preview with its own settings beside it */}
              {storePageList.map((v) => (
                <li key={v}>
                  <button
                    type="button"
                    onClick={() => openStore(v)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-start text-sm font-semibold transition ${sysView === v ? "bg-primary/15 font-bold text-primary" : "hover:bg-soft"}`}
                  >
                    {storePageT[lang][v][0]}
                  </button>
                </li>
              ))}
              {storePages.length > 0 && <li aria-hidden className="mx-3 mt-1 border-t border-fg/10 pb-1 pt-2 text-[11px] font-bold text-muted">{lang === "ar" ? "صفحاتك" : "Your pages"}</li>}
              {storePages.map((p) => (
                <li key={p.id}>
                  {delAsk === p.id ? (
                    <div className="flex items-center gap-2 rounded-xl bg-rose-500/10 px-3 py-2">
                      <span className="flex-1 text-xs text-rose-700">{/* the same question as the page's own «حذف هذه الصفحة» button (PageEditor) */}{lang === "ar" ? "هل تريد حذف هذه الصفحة؟ تُحذف من متجرك عند الحفظ." : "Delete this page? It leaves your store when you save."}{linksTo(p.id).length > 0 && <span className="mt-0.5 block">{pageLinksNote(lang, linksTo(p.id))}</span>}</span>
                      <button type="button" disabled={readOnly} onClick={() => { removePage(p.id); setDelAsk(null); }} className="shrink-0 rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-40">{lang === "ar" ? "نعم، احذف" : "Yes, delete"}</button>
                      <button type="button" onClick={() => setDelAsk(null)} className="shrink-0 rounded-md border border-fg/20 px-2.5 py-1 text-xs font-semibold">{lang === "ar" ? "إلغاء" : "Cancel"}</button>
                    </div>
                  ) : (
                    <div className={`flex items-center rounded-xl transition hover:bg-soft ${openedPage === p.id ? "bg-primary/15" : ""}`}>
                      <button type="button" onClick={() => { setPagesMenu(false); setOpenedPage(p.id); setSysView(null); setPanelOpen(true); }} className={`min-w-0 flex-1 truncate px-3 py-2.5 text-start text-sm font-medium ${openedPage === p.id ? "font-bold text-primary" : ""}`}>
                        {p.title}
                        {p.hidden && <span className="ms-1.5 text-[10px] font-semibold text-muted">{lang === "ar" ? "(مخفية)" : "(hidden)"}</span>}
                      </button>
                      <button type="button" disabled={readOnly} onClick={() => setDelAsk(p.id)} aria-label={lang === "ar" ? "حذف الصفحة" : "Delete the page"} title={lang === "ar" ? "حذف الصفحة" : "Delete the page"} className="me-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-rose-500/10 hover:text-rose-600 disabled:opacity-30">
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
                      </button>
                    </div>
                  )}
                </li>
              ))}
              {/* the starter template and a Diwan theme have no pages of their own */}
              {!templateMode && <li className="mt-1 border-t border-fg/10 pt-1">
                <button type="button" disabled={readOnly} title={readOnly ? t.demoBlocked : undefined} onClick={() => { setPagesMenu(false); setMakingPage(true); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-start text-sm font-bold text-primary transition hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent">
                  + {lang === "ar" ? "صفحة جديدة" : "New page"}
                </button>
              </li>}
            </ul>
          )}
          {makingPage && <NewPageDialog lang={lang} textLang={textLang} onClose={() => setMakingPage(false)} onCreated={(id) => { setMakingPage(false); setPagesVersion((v) => v + 1); setOpenedPage(id); setSysView(null); setPanelOpen(true); }} />}
        </div>
        </div>

        {/* what the store is seen on, in the middle of the bar: the two sides share what is left equally (the 48px is the
            back arrow and its gap). Below 1024px it is in the strip under the preview */}
        <div className="hidden shrink-0 rounded-xl border border-fg/15 p-0.5 lg:block"><DeviceSwitch lang={lang} phone={phoneView} set={setPhoneView} /></div>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-1 sm:gap-2 lg:flex-[1_1_48px] lg:gap-3">

        {/* On a phone the bar has no room for the message: a save that was stopped (or a change the tour does not allow) says so
            in a strip under the bar, with the way to the field */}
        {flash === "empty" && (
          <div role="alert" className="absolute inset-x-2 top-full z-40 mt-2 rounded-xl bg-card px-3 py-2 text-xs font-semibold shadow-lg ring-1 ring-fg/10 md:hidden">{emptyAsk}</div>
        )}
        {(flash === "errors" || flash === "full" || flash === "demo" || flash === "themeFail") && (
          <div role="status" className="absolute inset-x-2 top-full z-40 mt-2 flex items-center gap-2 rounded-xl bg-card px-3 py-2 text-xs font-semibold shadow-lg ring-1 ring-fg/10 md:hidden">
            {flash === "errors" && attnNow ? (
              <button type="button" onClick={() => showProblem(attnNow)} className="flex min-w-0 flex-1 items-center gap-2 text-start text-rose-700">
                <span aria-hidden className="h-2 w-2 shrink-0 animate-ping rounded-full bg-rose-500" />
                <span className="min-w-0 flex-1">{t.problems[attnNow.id]}</span>
                <span className="shrink-0 font-bold underline">{t.problemGo}</span>
              </button>
            ) : (
              <span className={`flex-1 ${flash === "demo" ? "text-primary" : "text-rose-600"}`}>
                {flash === "errors" ? t.errorsSave : flash === "full" ? t.errorsStorage : flash === "demo" ? t.demoBlocked : t.themeFail}
              </span>
            )}
            <button type="button" onClick={() => setFlash(null)} aria-label={t.cancel} className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted transition hover:bg-fg/10 hover:text-fg">
              <svg {...ico} className="h-3.5 w-3.5"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
        )}

        {/* his save was not kept: the design was changed in another window or device (see `elsewhere`) */}
        {elsewhere && (
          <div role="alert" className="absolute inset-x-2 top-full z-40 mx-auto mt-2 flex max-w-2xl flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 shadow-lg ring-1 ring-amber-500/40">
            <span className="min-w-0 flex-1 basis-60">{tb.elsewhere}</span>
            <button
              type="button"
              onClick={() => {
                /* the newest design as the store has it; his own stays one Undo away */
                const cur = draftRef.current;
                const newest = initial();
                newest.config = withoutUnboughtLooks(newest.config);
                if (cur) {
                  hist.current.past.push(cur);
                  hist.current.future = [];
                  hist.current.key = null;
                  hist.current.el = null;
                  hist.current.hand = 0;
                }
                /* The newest design is the store's own, not the theme being tried (?theme=): it is no longer tried, or the next
                   Save would name that theme as the one in use (markThemeInUse) for a design that is not it, in My themes,
                   in Diwan and in the server's check of a paid theme. The theme in use is read again, as it may have
                   changed with the newest design; ?theme= leaves the address, so a reload does not try it again. */
                if (trying) {
                  if (cur) triedIn.current.set(cur, trying);
                  triedIn.current.set(newest, null);
                  setTrying(null);
                  setTryDone(false);
                  dropThemeAddress();
                  setTryKept(true);
                }
                showThemeInUse();
                draftRef.current = newest;
                keepDraft(null);
                setDraft(newest);
                setSaved(JSON.stringify(newest));
                setElsewhere(false);
              }}
              className="shrink-0 rounded-lg bg-amber-500/20 px-2.5 py-1 font-bold transition hover:bg-amber-500/30"
            >
              {tb.loadNewest}
            </button>
            {/* saved now, it names the newest version, so the server keeps it (unless it changed yet again: then this says so again) */}
            <button type="button" onClick={() => void save()} className="shrink-0 rounded-lg px-2.5 py-1 font-bold underline underline-offset-2 transition hover:bg-amber-500/15">
              {tb.keepMine}
            </button>
          </div>
        )}

        {/* the starter template or a Diwan theme: another staff member saved it meanwhile (see `staffNewer`) */}
        {staffNewer && (
          <div role="alert" className="absolute inset-x-2 top-full z-40 mx-auto mt-2 flex max-w-2xl flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 shadow-lg ring-1 ring-amber-500/40">
            <span className="min-w-0 flex-1 basis-60">{tb.elsewhereStaff}</span>
            <button
              type="button"
              onClick={() => {
                /* the newest design; his own stays one Undo away */
                const cur = draftRef.current;
                if (!cur) return;
                hist.current.past.push(cur);
                hist.current.future = [];
                hist.current.key = null;
                hist.current.el = null;
                hist.current.hand = 0;
                const next: Draft = { ...cur, config: staffNewer.config };
                draftRef.current = next;
                staffVersion.current = staffNewer.version;
                setDraft(next);
                setSaved(JSON.stringify(next));
                setStaffNewer(null);
              }}
              className="shrink-0 rounded-lg bg-amber-500/20 px-2.5 py-1 font-bold transition hover:bg-amber-500/30"
            >
              {tb.loadNewest}
            </button>
            <button type="button" onClick={() => void save()} className="shrink-0 rounded-lg px-2.5 py-1 font-bold underline underline-offset-2 transition hover:bg-amber-500/15">
              {tb.keepMine}
            </button>
          </div>
        )}

        {/* the designer opened on changes he did not save last time (see `restored`) */}
        {restored && dirty && !elsewhere && (
          <div role="status" className="absolute inset-x-2 top-full z-40 mx-auto mt-2 flex max-w-2xl flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 shadow-lg ring-1 ring-amber-500/40">
            <span className="min-w-0 flex-1 basis-60">{tb.restored}</span>
            <button type="button" onClick={() => setRestored(null)} className="shrink-0 rounded-lg bg-amber-500/20 px-2.5 py-1 font-bold transition hover:bg-amber-500/30">
              {tb.restoredKeep}
            </button>
            <button
              type="button"
              onClick={() => {
                /* back to the design the store has; his unsaved changes stay one Undo away */
                const cur = draftRef.current;
                if (cur) {
                  hist.current.past.push(cur);
                  hist.current.future = [];
                  hist.current.key = null;
                  hist.current.el = null;
                  hist.current.hand = 0;
                }
                draftRef.current = restored;
                keepDraft(null);
                setDraft(restored);
                setSaved(JSON.stringify(restored));
                setRestored(null);
                setPagesVersion((v) => v + 1);
              }}
              className="shrink-0 rounded-lg px-2.5 py-1 font-bold underline underline-offset-2 transition hover:bg-amber-500/15"
            >
              {tb.restoredDrop}
            </button>
          </div>
        )}

        <span aria-live="polite" className="hidden min-w-0 shrink text-xs font-semibold leading-tight md:block">
          {flash === "empty" ? emptyAsk : flash === "theme" ? <span className="text-primary">{t.themeSaved}</span> : flash === "themeFail" ? <span className="text-rose-600">{t.themeFail}</span> : flash === "demo" ? <span className="text-primary">{t.demoBlocked}</span> : flash === "saved" ? null : flash === "savedExcept" ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-3 py-1.5 text-amber-800">
              {railIcons.check}
              {tb.savedExcept}
            </span>
          ) : flash === "errors" && attnNow ? (
            <button type="button" onClick={() => showProblem(attnNow)} className="inline-flex items-center gap-2 rounded-lg bg-rose-500/10 px-3 py-1.5 text-rose-700 transition hover:bg-rose-500/20">
              <span className="h-2 w-2 animate-ping rounded-full bg-rose-500" />
              {t.problems[attnNow.id]}
              <span className="font-bold underline">{t.problemGo}</span>
            </button>
          ) : flash === "errors" && problemNow ? <span className="text-rose-600">{t.errorsSave}</span> : flash === "full" ? <span className="text-rose-600">{t.errorsStorage}</span> : problemNow && (problemNow.id === "contact" || problemNow.id === "phone" || problemNow.id === "whatsapp") ? (
            /* a store nobody can reach (no number, or a wrong one) is pointed out all the time, not only after a save */
            <button type="button" onClick={() => showProblem(problemNow)} className="inline-flex items-center gap-2 rounded-lg bg-amber-500/15 px-3 py-1.5 text-amber-800 transition hover:bg-amber-500/25">
              {t.problems[problemNow.id]}
              <span className="font-bold underline">{t.problemGo}</span>
            </button>
          ) : dirty ? (
            /* the longer "customers don't see these yet" only where the bar has room for it */
            <span className="text-amber-600">{live ? <><span className="xl:hidden">{t.unsaved}</span><span className="hidden xl:inline">{t.unsavedLive}</span></> : t.unsaved}</span>
          ) : null}
        </span>
        {templateMode && !catalogTheme && (
          <button
            type="button"
            onClick={() =>
              setAsk({
                text: t.restoreMainAsk,
                yes: t.restoreMain,
                /* only on screen, as every change here: Undo takes it back, Save sends it */
                run: () => {
                  setEditing(null);
                  setSelected(null);
                  update((d) => ({ ...d, config: defaultConfig }));
                },
              })
            }
            className="h-9 min-w-0 shrink truncate rounded-xl border border-amber-500/50 px-2 sm:shrink-0 sm:px-4 text-sm font-semibold text-amber-800 transition hover:bg-amber-500/15"
          >
            <span className="sm:hidden">{tb.restoreShort}</span>
            <span className="hidden sm:inline">{t.restoreMain}</span>
          </button>
        )}
        {templateMode && templateErr && (
          /* under the bar, as the other "not saved" notes: in it, it left the buttons no room */
          <div role="alert" className="absolute inset-x-2 top-full z-40 mx-auto mt-2 flex max-w-2xl items-center gap-2 rounded-xl bg-card px-3 py-2 text-xs font-semibold text-rose-700 shadow-lg ring-1 ring-rose-500/40">
            <span className="min-w-0 flex-1">
              {catalogTheme ? t.catalogSaveFail : lang === "ar" ? "لم يُحفظ القالب. حاول مجددًا، وإن تكرر ذلك فسجّل الدخول إلى الديوان من جديد." : "The template was not saved. Try again. If it keeps happening, sign in to Diwan again."}
            </span>
            <button type="button" onClick={() => setTemplateErr(false)} aria-label={t.cancel} className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted transition hover:bg-fg/10 hover:text-fg">
              <svg {...ico} className="h-3.5 w-3.5"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
        )}
        <div className="flex items-center">
          <button type="button" onClick={() => travel(false)} disabled={readOnly || hist.current.past.length === 0} aria-label={tb.undo} title={tb.undo} className="grid h-9 w-8 place-items-center sm:w-9 rounded-lg text-muted transition hover:bg-fg/10 hover:text-fg disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent">
            <span className="rtl:-scale-x-100">{railIcons.undo}</span>
          </button>
          <button type="button" onClick={() => travel(true)} disabled={readOnly || hist.current.future.length === 0} aria-label={tb.redo} title={tb.redo} className="grid h-9 w-8 place-items-center sm:w-9 rounded-lg text-muted transition hover:bg-fg/10 hover:text-fg disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent">
            <span className="rtl:-scale-x-100">{railIcons.redo}</span>
          </button>
        </div>
        {!templateMode && themeStore}
        {/* on a phone the menu hangs from the bar's end, not from its button: the line and Save after the button push it so
            far in that the menu ran off the screen */}
        <div className="sm:relative">
          <button type="button" onClick={() => { setPagesMenu(false); leaveName(() => { setMoreMenu((o) => !o); setThemeName(null); }); }} aria-label={t.more} aria-expanded={moreMenu} className="grid h-9 w-9 place-items-center rounded-lg transition hover:bg-fg/10">
            {railIcons.more}
          </button>
          {moreMenu && (
            <div className="absolute end-2 top-full z-40 mt-2 w-64 overflow-hidden rounded-2xl sm:end-0 bg-card p-1.5 shadow-2xl ring-1 ring-fg/10">
              <a
                href={templateMode ? STAFF_NOW : "/preview"}
                target="_blank"
                rel="noreferrer"
                /* opened by this page, so the preview can read the design as it is here now (unsaved changes too); a blocked
                   window, or a middle click, opens the saved store as before */
                onClick={(e) => {
                  setMoreMenu(false);
                  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                  if (window.open(templateMode ? STAFF_NOW : `/preview?${DESIGN_NOW_PARAM}=1`, "_blank")) e.preventDefault();
                }}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition hover:bg-soft"
              >
                {railIcons.external}
                {t.previewBtn}
              </a>
              {sampleChoice && (
                <button type="button" role="switch" aria-checked={sampleChoice.on} onClick={() => sampleChoice.set(!sampleChoice.on)} className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-start text-sm font-semibold transition hover:bg-soft">
                  <span className="min-w-0 flex-1">
                    {SAMPLE_WORDS[lang].label}
                    <span className="mt-0.5 block text-[11px] font-normal text-muted">{SAMPLE_WORDS[lang].hint}</span>
                  </span>
                  <span aria-hidden className={`mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${sampleChoice.on ? "justify-end bg-ink" : "justify-start bg-fg/20"}`}><span className="h-4 w-4 rounded-full bg-white shadow" /></span>
                </button>
              )}
              <button type="button" onClick={() => { setMoreMenu(false); setLang(lang === "ar" ? "en" : "ar"); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-start text-sm font-semibold transition hover:bg-soft">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18" /></svg>
                {TRANSLATE_WORDS[lang].menu}
              </button>
              <a href={templateMode ? "/store?original=1" : `/store?theme=${themeAddress(originalTheme.id)}`} target="_blank" rel="noreferrer" onClick={() => setMoreMenu(false)} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition hover:bg-soft">{railIcons.external}{t.starter}</a>
              {!templateMode && (
                /* the design the store is built on, as it first came, back in the draft: one step Undo can take back, saved only with Save */
                <button
                  type="button"
                  disabled={readOnly}
                  title={readOnly ? t.demoBlocked : undefined}
                  onClick={() => {
                    setMoreMenu(false);
                    setAsk({
                      text: t.restoreOriginalAsk,
                      yes: t.restoreOriginal,
                      run: () => {
                        setEditing(null);
                        setSelected(null);
                        update((d) => ({ ...d, config: adoptTheme(d.config, originalTheme.build(lang, { samples: false, storeName: d.identity.name })) }));
                      },
                    });
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-start text-sm font-semibold transition hover:bg-soft disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  {railIcons.reset}
                  {t.restoreOriginal}
                </button>
              )}
              {templateMode && !catalogTheme && (
                <a href="/store?starter=1" target="_blank" rel="noreferrer" onClick={() => setMoreMenu(false)} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition hover:bg-soft">{railIcons.external}{t.templatePreview}</a>
              )}
              {/* a theme kept here would go to the merchant's own My themes */}
              {templateMode ? null : themeName === null ? (
                <button type="button" disabled={readOnly} title={readOnly ? t.demoBlocked : undefined} onClick={() => { themeKept.current = null; themeSave.reset(); setThemeName(t.themeDefaultName); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-start text-sm font-semibold transition hover:bg-soft disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent">{railIcons.bookmark}{t.saveAsTheme}</button>
              ) : (
                <div className="rounded-xl bg-soft p-3">
                  <input autoFocus value={themeName} readOnly={themeSave.state === "loading" || themeSave.state === "success"} onChange={(e) => setThemeName(e.target.value)} placeholder={t.themeNamePh} aria-label={t.themeNamePh} maxLength={NAME_MAX} className={`${input} h-10`} />
                  <div className="mt-2 flex gap-2">
                    <StatefulButton
                      type="button"
                      onClick={() => {
                        /* a paid theme he has not bought can be tried, not kept as a design of his own (that would be using it) */
                        const held = unbought();
                        if (held) {
                          setThemeName(null);
                          setMoreMenu(false);
                          tellNotBought(held);
                          return;
                        }
                        if (themeSave.state === "success") return;
                        const said = (what: "theme" | "themeFail") => {
                          setThemeName(null);
                          setMoreMenu(false);
                          setFlash(what);
                          setTimeout(() => setFlash(null), 3500);
                        };
                        const title = themeName.trim() || t.themeDefaultName;
                        const kept = themeKept.current;
                        if (kept) {
                          /* a name changed after a failed send: the kept theme takes the new name before it is sent again */
                          if (kept.id && title !== kept.title) {
                            renameTheme(kept.id, title);
                            themeKept.current = { ...kept, title };
                            /* the same name again: written again, so a refused save is sent again */
                          } else if (kept.id) renameTheme(kept.id, title);
                        } else {
                          const had = new Set(loadThemeState().custom.map((c) => c.id));
                          if (saveDesignAsTheme(title, draft.config) !== "ok") return said("themeFail");
                          themeKept.current = { id: loadThemeState().custom.find((c) => !had.has(c.id))?.id ?? "", title };
                        }
                        const mine = themeKept.current;
                        /* closed and opened again meanwhile: the new box is not this save's to close */
                        void themeSave.send().then((ok) => ok && setTimeout(() => themeKept.current === mine && said("theme"), SAVED_CLOSE_MS));
                      }}
                      state={themeSave.state}
                      className="rounded-md bg-ink px-3 py-1.5 text-xs font-semibold text-onink"
                    >
                      {t.save}
                    </StatefulButton>
                    <button type="button" disabled={themeSave.state === "loading"} onClick={() => leaveName(() => setThemeName(null))} className="rounded-md border border-fg/20 px-3 py-1.5 text-xs font-semibold disabled:opacity-50">{t.cancel}</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* the store can't open yet: why Save only keeps a draft, said right by the button */}
        {notReadyToOpen && (
          <span id="dz-draft-line" className="min-w-0 max-w-[10rem] shrink text-[11px] font-medium leading-tight text-muted sm:max-w-[15rem]">
            {t.draftLine}
          </span>
        )}
        {/* it keeps its colour while the save goes (not faded as "nothing to save"); "Try again" can be pressed again */}
        <StatefulButton
          type="button"
          onClick={() => save()}
          state={saving.state}
          successText={t.saving}
          disabled={!canSave && !saving.unsent}
          aria-describedby={notReadyToOpen ? "dz-draft-line" : undefined}
          className={`h-9 shrink-0 whitespace-nowrap rounded-xl px-3 text-sm font-semibold transition disabled:cursor-not-allowed sm:px-5 ${justSaved ? "bg-success-fill text-fg" : saving.state === "idle" ? "bg-ink text-onink hover:bg-deep disabled:opacity-40" : "bg-ink text-onink"}`}
        >
          {/* the only save button, so even on a phone it says what it does (a short word). It always says Save: until the
              store can open it keeps a draft (the line beside it says why), and "Save as draft" is offered only when he
              leaves with changes not saved (owner, 18 Dec 2026) */}
          <span className="inline-flex items-center justify-center gap-1.5">
            {railIcons.save}
            <span className="sm:hidden">{t.saveShort}</span>
            <span className="hidden sm:inline">{t.save}</span>
          </span>
        </StatefulButton>
        </div>
      </div>

      {/* the first save opens the store: until it can sell, the save waits and this says what is missing */}
      {notReadyToOpen && (
        <div className="shrink-0 border-b border-fg/10 bg-card px-3 py-2 sm:px-4">
          <SellNeeds lang={lang} missing={sell.missing} why={sell.why} className="!py-2" />
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Icon rail */}
        <nav aria-label={t.title} className="flex shrink-0 items-center gap-2 border-b border-fg/10 bg-card p-2 lg:w-12 lg:flex-col lg:border-b-0 lg:border-e lg:py-3">
          <button type="button" onClick={() => setPanelOpen((o) => !o)} aria-label={panelOpen ? t.rail.collapse : t.rail.expand} title={panelOpen ? t.rail.collapse : t.rail.expand} className="hidden h-9 w-9 place-items-center rounded-xl text-muted transition hover:bg-fg/10 hover:text-fg lg:grid">
            {railIcons.collapse}
          </button>
          {railBtn("pages", t.rail.pages, railIcons.pages)}
          {railBtn("options", t.rail.options, railIcons.options)}
          {railBtn("texts", t.rail.texts, railIcons.texts)}
          {/* On a phone or a tablet: the settings or the store, each on the whole screen */}
          <div role="group" aria-label={t.rail.phoneSwitch} className="ms-auto flex shrink-0 rounded-xl border border-fg/15 p-0.5 lg:hidden">
            {([false, true] as const).map((store) => {
              const on = store ? phoneStore || !panelOpen : panelOpen && !phoneStore;
              return (
                <button key={String(store)} type="button" aria-pressed={on} onClick={() => (store ? setPhoneStore(true) : setPanelOpen(true))} className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition ${on ? "bg-ink text-onink" : "text-muted hover:bg-fg/10 hover:text-fg"}`}>
                  {store && railIcons.eye}
                  {store ? t.rail.phonePreview : t.rail.phoneSettings}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Panel. The text color is the one the store draws (an automatic one where his vanishes on the background). */}
        {panelOpen && (
          <TextColorNow.Provider value={legibleOn(draft.config.theme.text, draft.config.theme.background)}>
          <PageLookNow.Provider value={pageLook}>
          <UsingTheme.Provider value={trying?.id ?? (draft.theme ? baseTheme(draft.theme) : usingTheme)}>
          <StoreColorNow.Provider value={/^#[0-9a-f]{6}$/i.test(draft.identity.color) ? draft.identity.color : "#ae72ff"}>
          <SampleProducts.Provider value={sampleChoice}>
          <PreviewProducts.Provider value={previewOfLinks}>
          {/* the Shop now target, worked out once from the home design (draft, never viewDraft: the store's ctx.shop on every
              page is the home page's products part) for every panel, a page's blocks included */}
          <HomeShopNow cfg={draft.config} lang={lang}>
          <OpenPage.Provider value={(id) => { setOpenedPage(id); setSysView(null); setPanelOpen(true); }}>
          <NeedsTexts.Provider value={needsHere}>
          <TextLang.Provider value={textLang}>
          {/* --sf-heading: the store's titles font, so the font pickers' "like the titles" choice writes in it */}
          <aside ref={panelAside} className={`relative flex min-h-0 flex-1 flex-col bg-card ${phoneStore ? "max-lg:hidden" : ""} lg:w-[var(--panel-w)] lg:flex-none lg:shrink-0 lg:border-e lg:border-fg/10`} style={{ "--sf-heading": headingFamily(draft.config.theme), "--panel-w": `${panelW}px` } as React.CSSProperties}>
            {/* its edge: drag (or arrow keys) to make the panel wider or narrower, double-click for its usual size. The
                handle sits just outside the panel, so the panel's scrollbar (at the same edge) stays its own */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label={t.rail.resize}
              title={t.rail.resize}
              aria-valuemin={PANEL_MIN}
              aria-valuemax={PANEL_MAX}
              aria-valuenow={panelW}
              tabIndex={0}
              onPointerDown={startResize}
              onDoubleClick={() => sizePanel(PANEL_W)}
              onKeyDown={(e) => {
                const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
                const step = e.shiftKey ? 64 : 16;
                if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                  e.preventDefault();
                  sizePanel(panelW + ((e.key === "ArrowRight") !== rtl ? step : -step));
                }
              }}
              className="group absolute inset-y-0 -end-2.5 z-30 hidden w-2.5 cursor-col-resize touch-none outline-none lg:block"
            >
              <span aria-hidden className="absolute inset-y-0 start-0 w-0.5 bg-primary opacity-0 transition group-hover:opacity-60 group-focus-visible:opacity-100 group-active:opacity-100" />
            </div>
            {/* on a phone the tour's floating bar is over the panel: its end can be scrolled clear of it */}
            <div ref={panelBox} className="min-h-0 flex-1 overflow-y-auto max-lg:[html:has(.demo-pill)_&]:pb-28">
              {!pic && openedPage !== null && pagePanel && (
                <>
                  {editing === null && <PageEditor lang={lang} textLang={textLang} id={openedPage} version={pagesVersion} links={linksTo(openedPage)} onBack={() => setOpenedPage(null)} onChanged={() => setPagesVersion((v) => v + 1)} onDelete={() => removePage(openedPage)} />}
                  <PagesPanel lang={lang} draft={forPanels(viewDraft, viewUpdate)[0]} update={forPanels(viewDraft, viewUpdate)[1]} editing={editing} setEditing={setEditingView} focus={focus} onlyElements emptyNote={pageRec && (pageRec.rich?.[textLang] || pageRec.content[textLang]?.trim()) ? (lang === "ar" ? { title: "لا توجد عناصر إضافية بعد", text: "يرى عملاؤك عنوان الصفحة ونصها. أضف عنصرًا ليظهر تحت نص الصفحة." } : { title: "No extra blocks yet", text: "Customers see the page's title and text. Add a block to show it under the page text." }) : undefined} />
                </>
              )}
              {pic && <ProductPicturePanel lang={lang} name={pic.name} image={pic.image} value={pic.focus} onChange={setPicFocus} onBack={() => setPic(null)} blocked={readOnly} onBlocked={blockedNote} />}
              {!pic && openedPage === null && sysView && pagePanel && (
                <StorePagePanel lang={lang} page={sysView} draft={forPanels(draft, update)[0]} update={forPanels(draft, update)[1]} preview={sysView === "product" ? { id: previewProduct, set: setPreviewProduct, list: (tryProducts ?? readProducts(true)).map((p) => ({ id: p.id, name: p.name })) } : undefined} blocks={blockPage ? { draft: forPanels(viewDraft, viewUpdate)[0], update: forPanels(viewDraft, viewUpdate)[1], editing, setEditing: setEditingView, focus } : undefined} onOptions={() => { setPagePanel(false); setTab("options"); setOptionsAsk(null); scrollPanel("top"); }} />
              )}
              {!pic && ((openedPage === null && !sysView) || !pagePanel) && tab === "pages" && <PagesPanel lang={lang} draft={forPanels(draft, update)[0]} update={forPanels(draft, update)[1]} editing={editing} setEditing={setEditingHome} focus={focus} onSub={onSub} />}
              {!pic && ((openedPage === null && !sysView) || !pagePanel) && tab === "texts" && <TextsPanel lang={lang} draft={forPanels(draft, update)[0]} update={forPanels(draft, update)[1]} />}
              {!pic && ((openedPage === null && !sysView) || !pagePanel) && tab === "options" && <OptionsPanel key={optionsAsk?.n ?? 0} lang={lang} draft={forPanels(draft, update)[0]} update={forPanels(draft, update)[1]} attn={attnNow?.id} ask={optionsAsk?.screen} openStorePage={openStore} />}
            </div>
            {/* What saving does (the one Save button is in the top bar). On a phone or a tablet the round "Bug or idea?" button sits
                at the end of this strip, so the words leave it room. */}
            <div className="shrink-0 border-t border-fg/10 p-3 max-lg:pe-14">
              {onlyLang && arabicText && !oneLangSeen && (
                /* a store in one language and the designer in the other: the boxes write the store's language */
                <div role="status" className="mb-2 space-y-1 rounded-lg bg-amber-500/15 px-2.5 py-2 text-xs font-semibold text-amber-800">
                  <p>{TRANSLATE_WORDS[lang].oneLang}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button type="button" onClick={() => switchFromNote(onlyLang)} className="rounded-md bg-amber-800 px-2.5 py-1 font-bold text-white">{TRANSLATE_WORDS[lang].go}</button>
                    <button type="button" onClick={() => setOneLangSeen(true)} className="rounded-md px-2.5 py-1 font-bold underline hover:bg-amber-500/15">{TRANSLATE_WORDS[lang].ignore}</button>
                  </div>
                </div>
              )}
              {!onlyLang && (changedIn.en > ignored.en || changedIn.ar > ignored.ar) && (
                /* texts changed in one language only: the other one is still to be written */
                <div role="status" className="mb-2 space-y-1 rounded-lg bg-amber-500/15 px-2.5 py-2 text-xs font-semibold text-amber-800">
                  {/* one note at a time (two stacked covered the end of the panel): the texts changed here first, with
                      the way to the other language; the ones changed in the other language once those are done */}
                  {changedIn[lang] > 0 ? <p>{TRANSLATE_WORDS[lang].here(changedIn[lang])}</p> : <p>{TRANSLATE_WORDS[lang].there(changedIn[lang === "ar" ? "en" : "ar"])}</p>}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {changedIn[lang] > 0 && <button type="button" onClick={() => switchFromNote(lang === "ar" ? "en" : "ar")} className="rounded-md bg-amber-800 px-2.5 py-1 font-bold text-white">{TRANSLATE_WORDS[lang].go}</button>}
                    <button type="button" onClick={() => setIgnored(changedIn)} className="rounded-md px-2.5 py-1 font-bold underline hover:bg-amber-500/15">{TRANSLATE_WORDS[lang].ignore}</button>
                  </div>
                </div>
              )}
              <p className="text-xs text-muted">{catalogTheme ? t.catalogNote : templateMode ? t.templateNote : live ? t.note : t.noteMine}</p>
            </div>
          </aside>
          </TextLang.Provider>
          </NeedsTexts.Provider>
          </OpenPage.Provider>
          </HomeShopNow>
          </PreviewProducts.Provider>
          </SampleProducts.Provider>
          </StoreColorNow.Provider>
          </UsingTheme.Provider>
          </PageLookNow.Provider>
          </TextColorNow.Provider>
        )}

        {/* Preview: the store can be made smaller to see it all, and moved around. On a phone or a tablet it gives the screen to the open
            panel; it zooms in on the footer only once it is shown (frameOn), so the footer is in view when he switches to it. */}
        <div data-designer-preview="" className={`flex min-h-0 min-w-0 flex-1 flex-col ${phone && panelOpen && !phoneStore ? "hidden" : ""}`}>
        {phoneView ? (
          <PhoneView lang={lang} version={draft} sample={sample} staff={templateMode} onComputer={() => setPhoneView(false)} />
        ) : (
        <Preview
          lang={lang}
          reveal={reveal}
          device={setPhoneView}
          frameOn={panelOpen && !pic && !(phone && !phoneStore) && (footerForm || (selected === "footer" && tab === "pages")) ? "footer" : null}
          config={draft.config}
          typing={typing}
          name={draft.identity.name}
          description={(textLang === "en" ? draft.identity.descriptionEn : draft.identity.description) ?? ""}
          onlyLang={onlyLang ?? undefined}
          color={colorOk}
          phone={draft.identity.phone}
          selected={selected}
          sample={sample}
          products={tryProducts}
          showPage={openedPage}
          showProduct={productView}
          showProductId={previewProduct}
          showCart={cartView}
          showView={sysView === "category" || sysView === "search" || sysView === "searchNone" || sysView === "notFound" ? sysView : null}
          cartStep={sysView === "checkout" ? "details" : sysView === "thanks" ? "done" : "cart"}
          showMenu={menuView && tab === "pages"}
          openCart={showCartPage}
          acts={acts}
        />
        )}
        </div>
      </div>

      {/* the question about a small form of the designer (a theme's name, a new page, a report): the design's own is below */}
      <LeaveAsk home={home} watch={!dirty} />
      {/* the designer's notes (a block removed, with Undo) in the shared toast stack */}
      <ToastHost />
      {/* "Bug or idea?": a report or an idea with pictures, sent as a support ticket with its kind and where he was */}
      {/* (a merchant's ticket: not for staff on the starter template or a Diwan theme) */}
      {!templateMode && <BugReport
        lang={lang}
        /* small and round also while the preview shows the cart or checkout, so it doesn't sit over their Checkout button */
        lift={(phone && panelOpen && !phoneStore) || sysView === "cart" || sysView === "checkout"}
        where={[
          activeTheme || t.themeName,
          openedPage !== null ? storePages.find((p) => p.id === openedPage)?.title ?? t.pages[0] : sysView ? storePageT[lang][sysView][0] : t.pages[0],
          (() => { const sec = draft.config.sections.find((x) => x.id === (editing ?? selected)); return sec ? t.elements[sec.type] : ""; })(),
        ].filter(Boolean).join(" · ")}
      />}

      {exiting && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
          {asDraft ? (
            /* kept as a draft (the store can't open yet, or its name or a contact number is missing): the stall in dashes
               with the «مسودة» stamp (owner's spec, 18 Dec 2026); the same buttons, Escape and keyboard as below */
            <DraftLeaveDialog
              boxRef={exitDialog}
              lang={lang}
              title={t.modal.title}
              lead={notReadyToOpen && !trying ? t.modal.notReadyLead : t.modal.draftLead}
              text={notReadyToOpen && !trying ? t.modal.notReadyText : t.modal.draftText}
              stamp={t.modal.stamp}
              saveLabel={t.modal.draftExit}
              stayLabel={t.modal.stay}
              leaveLabel={t.modal.leave}
              onSave={exitSave}
              onStay={() => setExiting(false)}
              onLeave={exitLeave}
            />
          ) : (
          <div ref={exitDialog} role="dialog" aria-modal="true" aria-label={t.modal.title} className="dash w-full max-w-sm rounded-3xl bg-card p-6 text-center text-fg shadow-2xl ring-1 ring-fg/10 sm:p-7">
            {/* a soft warning mark, then what happens, then one clear way forward and the two quieter ones under it */}
            <span aria-hidden className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-amber-500/15 text-amber-600 ring-8 ring-amber-500/5">
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></svg>
            </span>
            <h2 className="mt-4 text-lg font-bold">{t.modal.title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{t.modal.body}</p>
            <button type="button" onClick={exitSave} className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-bold text-onink shadow-sm transition hover:bg-deep">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" /><path d="M17 21v-8H7v8M7 3v5h8" /></svg>
              {t.modal.saveExit}
            </button>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" autoFocus onClick={() => setExiting(false)} className="h-11 whitespace-nowrap rounded-xl border border-fg/15 px-3 text-sm font-semibold transition hover:bg-soft">{t.modal.stay}</button>
              <button type="button" onClick={exitLeave} className="h-11 whitespace-nowrap rounded-xl px-3 text-sm font-semibold text-rose-600 transition hover:bg-rose-500/10">{t.modal.leave}</button>
            </div>
          </div>
          )}
        </div>
      )}

      {ask && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && setAsk(null)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="designer-ask" onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setAsk(null))} className="dash w-full max-w-sm rounded-3xl bg-card p-6 text-fg shadow-2xl ring-1 ring-fg/10 sm:p-7">
            <p id="designer-ask" className="text-sm leading-relaxed">{ask.text}</p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" autoFocus onClick={() => setAsk(null)} className="h-11 rounded-xl border border-fg/15 px-3 text-sm font-semibold transition hover:bg-soft">{t.cancel}</button>
              <button
                type="button"
                onClick={() => {
                  const go = ask.run;
                  setAsk(null);
                  go();
                }}
                className="h-11 rounded-xl bg-ink px-3 text-sm font-semibold text-onink transition hover:bg-deep"
              >
                {ask.yes}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </StoreShownIn.Provider>
  );
}

/* every list of blocks of the design: the home page's and the other pages' own (a move or a picture edited in the preview
   belongs to whichever holds that block) */
const mapBlocks = (c: StorefrontConfig, fn: (s: SectionConfig) => SectionConfig): StorefrontConfig => ({
  ...c,
  sections: c.sections.map(fn),
  ...(c.pageBlocks ? { pageBlocks: Object.fromEntries(Object.entries(c.pageBlocks).map(([k, v]) => [k, v?.map(fn)])) as StorefrontConfig["pageBlocks"] } : {}),
});

/* what a change took away, if anything: one whole block (of any page's list) with the others kept, or one banner of a
   banners block (a new theme or a page swapped for another is not "removed") */
function removedOf(a: StorefrontConfig, b: StorefrontConfig): "block" | "banner" | null {
  const all = (c: StorefrontConfig) => [c.sections, ...Object.values(c.pageBlocks ?? {}).map((x) => x ?? [])].flat();
  const was = all(a);
  const now = all(b);
  const ids = new Set(was.map((x) => x.id));
  if (!now.every((x) => ids.has(x.id))) return null;
  if (now.length === was.length - 1) return "block";
  if (now.length !== was.length) return null;
  const count = (l: SectionConfig[]) => l.reduce((n, x) => n + (x.type === "banners" ? x.settings.items.length : 0), 0);
  return count(now) === count(was) - 1 ? "banner" : null;
}

type Acts = Required<Omit<Design, "selected">>;

/* a link to a merchant's page pressed by staff (it would ask them for a merchant's sign-in): it goes nowhere */
function stayInDiwan(e: React.MouseEvent) {
  const a = (e.target as Element).closest?.<HTMLAnchorElement>("a[href]");
  if (a && a.origin === window.location.origin && pageAccess(a.pathname, a.search) === "merchant") e.preventDefault();
}

/* typing in the same box after this long a pause starts a new Undo step */
const UNDO_PAUSE_MS = 2500;

/**
 * The store in the canvas. It only draws again when what it shows changes, not on every change of the designer around it
 * (a menu, a message, a panel opening). While a text is being typed it follows a moment later: when typing pauses, and at
 * least every quarter of a second, so the side panel keeps up with the keys.
 */
const Preview = memo(function Preview({ lang, reveal, device, frameOn, config, typing, name, description, color, phone, selected, sample, products, showPage, showProduct, showProductId, showCart, showView, cartStep, showMenu, openCart, acts, onlyLang }: {
  lang: Lang;
  /* the store drawn in its one language whatever the designer's language (a store in one language: decision #10) */
  onlyLang?: "ar" | "en";
  reveal: { id: string; n: number } | null;
  /* shows the store as a phone shows it (the canvas's computer / phone switch) */
  device: (phone: boolean) => void;
  frameOn: string | null;
  config: StorefrontConfig;
  typing: boolean;
  name: string;
  description: string;
  color?: string;
  phone: string;
  selected: string | null;
  sample: boolean;
  products?: StoreProduct[];
  showPage: number | null;
  showProduct: boolean;
  showProductId: number | null;
  showCart: boolean;
  showView: DesignView | null;
  cartStep: "cart" | "details" | "done";
  showMenu: boolean;
  openCart: () => void;
  acts: React.MutableRefObject<Acts>;
}) {
  const live = useMemo(() => ({ config, store: { name, description, color, phone } }), [config, name, description, color, phone]);
  const shown = useRef(live);
  const behind = useRef(0); /* when the store started to lag behind the typing */
  const [, catchUp] = useReducer((n: number) => n + 1, 0);
  if (!typing) shown.current = live;
  useEffect(() => {
    if (shown.current === live) return void (behind.current = 0);
    if (!behind.current) behind.current = Date.now();
    const id = setTimeout(() => {
      shown.current = live;
      behind.current = 0;
      catchUp();
    }, Math.max(0, Math.min(120, behind.current + 250 - Date.now())));
    return () => clearTimeout(id);
  }, [live]);

  const now = shown.current;
  const deviceSwitch = useMemo(() => ({ set: device }), [device]);
  const design = useMemo<Design>(
    () => ({ selected, select: (id, field) => acts.current.select(id, field), selectProduct: (p) => acts.current.selectProduct(p), moveBit: (id, key, at) => acts.current.moveBit(id, key, at), editPic: (id, key, at) => acts.current.editPic(id, key, at), reorderChips: (id, from, to) => acts.current.reorderChips(id, from, to), openPage: (id) => acts.current.openPage(id), openProduct: (id) => acts.current.openProduct(id), sampleProducts: (on) => acts.current.sampleProducts(on) }),
    [selected, acts],
  );
  const closeCart = useCallback(() => acts.current.openPage(null), [acts]);
  const store = useMemo(
    () => <StorefrontTheme config={now.config} device="auto" interactive={false} sample={sample} products={products} owner showPage={showPage} showProduct={showProduct} showProductId={showProductId} showCart={showCart} showView={showView} cartStep={cartStep} showMenu={showMenu} onCartClose={closeCart} onCartOpen={openCart} design={design} store={now.store} onlyLang={onlyLang} />,
    [now, sample, products, showPage, showProduct, showProductId, showCart, showView, cartStep, showMenu, closeCart, openCart, design, onlyLang],
  );
  return (
    <Canvas lang={lang} reveal={reveal} frameOn={frameOn} device={deviceSwitch}>
      {store}
    </Canvas>
  );
});
