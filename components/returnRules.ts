/* The rules of return requests («طلبات الإرجاع»), shared by the store's return page (storefront/ReturnRequest.tsx), the
   merchant's page (OrderReturns.tsx), Diwan and the server (server/returns.ts), which checks every one of them again.
   Plain TypeScript: no React, no browser, no database.

   A delivered order's customer asks to return some of its products; the merchant accepts or refuses; the products reach
   him («وصلني المنتج», each line back in the stock or not); he gives the money back himself, by CliQ or in cash (Bastah
   never holds money). The order stays delivered while some of it is still the customer's, and becomes refunded once every
   piece came back. */

import { jordanDayNumber, dayNumberStart } from "./jordanTime";
import type { PartBack, PartLine } from "./orderFacts";
import { PLAN_NUMBER_MAX } from "./plans";
import type { Order } from "./records";
import { productId, productKind } from "./safeOrder";
import { fromFils, lineShares, orderLeft, orderSplit, splitFils, takeReturn, toFils } from "./storeNumbers";

export const RETURN_STATES = ["requested", "accepted", "refused", "received", "refunded", "closed"] as const;
export type ReturnState = (typeof RETURN_STATES)[number];
/** Still being worked on: an order has one at most */
const OPEN_RETURNS: readonly ReturnState[] = ["requested", "accepted", "received"];
export const isOpenReturn = (s: ReturnState): boolean => OPEN_RETURNS.includes(s);

export const RETURN_REASONS = ["damaged", "wrong", "different", "size", "changed", "other"] as const;
export type ReturnReason = (typeof RETURN_REASONS)[number];
export const returnReason = (v: unknown): ReturnReason | null => ((RETURN_REASONS as readonly unknown[]).includes(v) ? (v as ReturnReason) : null);

export type ReturnPay = "cash" | "cliq";
export const returnPay = (v: unknown): ReturnPay | null => (v === "cash" || v === "cliq" ? v : null);

export const RETURN_NOTE_MAX = 500;
export const RETURN_PHOTOS = 3;
/** An order has one return, whoever opened it, with as many of its products as he likes (owner, 23 Dec 2026: "one nothing
    more"). After a refusal the customer can't ask again, but the merchant can still open the return himself. A closed one
    (the order left "delivered" before anything was given back) doesn't count: back at delivered, the order has its return again. */
export const returnUsed = (had: readonly { status: ReturnState }[], by: "customer" | "merchant"): boolean => had.some((r) => r.status !== "closed" && (by === "customer" || r.status !== "refused"));
/** The return an order has, from its own (newest first): a closed one doesn't count */
export const returnHad = <T extends { status: ReturnState }>(had: readonly T[]): T | undefined => had.find((r) => r.status !== "closed");
/** The most products a merchant can name as not returnable */
export const RETURN_EXCEPT_MAX = PLAN_NUMBER_MAX.products;
export const RETURN_DAYS_MAX = 60;

/** Diwan's setting: whether there are return requests at all, and what a store starts with until its merchant chooses */
export type ReturnsSetting = { on: boolean; ask: boolean; days: number };
export const RETURNS_DEFAULT: ReturnsSetting = { on: true, ask: true, days: 7 };

/** A store's own choices. `ask`: customers may ask; `except`: the products that can't be returned (ids); `digital`: digital
    products and services can be */
export type StoreReturns = { ask: boolean; days: number; except: number[]; digital: boolean };

export function cleanStoreReturns(v: unknown): StoreReturns | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const x = v as Record<string, unknown>;
  if (typeof x.ask !== "boolean" || typeof x.digital !== "boolean" || !Array.isArray(x.except) || x.except.length > RETURN_EXCEPT_MAX) return null;
  if (typeof x.days !== "number" || !Number.isInteger(x.days) || x.days < 1 || x.days > RETURN_DAYS_MAX) return null;
  const except = x.except.map(productId);
  if (except.some((n) => n === null)) return null;
  return { ask: x.ask, days: x.days, except: Array.from(new Set(except as number[])), digital: x.digital };
}

/** The moment a customer can no longer ask: the end of the last day (Jordan), `days` after the day it was delivered */
export const returnUntil = (delivered: number, days: number): number => dayNumberStart(jordanDayNumber(delivered) + days + 1);

