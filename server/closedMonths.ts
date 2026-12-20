/* Closed months on the server (owner, 20 Dec 2026; table closed_months, server/schema.ts). A store's month is closed
   the first time any request needs it after it ended in Jordan time and settled (components/closedMonths.ts SETTLE_MS,
   30 minutes) (Reports, its files, the commission statement): there is no timer (deploy files are not touched). Closing
   works the month out ONCE from the server's own data, with the same shared functions the pages use
   (components/closedMonths.ts closeMonth): the store's orders with their status history, the orders he keeps himself
   (his saved "seen-orders" with their history), his products, his visits, the stock at the month's end and the
   commission statement as it stood, all read in ONE snapshot (REPEATABLE READ), so his saved list and its history are
   seen together, never one without the other. With it is saved what that snapshot saw, the month's watermarks
   (server/closedMarks.ts readMarks): a change the closing did not see (stamped before the month's end but committed
   after the closing read it) counts in a later month (components/closedMonths.ts markedAt), never in none and never in
   two. It is saved with INSERT … ON CONFLICT DO NOTHING, so two requests closing the same month at once save it once,
   and the saved row is read back: what every later request reads, never worked out again. Each month opens its
   statement on the month before's closing balance, so the months before it are closed first (back to the month the
   store was made in; earlier months are empty, "before your store opened", and not kept). */

import { chainStatement, closeBefore, closeMonth, cleanClosed, closable, closedVisits, CLOSED_CARTS_NOTE, mergeStatements, monthOf, monthSpan, addMonths, periodsEndingIn, withStatementEnd, statementEnds, type ClosedMonthData, type MarkBook, type MonthInput, type MonthKey, type MonthMarks } from "@/components/closedMonths";
import { cleanOrder, cleanProduct, cleanList, type Product } from "@/components/records";
import { localRows, serverRows, handFactsOf, type StoreOrderRow } from "@/components/storeOrderRows";
import { jordanDayKey } from "@/components/jordanTime";
import type { CommissionStatement } from "@/components/commissionStatement";
import { periodSpans, toFils, type Period } from "@/components/storeNumbers";
import type { ReportOrder } from "@/components/reportColumns";
import { STORE_ORDERS_PAGES, ALL_ORDERS_PAGE } from "@/components/orderCut";
import { blind, seal } from "./crypto";
import { db } from "./db";
import { allStoreOrders } from "./storeOrders";
import { stockAt } from "./reportData";
import { commissionStatementOf } from "./commissionStatement";
import { storeCommission, type Q } from "./commission";
import { monthVisitDays } from "./storeVisits";
import { bookOf, markBook, readMarks } from "./closedMarks";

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
    missing, with whatever happened to them later); null when every order was read. Every change is read at the moment
    the closed months' watermarks count it (`book`: read here when not given). */
