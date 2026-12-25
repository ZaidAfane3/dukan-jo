/* The order of a product's sizes, apart from the sizes editor so the store's product page (storefront/ProductPage.tsx)
   reads it without the dashboard's upload code. */
import { latin } from "./digits";

/* Sizes are listed smallest first, everywhere (owner, 17 Dec 2026, decisions #12/#53/#63: XS → XL, 36 → 46; this replaces
   the 15 Dec "biggest on top"): the product form lists them top to bottom and its quick sizes left to right in both
   languages, and the store's product page left to right, so the dashboard and the store agree. A size written only in digits (40, 42.5, Arabic digits too) is a number size; XXS…4XL (XXL and 2XL alike, any
   capitals or spaces) is a letter size. Number sizes move only among the places number sizes hold, letter sizes among the
   places letter sizes hold, and any other size («مقاس واحد», "One size") stays where he put it. */
const sizeNumber = (name: string): number | null => {
  const t = latin(name).trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};
/** How big a letter size is (M is 3, each X up from M adds one, each X down takes one); null for any other name */
const letterRank = (name: string): number | null => {
  const t = latin(name).replace(/\s+/g, "").toUpperCase();
  if (t === "M") return 3;
  const m = /^(?:(\d)X|(X{0,5}))(S|L)$/.exec(t);
  if (!m) return null;
  const xs = m[1] ? Number(m[1]) : m[2].length;
  return m[3] === "S" ? 2 - xs : 4 + xs;
};
/** The order the sizes go in (indexes into `list`): number sizes and letter sizes each smallest first, the others where
    they are (a size he named himself keeps the order he typed). `smallFirst` false: each biggest first instead. */
export function sizeOrder(list: { name: string }[], smallFirst = true): number[] {
  const order = list.map((_, i) => i);
  for (const measure of [sizeNumber, letterRank]) {
    const at = list.map((z, i) => (measure(z.name) === null ? -1 : i)).filter((i) => i >= 0);
    /* a stable sort: two sizes of the same size keep their order */
    const bySize = [...at].sort((a, b) => ((measure(list[b].name) as number) - (measure(list[a].name) as number)) * (smallFirst ? -1 : 1));
    at.forEach((slot, k) => (order[slot] = bySize[k]));
  }
  return order;
}
/** The sizes in their order (the same list when nothing moves) */
export function sortSizes<T extends { name: string }>(list: T[]): T[] {
  const order = sizeOrder(list);
  return order.every((j, i) => j === i) ? list : order.map((j) => list[j]);
}
