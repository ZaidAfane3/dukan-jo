/* What anyone may see of a store at its address (Bastah's address followed by its link name, served by app/[slug]).
   server/publicStore.ts reads it from the merchant's saved data and sends only these parts; the storefront in the
   visitor's browser shows them (components/storefront/visitorStore.ts) and never reads or writes the visitor's own
   storage for them. Plain types only, so the server and the browser share them. */

import type { OwnSpeed } from "./safeOrder";
import type { ShownRating } from "./storefront/ratingRules";

/** The parts of the store's setup a visitor sees: its name, words, colour, logo, contact numbers it shows, and how it
    delivers. Never the courier's phone, the pickup address, the setup steps or anything about the account. */
export type PublicSetup = {
  name: string;
  /* the store's description in Arabic, and in English (left out: none; setup.ts SavedSetup) */
  description: string;
  descriptionEn?: string;
  color: string;
  /* the store's contact phone, shown in the store's footer ("" for none) */
  phone: string;
  /* left out until the setup step was answered, like the saved setup ("" then means no WhatsApp) */
  whatsapp?: string;
  slug: string;
  logo: string;
  pickup: boolean;
  /* only how the store delivers and, with its own courier, its fee per order and the cities it delivers to (left out: all);
     with Bastah Ship, the faster speeds it offers (left out: standard only) and the ones its free delivery covers (left
     out: Diwan's default, safeOrder freeKeys); with its own courier, its own delivery options (safeOrder ownSpeeds) */
  shipping: { mode: "own" | "seen"; fee?: number; cities?: string[]; speeds?: ("express" | "sameDay")[]; free?: string[]; options?: OwnSpeed[] } | null;
  /* the ways to pay the merchant chose (left out: an older store, every way Bastah has on) */
  pays?: ("cliq" | "cash" | "card")[];
};

/** An open store: what its storefront needs to draw itself */
export type PublicStoreOpen = {
  status: "open";
  setup: PublicSetup;
  /* the store's own saved design, checked; null when it never saved one (then `template` is used) */
  design: unknown;
  /* Bastah's starter design, only sent when the store has no design of its own; null for the original one in the code */
  template: unknown;
  /* the products customers can see (not in the bin, not hidden), with only the parts the storefront shows */
  products: Record<string, unknown>[];
  /* the store's published pages, checked; null when it never saved its pages (then it has the starting ones) */
  pages: unknown[] | null;
  freeDelivery: { on: boolean; min: number };
  /* the store's automatic discounts running now (the Discounts page), as the cart applies them; codes are never sent */
  discounts?: unknown[];
  /* the store is in Arabic only (its English is off: components/storeEnglish.ts): no language button, every visitor in
     Arabic. Left out (an older answer): both languages. */
  arabicOnly?: boolean;
  /* its customers' ratings they allowed on its page, newest first (server/storeRatings.ts; the reviews block shows them).
     Left out: none. */
  ratings?: ShownRating[];
};

/** What a store's address shows: the store, its "back soon" page, a store that is not open yet, or one Bastah suspended */
export type PublicStore =
  | PublicStoreOpen
  | { status: "paused"; name: string; logo: string; color: string; message: { en: string; ar: string } }
  | { status: "soon"; name: string }
  | { status: "unavailable" };

/** The parts of a saved product a visitor's storefront reads (useStoreData.ts toStoreProduct). Anything else saved with
    a product (its cost, notes for himself, dates, the bin) never leaves the server. `kind` and `shipping` tell the cart
    whether it is delivered to an address (safeOrder productShips). */
export const PUBLIC_PRODUCT_FIELDS = [
  "id", "name", "category", "categories", "price", "sale", "featured", "quantity", "unlimited", "kind", "shipping", "sizes", "sizeChart",
  "colours", "colourPics", "images", "notes", "badge", "description", "brand", "focus",
] as const;
