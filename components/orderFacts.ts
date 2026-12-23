/* The facts an order and its lines keep from the moment they happened (the report rebuild's step 1, owner 19 Dec 2026),
   read in one place. Every report figure reads them through these functions only, never the fields themselves.

   Where they come from:
   - a line's cost price, VAT rate and SKU: kept on the line when it was made (components/reportFacts.ts lineFacts: the
     server for store orders, the manual order panel for his own), so a later change of the product never changes them;
   - the delivery fee a free delivery discount waived: kept on the store order (store_orders.delivery_waived), exact for
     Bastah Ship (its price), an estimate for his own courier (ship_by);
   - when an order became a sale, was paid, cancelled or refunded, and its refunds: worked out on the server from its
     status history (order_status_history, order_refunds: components/orderHistory.ts factsOf) and sent with the orders
     (GET /api/orders?all=1), never kept in his browser's copy of an order.
   An order or line without them (older ones, the platform tour's, an order whose history is not read here) answers
   "not kept" (null), and the figures say so: a cost not known, no free delivery he paid for, the day it was placed.

   Plain functions with no React and no browser APIs: the server, the pages and the tests share them. */

import type { Order, OrderItem } from "./records";

/** The step-1 facts are kept: the report columns that need them (components/reportColumns.ts `step1`) are offered */
export const STEP1_DATA = true;

/** One refund of an order (order_refunds): its amount, when, when it was undone (the order left refunded again: the refund
    did not stand from then), and whether the order was a sale just before it (a cash order refunded before it was ever
    delivered, or a test order, gave no money back: it is not counted as a refund) */
export type RefundFact = { amount: number; at: number; undoneAt: number | null; sold: boolean };

/** Products of an order that came back and whose money was given back (a return request, components/returnRules.ts;
    order_refunds with its `lines`): when, what was given back in all (JOD), and per line of the order (`i`, its place in
    `items`): how many pieces came back (`q`), how many of them went back to the stock (`b`), and what of the line's net
    sales was given back (`n`, whole fils) */
export type PartLine = { i: number; q: number; b: number; n: number };
export type PartBack = { at: number; amount: number; lines: PartLine[] };

/** One change of a yes/no state of an order (a sale): `on` true when it became so, false when it stopped */
export type StateMove = { at: number; on: boolean };

/** What an order's status history says (components/orderHistory.ts factsOf), and the fee a free delivery waived */
export type OrderFacts = {
  /** the first time it became a sale (storeNumbers.ts saleState "sale"), kept whatever it is now: a sale stays a sale on
      that day (owner, 19 Dec 2026) */
  soldAt?: number;
  /** every later change in or out of a sale, oldest first (on false: refunded, cancelled or moved back after it was
      sold; on true: a sale again). Present (maybe empty) only when its status history is known. */
  moves?: StateMove[];
  /** the last time it became a sale, while it still is one: when its money came in */
  paidAt?: number;
  /** the last time it was cancelled / refunded, while it still is */
  cancelledAt?: number;
  refundedAt?: number;
  refunds?: RefundFact[];
  /** the returns whose money was given back, oldest first: each counts on its own day (storeNumbers.ts backEntries) */
  parts?: PartBack[];
  waived?: { fee: number; exact: boolean };
  /** the first time it went out to the customer (out for delivery or delivered), from its history; absent while the
      history is known and it never went out. A free delivery is a cost only once the order went out (the courier was
      paid): storeNumbers.ts freeDeliveryEntries. */
  sentAt?: number;
  /** what it was after each change, oldest first, from the moment it was placed: its status and (a store order) its
      payment. A closed period counts its orders as they stood at its end (storeNumbers.ts orderAt), never as they are
      now. Present only when its status history is known. */
  steps?: OrderStep[];
  /** an order he added himself whose every piece came back with a return, its status not changed by him since: it is
      refunded, whatever his browser's copy still says (components/handRefunds.ts) */
  allBack?: true;
};

/** One state of an order in its history: from `at` on it was `status` (and, a store order, its payment was `payment`) */
export type OrderStep = { at: number; status: Order["status"]; payment?: "test" | "unpaid" | "paid" };

/** An order as the pages read it, with its facts when the server sent them */
export type WithFacts = { facts?: OrderFacts };

const STATUSES: readonly Order["status"][] = ["pending", "processing", "shipping", "delivered", "cancelled", "refunded"];

const good = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

/** What one piece of a line cost him, saved on the line when it was sold (JOD), or null when none was saved (he had no
    cost price then, or the order is older than the saved costs). A later change of the product's cost never changes it,
    and today's cost is never used for a line in its place. */
export function lineCostAtSale(line: OrderItem): number | null {
  return good(line.cost) ? line.cost : null;
}

/** The line's sales tax (VAT) rate in hundredths of a percent (1600 = 16%), saved when it was sold, or null (no tax
    data, or a store not registered for sales tax). Prices are tax-included. */
export function lineVatBp(line: OrderItem): number | null {
  return typeof line.vatBp === "number" && Number.isInteger(line.vatBp) && line.vatBp >= 0 && line.vatBp <= 10_000 ? line.vatBp : null;
}

/** What the order's product discounts took off this line (JOD), kept at checkout, or null when not kept (an older order,
    one added by hand): its order's discount is then spread over its lines by their value */
export function lineDiscount(line: OrderItem): number | null {
  return good(line.off) ? line.off : null;
}

/** The SKU the line sold (its colour's, size's or product's own, as it was), or null */
export function lineSku(line: OrderItem): string | null {
  return typeof line.sku === "string" && line.sku ? line.sku : null;
}

