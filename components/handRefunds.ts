/* An order the merchant added himself lives in this browser's list ("seen-orders"). When a return brings back its last
   piece, the server writes the refund (server/returns.ts refundReturn) and the browser marks the order refunded from the
   answer. An answer lost on the way left it "Delivered" for good, so the server also says which orders are in that state
   (server/reportData.ts handAllBackSql) and every page that reads them puts the list right. Once saved, the change is in
   the order's history and the server stops saying it, so a status he sets himself afterwards stays. */

import { cleanOrder, parseList } from "./records";
import type { OrderFacts } from "./orderFacts";

/** The numbers of his own orders the server says are refunded (their facts) */
export const allBackOf = (facts: ReadonlyMap<number, OrderFacts>): number[] => [...facts].flatMap(([n, f]) => (f.allBack ? [n] : []));

/** Marks these orders of his own refunded in this browser's list, only the ones still delivered there (one he has just
    moved himself stays as he set it). True when the list changed. */
export function markHandRefunded(numbers: readonly number[]): boolean {
  if (!numbers.length) return false;
  try {
    let changed = false;
    const list = parseList(localStorage.getItem("seen-orders"), cleanOrder).map((x) => {
      if (x.channel === 1 || x.status !== "delivered" || !numbers.includes(x.id)) return x;
      changed = true;
      /* the archive's marks go with a status change, as on the Orders page */
      const { archived: _a, boardAt: _b, doneAt: _d, ...rest } = x;
      return { ...rest, status: "refunded" as const };
    });
    if (changed) localStorage.setItem("seen-orders", JSON.stringify(list));
    return changed;
  } catch {
    /* no room: tried again the next time the orders are read */
    return false;
  }
}
