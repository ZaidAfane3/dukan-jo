import type { InfoPage } from "../InfoPages";
import type { StorefrontConfig } from "./config";
import { sanitizePages } from "../safeDesign";
import { designFrom } from "./storage";

/* The designer's Preview button opens /preview?now=1 in a new tab: that tab shows the design as it is in the designer at
   that moment, his unsaved changes too, read once from the designer's window (its opener). Nothing is saved or sent for
   it: customers still see the saved store until he presses Save. A preview opened any other way (or when the designer's
   window is gone) shows the saved store, as before. */

/** The design as the designer shows it now: its look, the store's name, line (in Arabic and in English: the preview shows
    the one of its own language), colour and phone as typed there, its pages (when he changed them), and whether it shows
    sample products */
export type DesignNow = {
  config: StorefrontConfig;
  store: { name?: string; description?: string; descriptionEn?: string; color?: string; phone?: string };
  pages?: InfoPage[];
  sample: boolean;
};

/** The name the designer's window gives its reader under */
export const DESIGN_NOW = "__bastahDesignNow";
/** The preview's address part that asks for it */
export const DESIGN_NOW_PARAM = "now";
/** The same for the starter template or a Diwan theme: the template's preview, which staff open without a merchant's sign-in */
export const STAFF_NOW = `/store?starter=1&${DESIGN_NOW_PARAM}=1`;
/** The message the designer sends its phone view (a frame of the preview, designer/PhoneView.tsx) when the design changed */
export const DESIGN_NOW_CHANGED = "bastah-design-now";

/** This page is the designer's phone view: a frame of this same site inside the designer */
export function inDesignerFrame(): boolean {
  try {
    return window.parent !== window && window.parent.location.origin === window.location.origin;
  } catch {
    return false;
  }
}

/** The designer's design now, when this tab was opened by its Preview button (or is its phone view) and the designer is
    still open; else null.
    Copied (never the designer's own objects) and checked as a saved design is (storage.ts designFrom). */
export function designFromOpener(): DesignNow | null {
  try {
    if (new URLSearchParams(window.location.search).get(DESIGN_NOW_PARAM) !== "1") return null;
    /* the designer's window: the one that opened this tab, or the one this frame (its phone view) is in */
    const opener = (inDesignerFrame() ? window.parent : window.opener) as (Window & { [DESIGN_NOW]?: () => DesignNow | null }) | null;
    if (!opener || opener.location.origin !== window.location.origin) return null;
    const read = opener[DESIGN_NOW];
    const raw = typeof read === "function" ? read() : null;
    if (!raw) return null;
    const now = JSON.parse(JSON.stringify(raw)) as DesignNow;
    const str = (v: unknown) => (typeof v === "string" ? v : undefined);
    return {
      config: designFrom(now.config),
      store: { name: str(now.store?.name), description: str(now.store?.description), descriptionEn: str(now.store?.descriptionEn), color: str(now.store?.color), phone: str(now.store?.phone) },
      ...(Array.isArray(now.pages) ? { pages: (sanitizePages(now.pages) ?? []) as InfoPage[] } : {}),
      sample: now.sample === true,
    };
  } catch {
    /* another site's window, or the designer closed: the saved store */
    return null;
  }
}
