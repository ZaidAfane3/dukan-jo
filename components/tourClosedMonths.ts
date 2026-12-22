/* The platform tour's closed months (owner, 20 Dec 2026): the tour has no server, so its made-up store's months that have
   ended are closed here, in the browser, with the very same closing function a real store's are closed with on the
   server (components/closedMonths.ts closeMonth), from the tour's own orders and products, and kept in the tour's
   storage ("seen-tour-closed-months", dropped when the tour ends: demoSandbox.ts), so the tour shows saved months the
   same way: a closed month is worked out once and read as saved after that. */

import { addMonths, cleanClosed, closable, CLOSED_CARTS_NOTE, closeBefore, closeMonth, monthOf, monthSpan, type ClosedMonthData, type MonthInput, type MonthKey, type MonthSource } from "./closedMonths";
import type { Product } from "./records";
import type { ReportCart, ReportOrder } from "./reportColumns";
import { readTourCarts, tourVisitStats } from "./demoData";
import type { VisitStats } from "./visitStats";

/* in the tour's storage (a store kept only in this browser: its own) */
const KEY = "seen-closed-months";

/** The tour's abandoned carts of a span (demoData.ts), as the files read a real store's: never a contact or city */
export function tourCarts(span: { from: number; to: number }): ReportCart[] {
  return readTourCarts()
    .filter((c) => c.at >= span.from && c.at < span.to)
    .sort((a, b) => b.at - a.at)
    .map((c) => ({ name: c.name, lines: c.lines.map((l) => ({ name: l.name, qty: l.qty })), total: c.total, updatedAt: c.at, reminders: c.sent, remindedAt: null, recovered: c.back, order: null, recoveredAt: null }));
}

function readKept(): Map<MonthKey, ClosedMonthData> {
  const out = new Map<MonthKey, ClosedMonthData>();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
    for (const [m, v] of Object.entries(raw)) {
      const d = cleanClosed(v);
      if (d && d.month === m) out.set(m, d);
    }
  } catch {
    /* nothing kept, or storage blocked: closed again from the tour's orders */
  }
  return out;
}

function writeKept(all: Map<MonthKey, ClosedMonthData>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(all)));
  } catch {
    /* storage full or blocked: the months stay closed in this page only */
  }
}

/* the month of a store's first order (null: none yet) */
function firstMonth(orders: readonly ReportOrder[]): MonthKey | null {
  let first: MonthKey | null = null;
  for (const o of orders) if (o.created > 0 && (first === null || monthOf(o.created) < first)) first = monthOf(o.created);
  return first;
}

/* this page's copy for the same list of orders, so a storage that refuses still closes each month once */
const memories = new WeakMap<object, Map<MonthKey, ClosedMonthData>>();

/** The tour's months (and those of a store kept only in this browser, with no server to close them) as a MonthSource
    (components/closedMonths.ts periodFigures, periodFile): its months that have ended and settled closed once from its
    orders (every one from its first order's month), any other month worked out now from its own
    input. `tour`: the platform tour, whose made-up store has abandoned carts and visits of its own (demoData.ts); a
    store kept only in this browser has neither (not tracked). Every page that closes a tour month gives the same input: the tour's own visits are read here (tourVisitStats), never the
    caller's (C7). */
export function browserSource(input: { orders: ReportOrder[]; products: Product[]; visits: VisitStats | null; now: number; tour?: boolean }): MonthSource {
  const tour = input.tour === true;
  const visits = tour ? tourVisitStats(input.now) : input.visits;
  /* a past month's input: the closed-carts line instead of carts */
  const past: MonthInput = { orders: input.orders, products: input.products, visits, carts: null, cartsNote: CLOSED_CARTS_NOTE, now: input.now };
  let memory = memories.get(input.orders);
  if (!memory) memories.set(input.orders, (memory = new Map()));
  const mem = memory;
  const closed = async (months: readonly MonthKey[]) => {
    const kept = readKept();
    for (const [m, d] of mem) if (!kept.has(m)) kept.set(m, d);
    const ended = months.filter((m) => closable(m, input.now)).sort();
    const out = new Map<MonthKey, ClosedMonthData>();
    if (!ended.length) return out;
    /* the store's first month: its first order's (a month before it is "before your store opened", closeBefore, never
       kept: as the server does before the account was made, C5) */
    const opened = firstMonth(input.orders);
    const before = (m: MonthKey) => opened !== null && m < opened;
    /* every month from the first */
    const first = opened ?? ended[0];
    for (const m of ended) if (before(m)) out.set(m, closeBefore(m));
    let changed = false;
    for (let m = first; m <= ended[ended.length - 1]; m = addMonths(m, 1)) {
      if (!kept.has(m)) {
        const d = closeMonth(m, past, { hashKey: (k) => k });
        kept.set(m, d);
        mem.set(m, d);
        changed = true;
      }
    }
    if (changed) writeKept(kept);
    for (const m of ended) if (!before(m)) out.set(m, kept.get(m) as ClosedMonthData);
    return out;
  };
  return {
    closed,
    hashKey: (k) => k,
    live: async (m) => {
      const cur = monthOf(input.now);
      /* the month before is closed first, so it no longer changes */
      await closed([addMonths(m, -1)]);
      /* a month that ended but has not settled yet: its own input */
      if (m !== cur) return past;
      return {
        orders: input.orders,
        products: input.products,
        visits,
        carts: tour ? tourCarts({ from: monthSpan(cur).from, to: input.now + 1 }) : null,
        now: input.now,
      };
    },
  };
}
