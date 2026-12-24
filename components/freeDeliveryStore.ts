/* The discounts of the merchant's own store as its preview reads them (its cart, its "free delivery above ..." line), and
   the uses the orders of that preview count. */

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

/** Reads the discounts again each time his own orders are saved: the server counts their uses with them */
export function freshUses(): () => void {
  let stop = () => {};
  let gone = false;
  void Promise.all([memory(), import("./serverSync")]).then(([m, { SAVES_CONFIRMED }]) => {
    if (gone) return;
    const on = (e: Event) => {
      const keys = (e as CustomEvent<unknown>).detail;
      if (Array.isArray(keys) && keys.includes("seen-orders")) void m.reload(["discounts"]);
    };
    window.addEventListener(SAVES_CONFIRMED, on);
    stop = () => window.removeEventListener(SAVES_CONFIRMED, on);
  });
  return () => {
    gone = true;
    stop();
  };
}

/** Asks for the discounts and calls `f` when they are there or change. Nothing on Bastah's own designs. Gives the function
    that stops it. */
export function onDiscounts(f: () => void): () => void {
  if (staffStorePage()) return () => {};
  const stops = [freshUses()];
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

/** His own orders were written in this browser, `before` and `after`: in the tour and for a guest, the uses their
    discounts count follow. A signed-in store's are counted by the server when it keeps the orders (server/store/save.ts). */
export function noteUses(before: readonly unknown[], after: readonly unknown[]) {
  if (onServer()) return;
  const orders = (list: readonly unknown[]) => list.flatMap((x) => (x && typeof x === "object" ? (cleanOrder(x as Record<string, unknown>) ?? []) : []));
  const moves = usesMoved(orders(before), orders(after));
  if (!moves.length) return;
  try {
    const key = keyOf("discounts");
    localStorage.setItem(key, JSON.stringify(usesCounted(rowsOf(localStorage.getItem(key)), moves)));
  } catch {
    /* storage full or blocked: the order stays */
  }
  void memory().then((m) => m.reload(["discounts"]));
}
