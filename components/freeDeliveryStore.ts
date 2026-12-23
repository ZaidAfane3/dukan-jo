/* The "free delivery above ..." line of the store (its bar, its cart) in this browser: the merchant's own preview.

   Free delivery is a kind of discount on the Discounts page since 13 Dec 2026 (components/discounts.ts). The offer the
   old Free delivery page saved here ("seen-freedelivery" { on, min }) still works: it is read as one automatic free
   delivery discount until he edits it on the Discounts page, which then moves it into the list and marks the old one
   `moved` (it is never rewritten otherwise). */

import { cleanCoupon, money, parseList, type Coupon } from "./records";
import { freeDeliveryShown, legacyFreeDelivery } from "./discounts";
import { staffStorePage } from "./staffStore";
import type { DiscountFeatures } from "./diwan/platformSettings";

export type FreeDelivery = { on: boolean; min: number };

export const FD_KEY = "seen-freedelivery";

/** The old offer as saved (null: never saved), with its minimum read as before */
export function savedFreeDelivery(): { on: boolean; min: number; moved: boolean } | null {
  try {
    const raw = localStorage.getItem(FD_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Record<string, unknown>;
    const min = money(v?.min);
    return { on: v?.on === true, min: min !== null && min > 0 ? min : 25, moved: v?.moved === true };
  } catch {
    return null;
  }
}

/** The store's discounts as saved in this browser, with the old free delivery offer when it still counts (none on
    Bastah's own designs: staffStore.ts) */
export function loadDiscounts(): Coupon[] {
  if (staffStorePage()) return [];
  try {
    const list = parseList(localStorage.getItem("seen-coupons"), cleanCoupon);
    const fd = legacyFreeDelivery(JSON.parse(localStorage.getItem(FD_KEY) ?? "null"));
    return fd ? [...list, fd] : list;
  } catch {
    return [];
  }
}

/** The "free delivery above N" line for the preview, from the discounts (see discounts.ts freeDeliveryShown) */
export function loadFreeDelivery(features?: DiscountFeatures): FreeDelivery {
  return freeDeliveryShown(loadDiscounts(), features);
}
