/* The per-order and per-line facts the report rebuild reads (owner, 19 Dec 2026): what a line cost at sale, its VAT,
   the delivery fee a free-delivery offer waived, the day an order became a sale, and whether it was added by hand.

   Step 1 of the rebuild (worktree report-data-2026-12-19) saves the first four on the order when it is placed or
   changes. Until it is merged they are not kept anywhere, so every accessor gives its safe fallback (null) and the
   report columns that need them stay hidden (STEP1_DATA false: components/reportColumns.ts). The merge only has to wire
   the real fields here and turn STEP1_DATA on; nothing that reads them changes.

   No React and no browser APIs: the files, the pages and the tests read it the same way. */

import type { Order, OrderItem } from "./records";

/** The step-1 facts are kept on orders: the columns marked step1 are offered and filled. False until step 1 is merged. */
export const STEP1_DATA = false;

/** What the line cost the merchant, per unit, saved on the line when it was sold. null: not saved (older lines, or
    before step 1), so the caller says "cost unknown" and never falls back to today's product cost for it. */
export function lineCostAtSale(line: OrderItem): number | null {
  void line;
  return null;
}

/** The line's VAT rate in basis points (1600 = 16 %), saved at sale. null: not saved. */
export function lineVatBp(line: OrderItem): number | null {
  void line;
  return null;
}

/** The delivery fee a free-delivery offer or code waived on this order (the merchant still pays his courier): the fee,
    and whether it is exact (Bastah Ship's price) or estimated (his own courier). null: none waived, or not saved. */
export function deliveryWaived(order: Order): { fee: number; exact: boolean } | null {
  void order;
  return null;
}

/** When the order became a sale (its status history). null: not saved, and the caller uses `created`. */
export function saleDate(order: Order): number | null {
  void order;
  return null;
}

/** An order the merchant added by hand (channel 0), not one placed on his store */
export function isHandOrder(order: Pick<Order, "channel">): boolean {
  return order.channel === 0;
}
