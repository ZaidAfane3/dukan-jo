import { shownMobile } from "../phone";
import type { StorefrontConfig } from "../storefront/config";

/* What the setup fills in the store's design, until the design has one of its own: the WhatsApp number given in setup
   fills the footer's. One rule for every design the designer opens: a new one (Designer.tsx initial) and a draft brought
   back (one the designer kept, or one made outside it from the store's design, which never had the setup's number: the
   store language picked in setup, storeLanguageNow.ts; a theme put on in My themes, themes.ts applyTheme; a design the
   server refused, serverSync.ts keepRefusedDesign). Without it such a draft opened with no WhatsApp, and its Save wrote
   the setup's WhatsApp away (Designer.tsx: the setup follows the footer's). */
export function withSetupFill(config: StorefrontConfig, setup: { whatsapp?: string } | null): StorefrontConfig {
  const wa = setup?.whatsapp ? `+962 ${shownMobile(setup.whatsapp)}` : "";
  return wa && !config.footer.whatsapp?.trim() ? { ...config, footer: { ...config.footer, whatsapp: wa } } : config;
}
