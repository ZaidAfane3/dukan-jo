import { pageAccess } from "./safe";

/** Whether this page shows Bastah's own design, not a merchant's store: the designer on the starter template or on a Diwan
    theme, and the template's previews (the same addresses middleware.ts opens to staff: safe.ts pageAccess). The merchant
    this browser may also be signed in as has nothing to do with it: his setup, products, pages, drafts and language are
    neither read nor written there. */
export function staffStorePage(): boolean {
  try {
    return pageAccess(window.location.pathname, window.location.search) === "staff";
  } catch {
    /* on the server, or a test without a window */
    return false;
  }
}