/** Whether a line's product can be returned by the store's choices. `kind`: the product's kind now (deleted: a product) */
export const lineReturnable = (s: Pick<StoreReturns, "except" | "digital">, line: { id?: unknown }, kind: unknown): boolean => {
  const id = productId(line.id);
  if (id !== null && s.except.includes(id)) return false;
  const k = productKind(kind);
  return s.digital || (k !== "digital" && k !== "service");
};

/** One line of a request: its place in the order, how many, and (once received) whether they went back to the stock */
export type ReturnLine = { i: number; q: number; stock?: boolean };

export function cleanReturnLines(v: unknown): ReturnLine[] | null {
  if (!Array.isArray(v) || !v.length || v.length > 500) return null;
  const out: ReturnLine[] = [];
  const seen = new Set<number>();
  for (const x of v as Record<string, unknown>[]) {
    const i = x?.i;
    const q = x?.q;
    if (typeof i !== "number" || !Number.isInteger(i) || i < 0 || i >= 500 || typeof q !== "number" || !Number.isSafeInteger(q) || q < 1 || seen.has(i)) return null;
    seen.add(i);
    out.push({ i, q, ...(typeof x.stock === "boolean" ? { stock: x.stock } : {}) });
  }
  return out;
}

/** How many pieces of each of an order's lines are still the customer's, after the returns that finished */
export function piecesLeft(items: readonly { qty: number }[], done: readonly (readonly { i: number; q: number }[])[]): number[] {
  const left = items.map((x) => x.qty);
  for (const lines of done) for (const x of lines) if (left[x.i] !== undefined) left[x.i] = Math.max(0, left[x.i] - x.q);
  return left;
}

type Money = Pick<Order, "total" | "items" | "delivery" | "discount" | "coupon">;

/** What the pieces of a request were really sold for, per line, in whole fils: each line's net sales (after its own
    discount and its share of the order's), by piece, so returning a line piece by piece adds up to the line exactly.
    `parts`: what already came back; never more than is left of the line after them. Delivery is not in it. */
export function returnNets(o: Money, parts: readonly PartBack[], lines: readonly { i: number; q: number }[]): number[] {
  const shares = lineShares(o) ?? [];
  const items = o.items ?? [];
  const left = orderLeft(o);
  for (const p of parts) takeReturn(left, p);
  return lines.map(({ i, q }) => {
    const line = items[i];
    if (!line) return 0;
    const back = line.qty - left.q[i];
    /* the line's first n pieces' share, always rounded the same way: each piece's own share is fixed, so a return paid back
       lower (or not at all) never makes the next one's offer higher */
    const first = (n: number) => splitFils(shares[i], [Math.min(n, line.qty), Math.max(0, line.qty - n)])[0];
    return Math.max(0, Math.min(left.net[i], first(back + q) - first(back)));
  });
}

/** The amount offered for a request (JOD): what its pieces were sold for */
export const returnAmount = (o: Money, parts: readonly PartBack[], lines: readonly { i: number; q: number }[]): number => fromFils(returnNets(o, parts, lines).reduce((a, b) => a + b, 0));
/** The most that can still be given back on an order (JOD): what was charged less what was given back already */
export const returnMost = (o: Money, parts: readonly PartBack[]): number => fromFils(Math.max(0, orderSplit(o).total - parts.reduce((n, p) => n + toFils(p.amount), 0)));
/** What of each line's net sales an amount gives back: all of it, or its share when he gives back less (a delivery he
    took off). More than the lines is no part of them: it is the delivery fee, then the lines left (storeNumbers.ts
    takeReturn, read from the return's amount). */
export function returnSplit(amount: number, nets: readonly number[]): number[] {
  const a = toFils(amount);
  const sum = nets.reduce((x, y) => x + y, 0);
  return a >= sum ? [...nets] : splitFils(a, nets);
}

/** A return as it is kept once `amount` (JOD) was given back: its lines, the pieces back in the stock, and what of each
    line's net sales it gave back. The server and the tour both keep this. */
export const returnPart = (o: Money, parts: readonly PartBack[], lines: readonly ReturnLine[], amount: number): PartLine[] => {
  const nets = returnSplit(amount, returnNets(o, parts, lines));
  return lines.map((l, k) => ({ i: l.i, q: l.q, b: l.stock === false ? 0 : l.q, n: nets[k] }));
};
