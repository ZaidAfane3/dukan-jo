/* What anyone may see of a store at its address (Bastah's address followed by its link name, served by app/[slug]).
   server/publicStore.ts reads it from the merchant's saved data and sends only these parts; the storefront in the
   visitor's browser shows them (components/storefront/visitorStore.ts) and never reads or writes the visitor's own
   storage for them. Plain types only, so the server and the browser share them. */

import { soldOnline, type OwnSpeed } from "./safeOrder";
import type { ShownRating } from "./storefront/ratingRules";
import { jordanWall } from "./jordanTime";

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
  shipping: { mode: "own" | "seen"; fee?: number; cities?: string[]; free?: string[]; options?: OwnSpeed[] } | null;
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
  /* his categories list (the Products page's, storefront/categories.ts cleanCategoryList); left out: none */
  categories?: unknown[];
  /* the store's published pages, checked; null when it never saved its pages (then it has the starting ones) */
  pages: unknown[] | null;
  freeDelivery: { on: boolean; min: number };
  /* the store's automatic discounts running now (the Discounts page), as the cart applies them; codes are never sent */
  discounts?: unknown[];
  /* the store's one language, Arabic or English (its «لغة المتجر» / "Store language": components/storeEnglish.ts): no
     language button, every visitor in it. Left out: both languages. */
  onlyLang?: "ar" | "en";
  /* its customers' ratings they allowed on its page, newest first (server/storeRatings.ts; the reviews block shows them).
     Left out: none. */
  ratings?: ShownRating[];
  /* new orders are paused for now: the store and its products stay visible, and its bar and cart say so. Left out: no. */
  ordersPaused?: true;
  /* its customers may ask for a return here (server/returns.ts): its return policy page offers it. Left out: no. */
  returns?: true;
  /* the days it takes them for: what its pages promise (components/returnsPromise.ts) */
  returnDays?: number;
};

/** The server's Jordan date and time as it answers, in ms (jordanTime.ts jordanWall). Sent beside the store and with a
    "changed" answer, never inside what a cache may keep, so a phone whose Jordan time is wrong still prices the timed
    discounts by the server's (components/storefront/storeClock.ts) */
export const storeClock = (now = Date.now()): number => jordanWall(now);

/** What a store's address shows: the store, its "back soon" page, a store that is not open yet, or one Bastah suspended */
export type PublicStore =
  | PublicStoreOpen
  /* onlyLang: the store's one language, as an open store's (PublicStoreOpen); none for a store in both */
  | { status: "paused"; name: string; logo: string; color: string; message: { en: string; ar: string }; onlyLang?: "ar" | "en" }
  | { status: "soon"; name: string; onlyLang?: "ar" | "en" }
  | { status: "unavailable" };

/** The parts of a saved product a visitor's storefront reads (useStoreData.ts toStoreProduct). Anything else saved with
    a product (its cost, notes for himself, dates, the bin) never leaves the server. `kind` and `shipping` tell the cart
    whether it is delivered to an address (safeOrder productShips). The last eight, its words in the other language, are sent
    only by a store in both (a store in one language sends the words in it as the main ones: components/productWords.ts). */
export const PUBLIC_PRODUCT_FIELDS = [
  "id", "name", "category", "categories", "price", "sale", "featured", "quantity", "unlimited", "kind", "shipping", "sizes", "sizeChart",
  "colours", "colourPics", "images", "notes", "badge", "description", "brand", "focus",
  "nameAr", "nameEn", "descriptionAr", "descriptionEn", "notesAr", "notesEn", "badgeAr", "badgeEn",
] as const;

/** «الأكثر مبيعًا» / "Best selling" (decision #24): each product's place in the store's online sales, 1 for the one sold the
    most (from the count each product keeps of what the public store sold, safeOrder soldOnline: cancelled orders already
    put back), by product id. Only products sold at least once get a place; equal sales keep the store's order. Only the
    place ever leaves the server (server/publicStore.ts `rank`), never the count; the merchant's own preview reads it the
    same way from his own products. */
export function salesRanks(products: Record<string, unknown>[]): Map<number, number> {
  const sold = products
    .map((p, at) => ({ id: p.id, at, n: Object.values(soldOnline(p.soldOnline)).reduce((a, b) => a + b, 0) }))
    .filter((x): x is { id: number; at: number; n: number } => typeof x.id === "number" && Number.isSafeInteger(x.id) && x.n > 0)
    .sort((a, b) => b.n - a.n || a.at - b.at);
  return new Map(sold.map((x, i) => [x.id, i + 1]));
}
