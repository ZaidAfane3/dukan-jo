/* Closed months on the server (owner, 20 Dec 2026; table closed_months, server/schema.ts). A store's month is closed
   the first time any request needs it after it ended in Jordan time and settled (components/closedMonths.ts SETTLE_MS,
   30 minutes) (Reports, its files): there is no timer (deploy files are not touched). Closing
   works the month out ONCE from the server's own data, with the same shared functions the pages use
   (components/closedMonths.ts closeMonth): the store's orders with their status history, the orders he keeps himself
   (his saved "seen-orders" with their history), his products, his visits and the stock at the month's end, all read in ONE snapshot (REPEATABLE READ), so his saved list and its history are
   seen together, never one without the other. With it is saved what that snapshot saw, the month's watermarks
   (server/closedMarks.ts readMarks): a change the closing did not see (stamped before the month's end but committed
   after the closing read it) counts in a later month (components/closedMonths.ts markedAt), never in none and never in
   two. It is saved with INSERT … ON CONFLICT DO NOTHING, so two requests closing the same month at once save it once,
   and the saved row is read back: what every later request reads, never worked out again. The months before it
   that are not closed yet are closed with it (back to the month the store was made in; earlier months are empty,
   "before your store opened", and not kept). */

import { closeBefore, closeMonthSteps, closable, closedVisits, CLOSED_CARTS_NOTE, monthOf, monthSpan, addMonths, type ClosedMonthData, type MarkBook, type MonthInput, type MonthKey, type MonthMarks } from "@/components/closedMonths";
import { cleanOrder, cleanList, type Product } from "@/components/records";
import { listSteps, rowsOf } from "@/components/store/kinds";
import { mapSteps } from "@/components/steps";
import { localRows, serverRows, handFactsOf, type StoreOrderRow } from "@/components/storeOrderRows";
import { jordanDayKey } from "@/components/jordanTime";
import type { ReportOrder } from "@/components/reportColumns";
import { STORE_ORDERS_CAP } from "@/components/orderCut";
import { blind } from "./crypto";
import { db } from "./db";
import { allStoreOrders } from "./storeOrders";
import { packMonth, saveFiles, savedMonths, type Want } from "./closedMonthRows";
import { paced, pause } from "./pause";
import { stockAt } from "./reportData";
import type { Q } from "./wallet";
import { monthVisitDays } from "./storeVisits";
import { bookOf, markBook, readMarks } from "./closedMarks";
import { savedValues } from "./store/values";

/** A customer's key as a closed month keeps it: the server's keyed fingerprint (never the phone or email itself) */
export const keepKey = (k: string): string => blind(`closed-month-customer:${k}`);

