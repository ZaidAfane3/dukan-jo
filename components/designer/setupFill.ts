import { shownMobile } from "../phone";
import type { StorefrontConfig } from "../storefront/config";

/* What the setup fills in the store's design, until the design has one of its own: the WhatsApp number given in setup
   fills the footer's. One rule for every design the designer opens: a new one (Designer.tsx initial) and a draft brought
   back (one the designer kept, or one made outside it from the store's design, which never had the setup's number: the
   store language picked in setup, storeLanguageNow.ts; a theme put on in My themes, themes.ts applyTheme; a design the
   server refused, serverSync.ts keepRefusedDesign). Without it such a draft opened with no WhatsApp, and its Save wrote
   the setup's WhatsApp away (Designer.tsx: the setup follows the footer's).

   `keptAgainst`: the setup's WhatsApp when the designer kept the draft (Designer.tsx WA_BASE, written beside the design
   by every keep of the draft, like Store identity's `base`). With it the draft's footer is his own choice, a number he
   removed included: it stays while the setup still has that WhatsApp, and only a WhatsApp changed in the setup since
   (its Service step) takes its place. A draft with none (never kept by the designer, or kept before this) is filled
   only where its footer has no WhatsApp. */
export function withSetupFill(config: StorefrontConfig, setup: { whatsapp?: string } | null, keptAgainst?: unknown): StorefrontConfig {
  const now = setup?.whatsapp ?? "";
  const wa = now ? `+962 ${shownMobile(now)}` : "";
  if (setup && typeof keptAgainst === "string") {
    if (keptAgainst === now || (config.footer.whatsapp ?? "") === wa) return config;
    return { ...config, footer: { ...config.footer, whatsapp: wa } };
  }
  return wa && !config.footer.whatsapp?.trim() ? { ...config, footer: { ...config.footer, whatsapp: wa } } : config;
}
