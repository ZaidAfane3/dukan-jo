/* The platform tour's closed months (owner, 20 Dec 2026): the tour has no server, so its made-up store's months that have
   ended are closed here, in the browser, with the very same closing function a real store's are closed with on the
   server (components/closedMonths.ts closeMonth), from the tour's own orders and products, and kept in the tour's
   storage ("seen-tour-closed-months", dropped when the tour ends: demoSandbox.ts), so the tour shows saved months the
   same way: a closed month is worked out once and read as saved after that. */

import { addMonths, chainBooked, cleanClosed, closable, CLOSED_CARTS_NOTE, closeBefore, closeMonth, monthEnded, monthOf, monthSpan, periodsEndingIn, type ClosedMonthData, type MonthInput, type MonthKey, type MonthSource } from "./closedMonths";
import type { CommissionStatement } from "./commissionStatement";
import { jordanDayKey } from "./jordanTime";
import type { Product } from "./records";
import { tourStatement, type ReportCart, type ReportOrder } from "./reportColumns";
import { readTourCarts, tourVisitStats } from "./demoData";
import { SETTING_DEFAULTS } from "./diwan/platformSettings";
import { periodSpans, toFils, type Period } from "./storeNumbers";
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
    orders (every one from its first order's month, so each statement opens on the last closing), any other month worked
    out now from its own input. `tour`: the platform tour, whose made-up store has a commission statement, abandoned carts
    and visits of its own (demoData.ts); a store kept only in this browser has none of them (not tracked). Every page
    that closes a tour month gives the same input: the tour's own visits are read here (tourVisitStats), never the
    caller's (C7). */
export function browserSource(input: { orders: ReportOrder[]; products: Product[]; visits: VisitStats | null; now: number; tour?: boolean }): MonthSource {
  const c = SETTING_DEFAULTS.commission;
  const tour = input.tour === true;
  const visits = tour ? tourVisitStats(input.now) : input.visits;
  const statementOf = (from: string, to: string) => (tour ? tourStatement(input.orders, c.rateBp, c.payHours, from, to, input.now) : null);
  const lastDay = (m: MonthKey) => jordanDayKey(monthSpan(m).to - 1);
  const ownStatement = (m: MonthKey) => statementOf(`${m}-01`, monthEnded(m, input.now) ? lastDay(m) : jordanDayKey(input.now));
  /* a past month's input: its own statement, the closed-carts line instead of carts; closing the last month of a quarter
     (or a year) also reads that period's own statement at its end (its rows' end values: C3) */
  const monthInput = (m: MonthKey): MonthInput => {
    const ending = periodsEndingIn(m);
    const whole = (p: Period | null) => (p ? statementOf(jordanDayKey(periodSpans(p, input.now).span.from), lastDay(m)) : null);
    return {
      orders: input.orders,
      products: input.products,
      visits,
      carts: null,
      cartsNote: CLOSED_CARTS_NOTE,
      statement: ownStatement(m),
      rateBp: c.rateBp,
      now: input.now,
      ...(ending.quarter || ending.year ? { endStatements: { quarter: whole(ending.quarter), year: whole(ending.year) } } : {}),
    };
  };
  let memory = memories.get(input.orders);
  if (!memory) memories.set(input.orders, (memory = new Map()));
  const mem = memory;
  /* the statement opening where the month before closed (its orders read as they are now: a later change of a closed
     month is this month's own line, chainBooked) */
  const chained = (s: CommissionStatement | null, prev: ClosedMonthData | null | undefined) => (s && prev?.statement ? chainBooked(s, toFils(prev.statement.closing)) : s);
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
    /* every month from the first (each statement opens on the last closing) */
    const first = opened ?? ended[0];
    for (const m of ended) if (before(m)) out.set(m, closeBefore(m));
    let prev: ClosedMonthData | null = null;
    let changed = false;
    for (let m = first; m <= ended[ended.length - 1]; m = addMonths(m, 1)) {
      let d = kept.get(m);
      if (!d) {
        const i = monthInput(m);
        d = closeMonth(m, { ...i, statement: chained(i.statement, prev) }, { hashKey: (k) => k });
        kept.set(m, d);
        mem.set(m, d);
        changed = true;
      }
      prev = d;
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
      const prev = (await closed([addMonths(m, -1)])).get(addMonths(m, -1));
      if (m !== cur) {
        /* a month that ended but has not settled yet: its own input */
        const i = monthInput(m);
        return { ...i, statement: chained(i.statement, prev), endStatements: undefined };
      }
      return {
        orders: input.orders,
        products: input.products,
        visits,
        carts: tour ? tourCarts({ from: monthSpan(cur).from, to: input.now + 1 }) : null,
        statement: chained(ownStatement(cur), prev),
        rateBp: c.rateBp,
        now: input.now,
      };
    },
    endStatement: async (p) => {
      const span = periodSpans(p, input.now).span;
      return statementOf(jordanDayKey(span.from), jordanDayKey(Math.max(span.from, Math.min(span.to, input.now + 1) - 1)));
    },
  };
}