/** The delivery fee a free delivery discount waived on this order, which the merchant still pays the courier: `exact`
    for Bastah Ship (its price is known), an estimate for his own courier. null: no fee was waived, or it was not saved. */
export function deliveryWaived(order: Order & WithFacts): { fee: number; exact: boolean } | null {
  const w = order.facts?.waived;
  return w && good(w.fee) && w.fee > 0 ? w : null;
}

/** When the order first became a sale (ms), from its status history, whatever it is now, or null when that is not known
    (or it never was one): the caller then goes by the order as it is (storeNumbers.ts saleEntries). */
export function saleDate(order: Order & WithFacts): number | null {
  return order.facts?.soldAt ?? null;
}

/** Its later moves in and out of a sale, or null when its status history is not known */
export const saleMovesOf = (order: Order & WithFacts): readonly StateMove[] | null => order.facts?.moves ?? null;
/** Its states over time (oldest first), or null when its status history is not known */
export const stepsOf = (order: Order & WithFacts): readonly OrderStep[] | null => order.facts?.steps ?? null;
/** The first time it went out (out for delivery or delivered): a time, "never" when its history is known and it never
    did, or null when its history is not known */
export const sentDate = (order: Order & WithFacts): number | "never" | null => (order.facts?.sentAt ?? (order.facts?.moves ? "never" : null));

/** When its money came in (the last time it became a sale, while it is one), or null when not known */
export const paidDate = (order: Order & WithFacts): number | null => order.facts?.paidAt ?? null;
/** When it was cancelled (while it is), or null */
export const cancelDate = (order: Order & WithFacts): number | null => order.facts?.cancelledAt ?? null;
/** When it was refunded (while it is), or null */
export const refundDate = (order: Order & WithFacts): number | null => order.facts?.refundedAt ?? null;
/** Its refunds, as kept (none: not refunded, or not known here) */
export const refundsOf = (order: Order & WithFacts): readonly RefundFact[] => order.facts?.refunds ?? [];

/** The products of it that came back with their money, oldest first (none: no return) */
export const partsOf = (order: Order & WithFacts): readonly PartBack[] => order.facts?.parts ?? [];

/** An order he added himself on the Orders page (channel 0), not one placed on his online store */
export const isHandOrder = (order: Pick<Order, "channel">): boolean => order.channel === 0;

/** The lines of a part refund as kept (order_refunds.lines), checked; null: not one (a refund of the whole order) */
export function cleanPartLines(v: unknown): PartLine[] | null {
  if (!Array.isArray(v)) return null;
  const whole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
  return v.slice(0, 500).flatMap((x: Record<string, unknown> | null) => (x && whole(x.i) && whole(x.q) && x.q > 0 && whole(x.b) && whole(x.n) ? [{ i: x.i, q: x.q, b: Math.min(x.b, x.q), n: x.n }] : []));
}

/** The facts as the server sent them, each part checked; undefined when there are none */
export function cleanFacts(v: unknown): OrderFacts | undefined {
  if (!v || typeof v !== "object") return undefined;
  const x = v as Record<string, unknown>;
  const time = (t: unknown) => (good(t) && t > 0 && t < 8.64e15 ? t : undefined);
  const out: OrderFacts = {};
  for (const k of ["soldAt", "paidAt", "cancelledAt", "refundedAt", "sentAt"] as const) {
    const t = time(x[k]);
    if (t !== undefined) out[k] = t;
  }
  if (Array.isArray(x.refunds)) {
    const refunds: RefundFact[] = [];
    for (const r of x.refunds.slice(0, 50) as Record<string, unknown>[]) {
      const at = time(r?.at);
      if (!r || !good(r.amount) || at === undefined) continue;
      refunds.push({ amount: r.amount, at, undoneAt: time(r.undoneAt) ?? null, sold: r.sold === true });
    }
    if (refunds.length) out.refunds = refunds;
  }
  if (Array.isArray(x.parts)) {
    const parts: PartBack[] = [];
    for (const r of x.parts.slice(0, 200) as Record<string, unknown>[]) {
      const at = time(r?.at);
      const lines = r ? cleanPartLines(r.lines) : null;
      if (r && at !== undefined && good(r.amount) && lines?.length) parts.push({ at, amount: r.amount, lines });
    }
    if (parts.length) out.parts = parts.sort((a, b) => a.at - b.at);
  }
  const movesOf = (v: unknown): StateMove[] | undefined => {
    if (!Array.isArray(v)) return undefined;
    const list: StateMove[] = [];
    for (const m of v.slice(0, 200) as Record<string, unknown>[]) {
      const at = time(m?.at);
      if (m && at !== undefined && typeof m.on === "boolean") list.push({ at, on: m.on });
    }
    return list.sort((a, b) => a.at - b.at);
  };
  const moves = movesOf(x.moves);
  if (moves) out.moves = moves;
  if (Array.isArray(x.steps)) {
    const steps: OrderStep[] = [];
    for (const s of x.steps.slice(0, 200) as Record<string, unknown>[]) {
      const at = time(s?.at);
      if (!s || at === undefined || typeof s.status !== "string" || !STATUSES.includes(s.status as Order["status"])) continue;
      const payment = s.payment === "test" || s.payment === "unpaid" || s.payment === "paid" ? s.payment : undefined;
      steps.push({ at, status: s.status as Order["status"], ...(payment ? { payment } : {}) });
    }
    if (steps.length) out.steps = steps.sort((a, b) => a.at - b.at);
  }
  const w = x.waived as Record<string, unknown> | undefined;
  if (w && typeof w === "object" && good(w.fee) && w.fee > 0) out.waived = { fee: w.fee, exact: w.exact === true };
  if (x.allBack === true) out.allBack = true;
  return Object.keys(out).length ? out : undefined;
}
