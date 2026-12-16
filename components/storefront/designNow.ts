import type { InfoPage } from "../InfoPages";
import type { StorefrontConfig } from "./config";
import { sanitizePages } from "../safeDesign";
import { designFrom } from "./storage";

/* The designer's Preview button opens /preview?now=1 in a new tab: that tab shows the design as it is in the designer at
   that moment, his unsaved changes too, read once from the designer's window (its opener). Nothing is saved or sent for
   it: customers still see the saved store until he presses Save. A preview opened any other way (or when the designer's
   window is gone) shows the saved store, as before. */

/** The design as the designer shows it now: its look, the store's name, line, colour and phone as typed there, its pages
    (when he changed them), and whether it shows sample products */
export type DesignNow = {
  config: StorefrontConfig;
  store: { name?: string; description?: string; color?: string; phone?: string };
  pages?: InfoPage[];
  sample: boolean;
};

/** The name the designer's window gives its reader under */
export const DESIGN_NOW = "__bastahDesignNow";
/** The preview's address part that asks for it */
export const DESIGN_NOW_PARAM = "now";

/** The designer's design now, when this tab was opened by its Preview button and the designer is still open; else null.
    Copied (never the designer's own objects) and checked as a saved design is (storage.ts designFrom). */
export function designFromOpener(): DesignNow | null {
  try {
    if (new URLSearchParams(window.location.search).get(DESIGN_NOW_PARAM) !== "1") return null;
    const opener = window.opener as (Window & { [DESIGN_NOW]?: () => DesignNow | null }) | null;
    if (!opener || opener.location.origin !== window.location.origin) return null;
    const read = opener[DESIGN_NOW];
    const raw = typeof read === "function" ? read() : null;
    if (!raw) return null;
    const now = JSON.parse(JSON.stringify(raw)) as DesignNow;
    const str = (v: unknown) => (typeof v === "string" ? v : undefined);
    return {
      config: designFrom(now.config),
      store: { name: str(now.store?.name), description: str(now.store?.description), color: str(now.store?.color), phone: str(now.store?.phone) },
      ...(Array.isArray(now.pages) ? { pages: (sanitizePages(now.pages) ?? []) as InfoPage[] } : {}),
      sample: now.sample === true,
    };
  } catch {
    /* another site's window, or the designer closed: the saved store */
    return null;
  }
}
