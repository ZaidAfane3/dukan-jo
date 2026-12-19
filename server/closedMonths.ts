/* Closed months on the server (owner, 20 Dec 2026; table closed_months, server/schema.ts). A store's month is closed
   the first time any request needs it after it ended in Jordan time (Reports, its files, the commission statement):
   there is no timer (deploy files are not touched). Closing works the month out ONCE from the server's own data, with
   the same shared functions the pages use (components/closedMonths.ts closeMonth): the store's orders with their status
   history, the orders he keeps himself (his saved "seen-orders" with their history), his products, his visits, the
   stock at the month's end and the commission statement as it stood. It is saved with INSERT … ON CONFLICT DO NOTHING,
   so two requests closing the same month at once save it once, and the saved row is read back: what every later
   request reads, never worked out again. Each month opens its statement on the month before's closing balance, so the
   months before it are closed first (back to the month the store was made in; earlier months are empty and not kept). */

import { chainStatement, closeMonth, cleanClosed, CLOSED_CARTS_NOTE, mergeStatements, monthEnded, monthOf, monthSpan, addMonths, type ClosedMonthData, type MonthInput, type MonthKey } from "@/components/closedMonths";
import { cleanOrder, cleanProduct, cleanList, type Product } from "@/components/records";
import { localRows, serverRows, handFactsOf, type StoreOrderRow } from "@/components/storeOrderRows";
import { jordanDayKey } from "@/components/jordanTime";
import type { CommissionStatement } from "@/components/commissionStatement";
import { toFils } from "@/components/storeNumbers";
import type { VisitStats } from "@/components/visitStats";
import type { ReportOrder } from "@/components/reportColumns";
import { STORE_ORDERS_PAGES, ALL_ORDERS_PAGE } from "@/components/orderCut";
import { blind, seal } from "./crypto";
import { db } from "./db";
import { allStoreOrders } from "./storeOrders";
import { stockAt } from "./reportData";
import { commissionStatementOf } from "./commissionStatement";
import { storeCommission, type Q } from "./commission";
import { visitStats } from "./storeVisits";

/** A customer's key as a closed month keeps it: the server's keyed fingerprint (never the phone or email itself) */
export const keepKey = (k: string): string => blind(`closed-month-customer:${k}`);


const parse = (v: unknown): unknown => {
  if (typeof v !== "string") return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};

/** What a store's months are worked out from, as its data is now. `cutBefore`: not every store order could be read
    (more than components/orderCut.ts allows): the moment the oldest one read was placed (the orders before it are
    missing, with whatever happened to them later); null when every order was read. */
export async function storeInputs(accountId: string, c: Q): Promise<{ orders: ReportOrder[]; products: Product[]; rateBp: number; cutBefore: number | null }> {
  const store: StoreOrderRow[] = [];
  let hand = new Map<number, ReturnType<typeof handFactsOf> extends Map<number, infer F> ? F : never>();
  let before: string | null = null;
  let cut = false;
  for (let page = 0; page < STORE_ORDERS_PAGES; page++) {
    const got = await allStoreOrders(accountId, ALL_ORDERS_PAGE, c as never, before);
    for (const o of serverRows(JSON.parse(JSON.stringify(got.orders)))) store.push(o);
    if (page === 0) hand = handFactsOf(got.hand);
    before = got.next;
    if (!before) break;
    if (page === STORE_ORDERS_PAGES - 1) cut = true;
  }
  const { rows } = await c.query(`SELECT key, value FROM store_data WHERE account_id = $1 AND key = ANY($2::text[])`, [accountId, ["seen-orders", "seen-products"]]);
  const data = new Map(rows.map((r) => [String(r.key), r.value]));
  const own = cleanList(parse(data.get("seen-orders")), cleanOrder);
  const products = cleanList(parse(data.get("seen-products")), cleanProduct);
  const s = await storeCommission(accountId, c);
  let oldest = Infinity;
  if (cut) for (const o of store) if (o.created > 0 && o.created < oldest) oldest = o.created;
  return { orders: [...store, ...localRows(own, hand, false)] as ReportOrder[], products, rateBp: s.rateBp, cutBefore: cut ? (Number.isFinite(oldest) ? oldest : Date.now()) : null };
}

/** One month's input, read from the server's data */
async function monthInput(accountId: string, month: MonthKey, base: Awaited<ReturnType<typeof storeInputs>>, visits: VisitStats | null, now: number, c: Q): Promise<MonthInput> {
  const span = monthSpan(month);
  const [stockAtEnd, statement] = await Promise.all([stockAt(c as never, accountId, span.to), commissionStatementOf(accountId, jordanDayKey(span.from), jordanDayKey(span.to - 1), c)]);
  return { orders: base.orders, products: base.products, visits, carts: null, cartsNote: CLOSED_CARTS_NOTE, stockAtEnd, statement, rateBp: base.rateBp, now };
}

/** The months saved for a store, by month */
async function savedMonths(accountId: string, months: readonly MonthKey[], c: Q): Promise<Map<MonthKey, ClosedMonthData>> {
  const out = new Map<MonthKey, ClosedMonthData>();
  if (!months.length) return out;
  const { rows } = await c.query(`SELECT month, data FROM closed_months WHERE account_id = $1 AND month = ANY($2::text[])`, [accountId, months]);
  for (const r of rows) {
    const d = cleanClosed(parse(r.data));
    if (d) out.set(String(r.month), d);
  }
  return out;
}

