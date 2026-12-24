/* The discounts of the merchant's own store as its preview reads them (its cart, its "free delivery above ..." line), and
   the uses the orders of that preview count. */

import { hereValue, setHereValues } from "./pageStorage";
import { cleanOrder, type Coupon } from "./records";
import { freeDeliveryShown, usesCounted, usesMoved } from "./discounts";
import { staffStorePage } from "./staffStore";
import { onServer } from "./merchantApi";
import { keyOf, rowsOf } from "./store/kinds";
import { kindNow } from "./store/now";
import type { DiscountFeatures } from "./diwan/platformSettings";

export type FreeDelivery = { on: boolean; min: number };

/* only a merchant's page needs what asks for them: a visitor's page never loads it */
const memory = () => import("./store/memory");

/** The store's discounts as this page knows them: none before they are read (onDiscounts), and none on Bastah's own
    designs (staffStore.ts) */
export const loadDiscounts = (): Coupon[] => (staffStorePage() ? [] : (kindNow("discounts") ?? []));

/** The "free delivery above N" line for the preview, from the discounts (see discounts.ts freeDeliveryShown) */
export function loadFreeDelivery(features?: DiscountFeatures): FreeDelivery {
  return freeDeliveryShown(loadDiscounts(), features);
}

/** Asks for the discounts and calls `f` when they are there or change. Nothing on Bastah's own designs. Gives the function
    that stops it. */
export function onDiscounts(f: () => void): () => void {
  if (staffStorePage()) return () => {};
  const stops: (() => void)[] = [];
  let gone = false;
  void memory().then((m) => {
    if (gone) return;
    stops.push(m.listen("discounts", f));
    f();
  });
  return () => {
    gone = true;
    stops.forEach((stop) => stop());
  };
}

/** His own orders were written by a return of the tour (tourReturns.ts), `before` and `after`: the uses their discounts
    count follow. */
export function noteUses(before: readonly unknown[], after: readonly unknown[]) {
  if (onServer()) return;
  const orders = (list: readonly unknown[]) => list.flatMap((x) => (x && typeof x === "object" ? (cleanOrder(x as Record<string, unknown>) ?? []) : []));
  const moves = usesMoved(orders(before), orders(after));
  if (!moves.length) return;
  const key = keyOf("discounts");
  /* (no room: the order stays) */
  setHereValues({ [key]: JSON.stringify(usesCounted(rowsOf(hereValue(key)), moves)) });
  void memory().then((m) => m.reload(["discounts"]));
}
