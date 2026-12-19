/* The facts an order and its lines keep from the moment they happened (the report rebuild's step 1, owner 19 Dec 2026),
   read in one place. Every report figure reads them through these functions only, never the fields themselves, so the
   step's data is wired here and nowhere else. Until it is merged each one answers "not kept" (its fallback), and the
   figures say so (a cost not known, no free delivery he paid for, the day the order was placed).

   Plain functions with no React and no browser APIs: the server, the pages and the tests share them. */

import type { Order, OrderItem } from "./records";

/** The step-1 facts are kept on orders: the report columns marked step1 are offered and filled. */
export const STEP1_DATA = false;

/** What one piece of a line cost him, saved on the line when it was sold (JOD), or null when none was saved (he had no
    cost price then, or the order is older than the saved costs). A later change of the product's cost never changes it,
    and today's cost is never used for a line in its place.
    Fallback until step 1 is merged: null. */
export function lineCostAtSale(_line: OrderItem): number | null {
  return null;
}

/** The line's sales tax (VAT) rate in hundredths of a percent (1600 = 16%), saved when it was sold, or null (no tax
    data, or a store not registered for sales tax). Prices are tax-included.
    Fallback until step 1 is merged: null. */
export function lineVatBp(_line: OrderItem): number | null {
  return null;
}

/** The delivery fee a free delivery discount waived on this order, which the merchant still pays the courier: `exact`
    for Bastah Ship (its price is known), an estimate for his own courier. null: no fee was waived, or it was not saved.
    Fallback until step 1 is merged: null. */
export function deliveryWaived(_order: Order): { fee: number; exact: boolean } | null {
  return null;
}

/** When the order became a sale (ms), from its status history, or null when that is not known: the caller then uses
    the day it was placed (`created`).
    Fallback until step 1 is merged: null. */
export function saleDate(_order: Order): number | null {
  return null;
}

/** An order he added himself on the Orders page (channel 0), not one placed on his online store */
export const isHandOrder = (order: Pick<Order, "channel">): boolean => order.channel === 0;