export async function storeInputs(accountId: string, c: Q, book?: MarkBook | null): Promise<{ orders: ReportOrder[]; products: Product[]; rateBp: number; cutBefore: number | null }> {
  const marks = await bookOf(accountId, c, book);
  const store: StoreOrderRow[] = [];
  let hand = new Map<number, ReturnType<typeof handFactsOf> extends Map<number, infer F> ? F : never>();
  let before: string | null = null;
  let cut = false;
  for (let page = 0; page < STORE_ORDERS_PAGES; page++) {
    const got = await allStoreOrders(accountId, ALL_ORDERS_PAGE, c as never, before, marks);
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

const lastDayOf = (m: MonthKey) => jordanDayKey(monthSpan(m).to - 1);
/* a period's first Jordan day and its last (to its end) */
const daysOf = (p: Period, now: number) => {
  const span = periodSpans(p, now).span;
  return { from: jordanDayKey(span.from), to: jordanDayKey(Math.max(span.from, span.to - 1)) };
};

/** A month's input for closing it, read from the server's data (in the closing's snapshot): its own statement, its stock
    at its end, its days' visits (closedVisits), the closed-carts line; closing the last month of a quarter (and of a
    year), that period's own statement too, read at its end (C3) */
async function monthInput(accountId: string, month: MonthKey, base: Awaited<ReturnType<typeof storeInputs>>, visitDays: Parameters<typeof closedVisits>[1], now: number, c: Q, book: MarkBook): Promise<MonthInput> {
  const span = monthSpan(month);
  const ending = periodsEndingIn(month);
  const whole = async (p: Period | null) => {
    if (!p) return null;
    const d = daysOf(p, now);
    return commissionStatementOf(accountId, d.from, d.to, c, book);
  };
  const [stockAtEnd, statement, quarter, year] = await Promise.all([stockAt(c as never, accountId, span.to), commissionStatementOf(accountId, jordanDayKey(span.from), jordanDayKey(span.to - 1), c, book), whole(ending.quarter), whole(ending.year)]);
  return {
    orders: base.orders,
    products: base.products,
    visits: closedVisits(month, visitDays),
    carts: null,
    cartsNote: CLOSED_CARTS_NOTE,
    stockAtEnd,
    statement,
    rateBp: base.rateBp,
    now,
    ...(ending.quarter || ending.year ? { endStatements: { quarter, year } } : {}),
  };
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

/** The month the store was made in (no month before it has anything to close; a commission statement never starts
    before it: components/closedMonths.ts statementSpan). null: no such account. */
export async function storeFirstMonth(accountId: string, q?: Q): Promise<MonthKey | null> {
  const c = q ?? ((await db()) as unknown as Q);
  const { rows } = await c.query(`SELECT created_at FROM accounts WHERE id = $1`, [accountId]);
  return rows[0]?.created_at ? monthOf(new Date(rows[0].created_at).getTime()) : null;
}
const firstMonth = (accountId: string, c: Q) => storeFirstMonth(accountId, c);

/* the pool (its own connection is taken for a snapshot), or a caller's own connection, used as it is (a test's
   transaction) */
const isPool = (q: unknown): q is { connect: () => Promise<Q & { release: () => void }> } => !!q && typeof (q as { connect?: unknown }).connect === "function" && "idleCount" in (q as object);

/** `run` over one snapshot of the database (REPEATABLE READ): every read inside sees the same moment */
async function inSnapshot<T>(q: Q, run: (c: Q) => Promise<T>): Promise<T> {
  if (!isPool(q)) return run(q);
  const c = await q.connect();
  try {
    await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const out = await run(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/* how long before a month's end a change may be stamped by the app (a time taken just before its transaction began)
   while its transaction began after the end: an open write transaction that began before end + this could hold a change
   stamped inside the month */
const STAMP_LEAD_MS = 5 * 60_000;

/** Whether another connection has a write transaction open that began before `cut` (pg_stat_activity: it has a
    transaction id). Such a transaction may hold a row stamped inside a month that is closing whose id is BELOW the
    watermark (ids are handed out when a row is written, not when it is committed): the closing could not see it and
    the mark would say it did, so it would be counted in neither month. The month is not closed while one is open; it is
    served live and closed on a later request (the settling window makes this rare: such a transaction has been open at
    least 25 minutes). */
export async function writerOpenSince(c: Q, cut: number): Promise<boolean> {
  const { rows } = await c.query(
    `SELECT 1 FROM pg_stat_activity WHERE pid <> pg_backend_pid() AND datname = current_database() AND backend_xid IS NOT NULL AND xact_start < $1 LIMIT 1`,
    [new Date(cut).toISOString()],
  );
  return rows.length > 0;
}

/** The closed months asked for (those that have ended and settled), closing every one not closed yet (and every ended
    month before it back to the store's first, so each statement opens on the last one's closing): the saved rows, read
    back. A month before the store was made has nothing in it (closeBefore: "before your store opened", visits 0), never
    kept. A month not closable yet is not in the answer (worked out live, from its own input). */
export async function closedMonths(accountId: string, asked: readonly MonthKey[], now = Date.now(), q?: Q): Promise<Map<MonthKey, ClosedMonthData>> {
  const c = q ?? ((await db()) as unknown as Q);
  const ended = Array.from(new Set(asked.filter((m) => closable(m, now)))).sort();
  const out = new Map<MonthKey, ClosedMonthData>();
  if (!ended.length) return out;
  const first = await firstMonth(accountId, c);
  if (!first) return out;
  /* every ended month from the store's first up to the last asked (the chain of statements) */
  const chain: MonthKey[] = [];
  for (let m = first; m <= ended[ended.length - 1]; m = addMonths(m, 1)) chain.push(m);
  /* which of them are saved (the month names only: a saved month holds every file of it, so the whole chain's data is
     never read), then the data of only the months asked for and of each saved month a missing one opens on */
  const present = new Set(
    ((await c.query(`SELECT month FROM closed_months WHERE account_id = $1 AND month = ANY($2::text[])`, [accountId, chain])).rows as { month: string }[]).map((r) => r.month),
  );
  const missing = chain.filter((m) => !present.has(m));
  const need = new Set(ended.filter((m) => present.has(m)));
  for (const m of missing) if (present.has(addMonths(m, -1))) need.add(addMonths(m, -1));
  const saved = await savedMonths(accountId, [...need], c);
  if (missing.length) {
    /* every month's input read in ONE snapshot, with the marks of what it saw; nothing is saved from data that is not
       whole (not every order read, or its visits not read): those months are served live (with the note) and closed on
       a later request once they can be read */
    let visits: Map<MonthKey, Parameters<typeof closedVisits>[1]> | null = new Map();
    try {
      const days = await monthVisitDays(accountId, `${missing[0]}-01`, lastDayOf(missing[missing.length - 1]));
      for (const m of missing) visits.set(m, days.filter((d) => d.day.slice(0, 7) === m));
    } catch {
      visits = null;
    }
    /* checked BEFORE the snapshot is taken: a write transaction that began before the cut and is still open when the
       snapshot is taken was open at this check too (only the store's server; a caller's own connection, a test's
       transaction, is all it reads) */
    const writer = visits !== null && isPool(c) && (await writerOpenSince(c, monthSpan(missing[missing.length - 1]).to + STAMP_LEAD_MS));
    const read = visits && !writer
      ? await inSnapshot(c, async (s) => {
          const book = await markBook(accountId, s);
          const base = await storeInputs(accountId, s, book);
          if (base.cutBefore !== null) return null;
          const list: { month: MonthKey; input: MonthInput; marks: MonthMarks }[] = [];
          for (const m of missing) list.push({ month: m, input: await monthInput(accountId, m, base, (visits as Map<MonthKey, Parameters<typeof closedVisits>[1]>).get(m) ?? [], now, s, book), marks: await readMarks(accountId, m, s) });
          return list;
        })
      : null;
    if (read) {
      let prev: ClosedMonthData | null = null;
      const byMonth = new Map(read.map((r) => [r.month, r]));
      for (const m of chain) {
        if (present.has(m)) {
          prev = saved.get(m) ?? null;
          continue;
        }
        const r = byMonth.get(m) as (typeof read)[number];
        const data = closeMonth(m, r.input, { hashKey: keepKey, openingFils: prev?.statement ? toFils(prev.statement.closing) : null });
        /* saved once: a request closing it at the same moment keeps the one saved first */
        const ins = await c.query(
          `INSERT INTO closed_months (account_id, month, closed_at, data, marks) VALUES ($1, $2, to_timestamp($3 / 1000.0), $4, $5) ON CONFLICT (account_id, month) DO NOTHING RETURNING month`,
          [accountId, m, now, seal(JSON.stringify(data)), JSON.stringify(r.marks)],
        );
        /* read back: the row kept (ours, or the one saved first) is the next month's opening */
        const kept = (await savedMonths(accountId, [m], c)).get(m) ?? data;
        saved.set(m, kept);
        prev = kept;
        /* another request closed it first, from its own snapshot: the months after it are never closed from ours (its
           marks may have moved a change ours counted); they are what that request saved, or closed on a later one */
        if (!ins.rows.length) {
          const rest = await savedMonths(accountId, ended.filter((x) => x > m), c);
          for (const [k, d] of rest) saved.set(k, d);
          break;
        }
      }
    }
  }
  for (const m of ended) {
    const d = saved.get(m) ?? (m < first ? closeBefore(m) : null);
    if (d) out.set(m, d);
  }
  return out;
}

/** The closing balance of the last closed month before `month` (the open month's statement opens there), or null when
    there is none (the store's first month, or the month before is not closed). `known`: the closed months already read. */
export async function lastClosing(accountId: string, month: MonthKey, now = Date.now(), q?: Q, known?: ReadonlyMap<MonthKey, ClosedMonthData>, tried?: ReadonlySet<MonthKey>): Promise<number | null> {
  const prev = addMonths(month, -1);
  const got = known?.has(prev) || tried?.has(prev) ? known?.get(prev) : (await closedMonths(accountId, [prev], now, q)).get(prev);
  return got?.statement ? toFils(got.statement.closing) : null;
}

/** The commission statement of the Jordan days `from` to `to` (inclusive). Whole months read the closed ones as saved and
    each other one live, its own days, opening on the last closed month's closing balance (components/closedMonths.ts
    chainStatement), added up (mergeStatements), each row read at the period's end (a whole quarter or year closed: its
    end saved when its last month closed; else the period's own statement now: withStatementEnd, C3); a month before the
    store was made adds nothing; any other span of days is worked out as it stood (server/commissionStatement.ts).
    `known`: the closed months already read for this request, and `tried`: the months already asked for (closed or not:
    never asked again, so a month that cannot be closed is not read again for each statement). */
export async function periodStatement(accountId: string, from: string, to: string, now = Date.now(), q?: Q, known?: ReadonlyMap<MonthKey, ClosedMonthData>, tried?: ReadonlySet<MonthKey>): Promise<CommissionStatement> {
  const c = q ?? ((await db()) as unknown as Q);
  const today = jordanDayKey(now);
  const fm = from.slice(0, 7);
  const tm = to.slice(0, 7);
  const lastDay = lastDayOf(tm);
  if (!from.endsWith("-01") || !(to === lastDay || (to === today && tm === monthOf(now)))) return commissionStatementOf(accountId, from, to, c);
  const months: MonthKey[] = [];
  for (let m = fm; m <= tm; m = addMonths(m, 1)) months.push(m);
  /* a month before the store was made adds nothing: it is skipped, never closed or worked out (closeBefore), so a far
     start costs nothing (r2 PR #47; the statement route also starts at the store's first month: statementSpan) */
  const first = await firstMonth(accountId, c);
  const own = (m: MonthKey) => first !== null && m >= first;
  const closed = new Map(known ?? []);
  const ask = months.filter((m) => own(m) && !closed.has(m) && !tried?.has(m));
  if (ask.length) for (const [m, d] of await closedMonths(accountId, ask, now, c)) closed.set(m, d);
  const book = await markBook(accountId, c);
  const list: CommissionStatement[] = [];
  for (const m of months) {
    if (!own(m)) continue;
    const d = closed.get(m);
    if (d?.statement) {
      list.push(d.statement);
      continue;
    }
    /* before the store was made: nothing in it */
    if (d?.before) continue;
    /* a month not closed (the open one, or one served live): its own days, opening where the last closed month ended */
    const s = await commissionStatementOf(accountId, `${m}-01`, m === tm ? to : lastDayOf(m), c, book);
    /* the store's first month opens on nothing */
    const prev = list.length ? toFils(list[list.length - 1].closing) : m === first ? null : await lastClosing(accountId, m, now, c, closed, tried);
    list.push(prev === null ? s : chainStatement(s, prev));
  }
  if (!list.length) return commissionStatementOf(accountId, from, to, c, book);
  const merged = mergeStatements(list);
  if (list.length < 2) return merged;
  /* each row's state, paid on it and left to pay at the period's end: a closed quarter's or year's saved end, else the
     period's own statement over its days now */
  const last = closed.get(months[months.length - 1]);
  const whole = fm.endsWith("-01") && months.length === 12 ? "year" : months.length === 3 && (Number(fm.slice(5)) - 1) % 3 === 0 ? "quarter" : null;
  const savedEnd = whole ? last?.ends?.[whole]?.statement : undefined;
  return withStatementEnd(merged, savedEnd ?? statementEnds(await commissionStatementOf(accountId, from, to, c, book)));
}
