/* An order's number is never given twice. The orders he adds by hand, the ones placed in his own store preview
   (components/store/ownOrders.ts nextNumber) and the ones customers place on his public store (server/storeOrders.ts
   placeStoreOrder) each take the next number after the highest one ever given, kept with the store, so deleting the
   newest order never frees its number, and the record of a deleted order (by number) can't be mistaken for a later one. */

export const ORDER_NUMBER_KEY = "seen-order-last-number";

/** The numbers start after this one: the first order is #1001 */
export const ORDER_NUMBER_START = 1000;

/** A last number as saved: a whole number below a billion (order numbers are shown and kept as such), else 0 */
export function lastOrderNumber(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,9}$/.test(v.trim()) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n > 0 && n < 1e9 ? n : 0;
}

/** The highest number of these orders (only real order numbers count) */
export const highestOrderNumber = (orders: unknown[]): number =>
  orders.reduce<number>((m, x) => {
    const id = x && typeof x === "object" ? (x as { id?: unknown }).id : undefined;
    return typeof id === "number" && Number.isSafeInteger(id) && id > 0 && id < 1e9 ? Math.max(m, id) : m;
  }, 0);