/** The month the store was made in (no month before it has anything to close) */
async function firstMonth(accountId: string, c: Q): Promise<MonthKey | null> {
  const { rows } = await c.query(`SELECT created_at FROM accounts WHERE id = $1`, [accountId]);
  return rows[0]?.created_at ? monthOf(new Date(rows[0].created_at).getTime()) : null;
}

/** The closed months asked for (those that have ended), closing every one not closed yet (and every ended month before
    it back to the store's first, so each statement opens on the last one's closing): the saved rows, read back. A month
    before the store was made has nothing in it and is worked out empty, never kept. A month not ended yet is not in the
    answer (it is the open month: worked out live). */
export async function closedMonths(accountId: string, asked: readonly MonthKey[], now = Date.now(), q?: Q): Promise<Map<MonthKey, ClosedMonthData>> {
  const c = q ?? ((await db()) as unknown as Q);
  const ended = Array.from(new Set(asked.filter((m) => monthEnded(m, now)))).sort();
  const out = new Map<MonthKey, ClosedMonthData>();
  if (!ended.length) return out;
  const first = await firstMonth(accountId, c);
  if (!first) return out;
  /* every ended month from the store's first up to the last asked (the chain of statements) */
  const chain: MonthKey[] = [];
  for (let m = first; m <= ended[ended.length - 1]; m = addMonths(m, 1)) chain.push(m);
  let saved = await savedMonths(accountId, chain, c);
  const missing = chain.filter((m) => !saved.has(m));
  if (missing.length) {
    const base = await storeInputs(accountId, c);
    let visitsFailed = false;
    const visits = await visitStats(accountId).catch(() => {
      visitsFailed = true;
      return null;
    });
    /* never a month closed from data that is not whole: not every order read, or its visits not read. Nothing is saved;
       the months not closed yet are served live (with the note), and closed on a later request once it can be read */
    if (base.cutBefore !== null || visitsFailed) {
      for (const m of ended) {
        const d = saved.get(m) ?? (m < first ? emptyMonth(m, now) : null);
        if (d) out.set(m, d);
      }
      return out;
    }
    let prev: ClosedMonthData | null = null;
    for (const m of chain) {
      const have = saved.get(m);
      if (have) {
        prev = have;
        continue;
      }
      const input = await monthInput(accountId, m, base, visits, now, c);
      const data = closeMonth(m, input, { hashKey: keepKey, openingFils: prev?.statement ? toFils(prev.statement.closing) : null });
      /* saved once: a request closing it at the same moment keeps the one saved first */
      await c.query(`INSERT INTO closed_months (account_id, month, closed_at, data) VALUES ($1, $2, to_timestamp($3 / 1000.0), $4) ON CONFLICT (account_id, month) DO NOTHING`, [accountId, m, now, seal(JSON.stringify(data))]);
      /* read back: the row kept (ours, or the one saved first) is the next month's opening */
      const kept = (await savedMonths(accountId, [m], c)).get(m) ?? data;
      saved.set(m, kept);
      prev = kept;
    }
    saved = new Map(chain.map((m) => [m, saved.get(m) as ClosedMonthData]));
  }
  /* a month before the store was made: empty, never kept */
  for (const m of ended) {
    const d = saved.get(m) ?? (m < first ? emptyMonth(m, now) : null);
    if (d) out.set(m, d);
  }
  return out;
}

/** A month with nothing in it (before the store was made) */
function emptyMonth(month: MonthKey, now: number): ClosedMonthData {
  return closeMonth(month, { orders: [], products: [], visits: null, carts: null, cartsNote: CLOSED_CARTS_NOTE, statement: null, rateBp: 0, now }, { hashKey: keepKey });
}

/** The closing balance of the last closed month before `month` (the open month's statement opens there), or null when
    there is none (the store's first month) */
export async function lastClosing(accountId: string, month: MonthKey, now = Date.now(), q?: Q): Promise<number | null> {
  const prev = addMonths(month, -1);
  const got = (await closedMonths(accountId, [prev], now, q)).get(prev);
  return got?.statement ? toFils(got.statement.closing) : null;
}

/** The commission statement of the Jordan days `from` to `to` (inclusive). Whole months read the closed ones as saved and
    the open one live, opening on the last closed month's closing balance (components/closedMonths.ts chainStatement),
    added up (mergeStatements); any other span of days is worked out as it stood (server/commissionStatement.ts). */
export async function periodStatement(accountId: string, from: string, to: string, now = Date.now(), q?: Q): Promise<CommissionStatement> {
  const c = q ?? ((await db()) as unknown as Q);
  const today = jordanDayKey(now);
  const fm = from.slice(0, 7);
  const tm = to.slice(0, 7);
  const lastDay = jordanDayKey(monthSpan(tm).to - 1);
  if (!from.endsWith("-01") || !(to === lastDay || (to === today && tm === monthOf(now)))) return commissionStatementOf(accountId, from, to, c);
  const months: MonthKey[] = [];
  for (let m = fm; m <= tm; m = addMonths(m, 1)) months.push(m);
  const closed = await closedMonths(accountId, months, now, c);
  const list: CommissionStatement[] = [];
  for (const m of months) {
    const d = closed.get(m);
    if (d?.statement) {
      list.push(d.statement);
      continue;
    }
    if (d) return commissionStatementOf(accountId, from, to, c);
    /* the open month: live, opening where the last closed month ended */
    const s = await commissionStatementOf(accountId, `${m}-01`, m === tm ? to : jordanDayKey(monthSpan(m).to - 1), c);
    const prev = list.length ? toFils(list[list.length - 1].closing) : await lastClosing(accountId, m, now, c);
    list.push(prev === null ? s : chainStatement(s, prev));
  }
  return mergeStatements(list);
}