/* a saved list as it was kept (none: empty) */
const listIn = (text: string | undefined): unknown[] => {
  try {
    const v: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

/* how many store orders are read at a time */
const SUM_PAGE = 200;

/** What a store's months are worked out from, as its data is now. `cutBefore`: not every store order could be read
    (more than components/orderCut.ts allows): the moment the oldest one read was placed (the orders before it are
    missing, with whatever happened to them later); null when every order was read. Every change is read at the moment
    the closed months' watermarks count it (`book`: read here when not given). */
export async function storeInputs(accountId: string, c: Q, book?: MarkBook | null): Promise<{ orders: ReportOrder[]; products: Product[]; cutBefore: number | null }> {
  const marks = await bookOf(accountId, c, book);
  const store: StoreOrderRow[] = [];
  let hand = new Map<number, ReturnType<typeof handFactsOf> extends Map<number, infer F> ? F : never>();
  let before: string | null = null;
  let cut = false;
  /* a few at a time, with a pause between: a store's thousands of orders are never opened in one go (server/pause.ts) */
  for (let read = 0; ; ) {
    const got = await allStoreOrders(accountId, SUM_PAGE, c as never, before, marks, true);
    await pause();
    for (const o of serverRows(got.orders)) store.push(o);
    if (before === null) hand = handFactsOf(got.hand);
    before = got.next;
    if (!before) break;
    read += SUM_PAGE;
    if (read >= STORE_ORDERS_CAP) {
      cut = true;
      break;
    }
    await pause();
  }
  const data = await savedValues(c, accountId, ["seen-orders", "seen-products"]);
  const own = await paced(mapSteps(listIn(data.get("seen-orders")), (x) => cleanList([x], cleanOrder)[0]));
  const products = await paced(listSteps("products", rowsOf(data.get("seen-products") ?? null)));
  let oldest = Infinity;
  if (cut) for (const o of store) if (o.created > 0 && o.created < oldest) oldest = o.created;
  return { orders: [...store, ...localRows(own, hand, false)] as ReportOrder[], products, cutBefore: cut ? (Number.isFinite(oldest) ? oldest : Date.now()) : null };
}

const lastDayOf = (m: MonthKey) => jordanDayKey(monthSpan(m).to - 1);
/** A month's input for closing it, read from the server's data (in the closing's snapshot): its stock at its end,
    its days' visits (closedVisits), the closed-carts line */
async function monthInput(accountId: string, month: MonthKey, base: Awaited<ReturnType<typeof storeInputs>>, visitDays: Parameters<typeof closedVisits>[1], now: number, c: Q): Promise<MonthInput> {
  const stockAtEnd = await stockAt(c as never, accountId, monthSpan(month).to);
  return {
    orders: base.orders,
    products: base.products,
    visits: closedVisits(month, visitDays),
    carts: null,
    cartsNote: CLOSED_CARTS_NOTE,
    stockAtEnd,
    now,
  };
}

/* the month the store was made in (no month before it has anything to close); null: no such account */
async function firstMonth(accountId: string, c: Q): Promise<MonthKey | null> {
  const { rows } = await c.query(`SELECT created_at FROM accounts WHERE id = $1`, [accountId]);
  return rows[0]?.created_at ? monthOf(new Date(rows[0].created_at).getTime()) : null;
}

/* the pool (its own connection is taken for a snapshot), or a caller's own connection, used as it is (a test's
   transaction) */
const isPool = (q: unknown): q is { connect: () => Promise<Q & { release: () => void }> } => !!q && typeof (q as { connect?: unknown }).connect === "function" && "idleCount" in (q as object);

/* `run` in one transaction on a connection of its own (a caller's own connection: in its transaction as it is) */
async function inOwn<T>(q: Q, begin: string, run: (c: Q) => Promise<T>): Promise<T> {
  if (!isPool(q)) return run(q);
  const c = await q.connect();
  try {
    await c.query(begin);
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
/** `run` over one snapshot of the database (REPEATABLE READ): every read inside sees the same moment */
const inSnapshot = <T>(q: Q, run: (c: Q) => Promise<T>): Promise<T> => inOwn(q, "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY", run);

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

/* the stores whose months are being closed now */
const closing = new Map<string, Promise<unknown>>();

/** The closed months asked for (those that have ended and settled), closing every one not closed yet (and every ended
    month before it back to the store's first): the saved rows, read
    back. A row kept in a shape no longer read (cleanClosed) is worked out again and written over. A month before the store was made has nothing in it (closeBefore: "before your store opened", visits 0), never
    kept. A month not closable yet is not in the answer (worked out live, from its own input). `want`: the part of each
    month that is read (closedMonthRows.ts), all of it when left out. */
export async function closedMonths(accountId: string, asked: readonly MonthKey[], now = Date.now(), q?: Q, want?: Want): Promise<Map<MonthKey, ClosedMonthData>> {
  const c = q ?? ((await db()) as unknown as Q);
  const ended = Array.from(new Set(asked.filter((m) => closable(m, now)))).sort();
  const out = new Map<MonthKey, ClosedMonthData>();
  if (!ended.length) return out;
  const first = await firstMonth(accountId, c);
  if (!first) return out;
  /* every ended month from the store's first up to the last asked */
  const chain: MonthKey[] = [];
  for (let m = first; m <= ended[ended.length - 1]; m = addMonths(m, 1)) chain.push(m);
  /* which of them are saved (the month names only: a saved month holds every file of it, so the whole chain's data is
     never read), then the data of only the months asked for */
  const present = new Set(
    ((await c.query(`SELECT month FROM closed_months WHERE account_id = $1 AND month = ANY($2::text[])`, [accountId, chain])).rows as { month: string }[]).map((r) => r.month),
  );
  const saved = await savedMonths(accountId, ended.filter((m) => present.has(m)), c, want);
  /* saved, but in a shape no longer read */
  const stale = new Set(ended.filter((m) => present.has(m) && !saved.has(m)));
  const missing = chain.filter((m) => !present.has(m) || stale.has(m));
  if (missing.length) {
    /* one closing of a store's months at a time: a request that comes meanwhile waits for it, and reads what it saved
       (a caller's own connection, a test's transaction, is its own) */
    const other = isPool(c) ? closing.get(accountId) : undefined;
    if (other) {
      await other.catch(() => {});
      return closedMonths(accountId, asked, now, q, want);
    }
    const work = closeMissing(accountId, { missing, stale, ended, saved, now, want }, c);
    if (isPool(c)) closing.set(accountId, work);
    try {
      await work;
    } finally {
      if (closing.get(accountId) === work) closing.delete(accountId);
    }
  }
  for (const m of ended) {
    if (m < first) await pause();
    const d = saved.get(m) ?? (m < first ? closeBefore(m) : null);
    if (d) out.set(m, d);
  }
  return out;
}

/* closes the `missing` months, one at a time with a pause between, and puts the asked ones (`ended`) in `saved` */
async function closeMissing(
  accountId: string,
  x: { missing: MonthKey[]; stale: ReadonlySet<MonthKey>; ended: MonthKey[]; saved: Map<MonthKey, ClosedMonthData>; now: number; want?: Want },
  c: Q,
): Promise<void> {
  const { missing, stale, ended, saved, now, want } = x;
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
        for (const m of missing) list.push({ month: m, input: await monthInput(accountId, m, base, (visits as Map<MonthKey, Parameters<typeof closedVisits>[1]>).get(m) ?? [], now, s), marks: await readMarks(accountId, m, s) });
        return list;
      })
    : null;
  if (read) {
    for (const r of read) {
      const m = r.month;
      const data = await paced(closeMonthSteps(m, r.input, { hashKey: keepKey }));
      const packed = await paced(packMonth(data));
      if (stale.has(m)) {
        /* written over unless another request just did. Its closing time and marks stay: the months closed after it
           counted what it had not seen, so each change is still counted once */
        let kept = (await savedMonths(accountId, [m], c)).get(m);
        if (!kept) {
          await inOwn(c, "BEGIN", async (s) => {
            await s.query(`UPDATE closed_months SET data = $3, marks = COALESCE(marks, $4) WHERE account_id = $1 AND month = $2`, [accountId, m, packed.core, JSON.stringify(r.marks)]);
            await saveFiles(s, accountId, m, packed.files);
          });
          kept = (await savedMonths(accountId, [m], c, want)).get(m);
        }
        saved.set(m, kept ?? data);
        continue;
      }
      /* saved once: a request closing it at the same moment keeps the one saved first */
      const ours = await inOwn(c, "BEGIN", async (s) => {
        const ins = await s.query(
          `INSERT INTO closed_months (account_id, month, closed_at, data, marks) VALUES ($1, $2, to_timestamp($3 / 1000.0), $4, $5) ON CONFLICT (account_id, month) DO NOTHING RETURNING month`,
          [accountId, m, now, packed.core, JSON.stringify(r.marks)],
        );
        if (ins.rows.length) await saveFiles(s, accountId, m, packed.files);
        return ins.rows.length > 0;
      });
      /* read back when it was asked for: the row kept (ours, or the one saved first) */
      if (ended.includes(m)) saved.set(m, (await savedMonths(accountId, [m], c, want)).get(m) ?? data);
      /* another request closed it first, from its own snapshot: the months after it are never closed from ours (its
         marks may have moved a change ours counted); they are what that request saved, or closed on a later one */
      if (!ours) {
        const rest = await savedMonths(accountId, ended.filter((x) => x > m), c, want);
        for (const [k, d] of rest) saved.set(k, d);
        break;
      }
    }
  }
}
