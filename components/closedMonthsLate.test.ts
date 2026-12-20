/* Closed months, fix round 5 (owner, 20 Dec 2026): C1 a month that ended but is not closed is served from its OWN input,
   never the open month's; C2 the watermark: a change a closed month did not see (committed after its closing read,
   whatever time it is stamped with) counts once, in a later month, and a month closes only once it has settled. With a
   property test: random stores, random timing around midnight and the closings, every change counted exactly once
   across the closed months and the open one, each closed month as saved never changing. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("./merchantApi", () => ({ onServer: () => false, merchantCall: async () => null }));

import * as CM from "./closedMonths";
import { closeMonth, CLOSED_CARTS_NOTE, monthSpan, monthsStatus, periodFile, type ClosedMonthData, type MonthInput, type MonthKey } from "./closedMonths";
import { factsOf, storePayment, type HistoryRow, type RefundRow } from "./orderHistory";
import { cleanFacts } from "./orderFacts";
import { summaryFigures } from "./sectionNumbers";
import type { CountedOrder, Period } from "./storeNumbers";
import { tourStatement, type ReportCart, type ReportOrder } from "./reportColumns";
import { savedLate } from "./storeOrderRows";
import { col, F, hk, lastDay, memoryStorage, order, PAY_HOURS, RATE, srcOf, t, TEA, WORDS } from "./closedMonthsFixtures";

const mem = memoryStorage();
beforeEach(() => mem.clear());
afterEach(() => vi.useRealTimers());

/* ============================== C1 ============================== */

describe("C1: a month that ended but is not closed is served from its OWN input, never the open month's", () => {
  /* #301 delivered 12 Nov, #302 8 Dec, #303 9 Dec, 30.000 each at 2.5% (0.750 each) */
  const NOW = t("2026-12-21");
  const orders = [order(301, "cash", t("2026-11-11"), [{ at: t("2026-11-12"), to: "delivered" }]), order(302, "cash", t("2026-12-07"), [{ at: t("2026-12-08"), to: "delivered" }]), order(303, "cash", t("2026-12-08"), [{ at: t("2026-12-09"), to: "delivered" }])];
  const decCarts: ReportCart[] = [{ name: "Shopper Dec", lines: [{ name: "Tea", qty: 2 }], total: 60, updatedAt: t("2026-12-17"), reminders: 0, remindedAt: null, recovered: false, order: null, recoveredAt: null } as unknown as ReportCart];
  /* nothing closed (October and November could not be read whole); each month's own input, as the route builds it */
  const live = (m: MonthKey): MonthInput =>
    m === "2026-12"
      ? { orders, products: TEA(5), visits: null, carts: decCarts, statement: tourStatement(orders, RATE, PAY_HOURS, "2026-12-01", "2026-12-21", NOW), rateBp: RATE, now: NOW }
      : { orders, products: TEA(5), visits: null, carts: null, cartsNote: CLOSED_CARTS_NOTE, stockAtEnd: { 9: 12 }, statement: tourStatement(orders, RATE, PAY_HOURS, `${m}-01`, lastDay(m), NOW), rateBp: RATE, now: NOW };

  it("November's statement lists November's order, its carts file the closed-carts line, its stock its own end's", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const asked: MonthKey[] = [];
    const src = srcOf(new Map(), (m) => (asked.push(m), live(m)));
    const nov: Period = { kind: "month", year: 2026, month: 11 };
    const st = (await periodFile(nov, 8, "en", NOW, src)).file;
    expect(col(st, "number")).toEqual(["#301"]);
    const carts = (await periodFile(nov, 4, "en", NOW, src)).file;
    expect(carts.cells.length).toBe(0);
    const inv = (await periodFile(nov, 6, "en", NOW, src)).file;
    expect(col(inv, "stockAtEnd")).toEqual([12]);
    /* the source was asked for November's own input, never December's */
    expect(new Set(asked)).toEqual(new Set(["2026-11"]));
  });

  it("Q4: each order once, the commission 2.250 (never the open month's statement once per stuck month)", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const q4 = (await periodFile({ kind: "quarter", year: 2026, quarter: 4 }, 8, "en", NOW, srcOf(new Map(), live))).file;
    expect(col(q4, "number")).toEqual(["#301", "#302", "#303"]);
    const fee = q4.cells.reduce((n, r) => n + F(Number(r[q4.ids.indexOf("commission")])), 0);
    expect(fee).toBe(2250);
  });

  it("the tour: a month that ended but has not settled yet is worked out from its own input", async () => {
    const { browserSource } = await import("./tourClosedMonths");
    /* 10 minutes into December: November ended but is not closed yet (SETTLE_MS) */
    const T = monthSpan("2026-11").to + 10 * 60_000;
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const src = browserSource({ orders, products: TEA(), visits: null, now: T, tour: true });
    expect((await src.closed(["2026-11"])).has("2026-11")).toBe(false);
    const got = await periodFile({ kind: "month", year: 2026, month: 11 }, 8, "en", T, src);
    expect(got.months).toEqual([{ month: "2026-11", closedAt: null }]);
    expect(col(got.file, "number")).toEqual(["#301"]);
    /* "not closed yet", not "could not be read": it has not settled; after the window it is the stuck line */
    expect(monthsStatus(got.months, T, WORDS, String)).toBe("open");
    expect(monthsStatus(got.months, monthSpan("2026-11").to + CM.SETTLE_MS + 60_000, WORDS, String)).toBe("not closed");
    /* once settled, it closes */
    const T2 = monthSpan("2026-11").to + CM.SETTLE_MS;
    vi.setSystemTime(T2);
    expect((await browserSource({ orders, products: TEA(), visits: null, now: T2, tour: true }).closed(["2026-11"])).has("2026-11")).toBe(true);
  });
});

/* ============================== C2 ============================== */

/* A store's changes as the database keeps them: each with its id (in the order they became visible), the moment it is
   stamped with (its transaction's start) and the moment it was committed (seen from then on) */
type Ev = { id: number; order: number; commit: number; row: HistoryRow };
type Spec = { id: number; pay: "cash" | "card"; created: number; hand?: true; price: number };

/* the orders as a read at `T` sees them (committed by then), each change at the moment the book counts it
   (markedAt, as server/reportData.ts orderFactsFor does), and an order whose making a closed month did not see counted
   from its first save (savedLate, as storeOrderRows.ts serverRows and withHandFacts do) */
function readAt(specs: Spec[], evs: Ev[], T: number, book: CM.MarkBook): ReportOrder[] {
  const out: ReportOrder[] = [];
  for (const s of specs) {
    const mine = evs.filter((e) => e.order === s.id && e.commit <= T).sort((a, b) => a.id - b.id);
    if (!mine.length) continue;
    const rows = mine.map((e) => ({ ...e.row, at: CM.markedAt(book, "h", e.id, e.row.at) }));
    let status = "pending";
    let raw = s.pay === "cash" ? "unpaid" : "test";
    const refunds: RefundRow[] = [];
    for (const r of rows) {
      if (r.field === "status") {
        status = r.to as string;
        if (r.to === "refunded") refunds.push({ amount: s.price, at: r.at, undoneAt: null });
      } else raw = r.to as string;
    }
    const payment = s.hand ? undefined : storePayment(s.pay, status, raw);
    const now = { status: status as CountedOrder["status"], channel: (s.hand ? 0 : 1) as 0 | 1, pay: s.pay, ...(payment ? { payment } : {}) };
    const facts = cleanFacts(JSON.parse(JSON.stringify(factsOf({ ...now, created: s.created } as never, rows, refunds, !s.hand))));
    const o = { id: s.id, customer: `K${s.id}`, phone: `0792220${s.id}`, total: s.price, delivery: 0, items: [{ id: 9, name: "Tea", qty: 1, price: s.price, cost: 12 }], created: s.created, ...now, ...(s.hand ? {} : { store: true, commissionBp: RATE }), ...(facts ? { facts } : {}) } as unknown as ReportOrder;
    out.push(savedLate(o as never) as unknown as ReportOrder);
  }
  return out;
}
const marksAt = (evs: Ev[], T: number): CM.MonthMarks => ({ h: evs.filter((e) => e.commit <= T).reduce((n, e) => Math.max(n, e.id), 0), r: 0, p: 0, e: 0, o: 0, u: [], a: [] });

describe("C2: the watermark: a change a closed month did not see counts once, in a later month", () => {
  it("closable: only once the month has settled (30 minutes after its end)", () => {
    const end = monthSpan("2026-11").to;
    expect(CM.SETTLE_MS).toBe(30 * 60_000);
    expect(CM.closable("2026-11", end + CM.SETTLE_MS)).toBe(true);
    expect(CM.closable("2026-11", end + CM.SETTLE_MS - 1)).toBe(false);
  });

  it("delivered at 23:59:59.900 (its transaction's time), committed after November closed: December's, once", () => {
    const end = monthSpan("2026-11").to;
    const specs: Spec[] = [{ id: 1, pay: "cash", created: t("2026-11-20"), price: 20 }];
    const evs: Ev[] = [
      { id: 1, order: 1, commit: t("2026-11-20"), row: { field: "status", from: null, to: "pending", at: t("2026-11-20") } },
      /* a transaction held open past the closing read */
      { id: 2, order: 1, commit: end + CM.SETTLE_MS + 60_000, row: { field: "status", from: "pending", to: "delivered", at: end - 100 } },
    ];
    const closeAt = end + CM.SETTLE_MS;
    vi.useFakeTimers();
    vi.setSystemTime(closeAt);
    const nov = closeMonth("2026-11", { orders: readAt(specs, evs, closeAt, []), products: TEA(), visits: null, carts: null, statement: null, rateBp: RATE, now: closeAt }, { hashKey: hk });
    const book: CM.MarkBook = [{ month: "2026-11", closedAt: closeAt, marks: marksAt(evs, closeAt) }];
    const T = t("2026-12-10");
    vi.setSystemTime(T);
    const dec = summaryFigures(readAt(specs, evs, T, book), TEA(), { from: end, to: T }, RATE);
    expect(F(nov.figures.sum.figures.net)).toBe(0);
    expect(F(dec.figures.net)).toBe(20000);
    expect(F(nov.figures.sum.commission.fee) + F(dec.commission.fee)).toBe(500);
  });

  it("a hand order made 28 Nov and first saved while November closed (not seen by it): December's, once", () => {
    const end = monthSpan("2026-11").to;
    const closeAt = end + CM.SETTLE_MS + 9 * 3_600_000;
    const specs: Spec[] = [{ id: 7, pay: "cash", created: t("2026-11-28", "18:30"), hand: true, price: 20 }];
    /* its first save, stamped before the closing read began, committed after it */
    const evs: Ev[] = [{ id: 1, order: 7, commit: closeAt + 50, row: { field: "status", from: null, to: "processing", at: closeAt - 50 } }, { id: 2, order: 7, commit: t("2026-12-03"), row: { field: "status", from: "processing", to: "delivered", at: t("2026-12-03") } }];
    vi.useFakeTimers();
    vi.setSystemTime(closeAt);
    const nov = closeMonth("2026-11", { orders: readAt(specs, evs, closeAt, []), products: TEA(), visits: null, carts: null, statement: null, rateBp: RATE, now: closeAt }, { hashKey: hk });
    const book: CM.MarkBook = [{ month: "2026-11", closedAt: closeAt, marks: marksAt(evs, closeAt) }];
    const T = t("2026-12-20");
    vi.setSystemTime(T);
    const later = readAt(specs, evs, T, book);
    expect(nov.figures.o.all).toBe(0);
    expect(CM.pageFigures(later, TEA(), { from: end, to: T }, RATE, null).o.all).toBe(1);
    expect(F(summaryFigures(later, TEA(), { from: end, to: T }, RATE).figures.net)).toBe(20000);
  });

  it("markedAt: seen at or below the mark stays; above it moves to the closing, and on past a later month that missed it too", () => {
    const marks = (h: number): CM.MonthMarks => ({ h, r: 0, p: 0, e: 0, o: 0, u: [5], a: [] });
    const oct = monthSpan("2026-10");
    const decClose = monthSpan("2026-12").from + CM.SETTLE_MS;
    const book: CM.MarkBook = [
      { month: "2026-10", closedAt: monthSpan("2026-11").from + CM.SETTLE_MS, marks: marks(10) },
      /* November closed without it too (it was still not committed) */
      { month: "2026-11", closedAt: decClose, marks: marks(10) },
    ];
    expect(CM.markedAt(book, "h", 10, oct.from + 5)).toBe(oct.from + 5);
    expect(CM.markedAt(book, "h", 11, oct.from + 5)).toBe(decClose);
    /* a list: refund 5 was seen undone; 6 was not */
    expect(CM.markedAt(book, "u", 5, oct.from + 5)).toBe(oct.from + 5);
    expect(CM.markedAt(book, "u", 6, oct.from + 5)).toBe(decClose);
    expect(CM.markedAt([], "h", 99, 7)).toBe(7);
  });

  /* random stores and random timing around midnight and the closings */
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    it(`property, seed ${seed}: every change counted once across closed and open months; closed months never change`, () => {
      let s = seed * 7919;
      const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
      const months: MonthKey[] = ["2026-09", "2026-10", "2026-11"];
      const ends = months.map((m) => monthSpan(m).to);
      /* each month closes once settled, sometimes days later (no one opened the page) */
      const closeAt = ends.map((e) => e + CM.SETTLE_MS + (rnd() < 0.3 ? Math.floor(rnd() * 3) * 86_400_000 : 0) + Math.floor(rnd() * 600_000));
      const specs: Spec[] = [];
      const pending: Omit<Ev, "id">[] = [];
      const near = (e: number) => e + Math.floor((rnd() - 0.5) * 4 * 3_600_000);
      const START = t("2026-09-02");
      const STOP = t("2026-12-15");
      for (let n = 1; n <= 24; n++) {
        const hand = rnd() < 0.3;
        const pay: "cash" | "card" = hand || rnd() < 0.6 ? "cash" : "card";
        const created = Math.max(START, rnd() < 0.5 ? near(ends[Math.floor(rnd() * 3)]) : START + Math.floor(rnd() * 80 * 86_400_000));
        const price = 10 + Math.floor(rnd() * 40);
        /* now and then a commit late enough to miss a closing */
        const lag = () => (rnd() < 0.25 ? CM.SETTLE_MS + Math.floor(rnd() * 5 * 3_600_000) : Math.floor(rnd() * 2_000));
        const first = { at: hand ? created + Math.floor(rnd() * 3_600_000) : created };
        let commit = first.at + lag();
        specs.push({ id: n, pay, created, price, ...(hand ? { hand: true as const } : {}) });
        pending.push({ order: n, commit, row: { field: "status", from: null, to: hand ? "processing" : "pending", at: first.at } });
        let at = first.at;
        let status = hand ? "processing" : "pending";
        const path = hand ? ["delivered", "refunded"] : pay === "cash" ? ["delivered", "refunded", "delivered"] : ["paid", "delivered", "refunded"];
        for (const to of path) {
          if (rnd() < 0.3) break;
          at = rnd() < 0.5 ? Math.max(at + 1, near(ends[Math.floor(rnd() * 3)])) : at + 1 + Math.floor(rnd() * 20 * 86_400_000);
          if (at >= STOP) break;
          const row: HistoryRow = to === "paid" ? { field: "payment", from: "test", to: "paid", at } : { field: "status", from: status, to, at };
          if (to !== "paid") status = to;
          /* an order's own changes commit in order */
          commit = Math.max(commit + 1, at + lag());
          pending.push({ order: n, commit, row });
        }
      }
      /* ids in the order the rows became visible */
      const evs: Ev[] = pending.sort((a, b) => a.commit - b.commit).map((e, i) => ({ ...e, id: i + 1 }));
      const book: { month: MonthKey; closedAt: number; marks: CM.MonthMarks }[] = [];
      const closed = new Map<MonthKey, ClosedMonthData>();
      const saved = new Map<MonthKey, string>();
      months.forEach((m, i) => {
        const T = closeAt[i];
        vi.useFakeTimers();
        vi.setSystemTime(T);
        const d = closeMonth(m, { orders: readAt(specs, evs, T, book), products: TEA(), visits: null, carts: null, statement: null, rateBp: RATE, now: T }, { hashKey: hk });
        closed.set(m, d);
        saved.set(m, JSON.stringify(d));
        book.push({ month: m, closedAt: T, marks: marksAt(evs, T) });
      });
      const T = t("2026-12-20");
      vi.setSystemTime(T);
      const all = readAt(specs, evs, T, book);
      const open = { from: monthSpan("2026-12").from, to: T };
      const live = summaryFigures(all, TEA(), open, RATE);
      /* the same store with every change at the moment the book counts it, over the whole span at once */
      const whole = { from: monthSpan("2026-09").from, to: T };
      const want = summaryFigures(all, TEA(), whole, RATE);
      const sum = (k: (x: ClosedMonthData) => number) => months.reduce((n, m) => n + F(k(closed.get(m) as ClosedMonthData)), 0);
      expect(sum((x) => x.figures.sum.figures.net) + F(live.figures.net)).toBe(F(want.figures.net));
      expect(sum((x) => x.figures.sum.refunds.amount) + F(live.refunds.amount)).toBe(F(want.refunds.amount));
      expect(sum((x) => x.figures.sum.afterRefunds) + F(live.afterRefunds)).toBe(F(want.afterRefunds));
      expect(sum((x) => x.figures.sum.commission.fee) + F(live.commission.fee)).toBe(F(want.commission.fee));
      /* every order placed counted once (a card order still a test at a month's end is counted as it stood then, R21:
         placed = counted + test) */
      const placed = (o: { all: number; test: number }) => o.all + o.test;
      expect(months.reduce((n, m) => n + placed((closed.get(m) as ClosedMonthData).figures.o), 0) + placed(CM.pageFigures(all, TEA(), open, RATE, null).o)).toBe(placed(CM.pageFigures(all, TEA(), whole, RATE, null).o));
      /* the closed months as saved never changed */
      for (const m of months) expect(JSON.stringify(closed.get(m))).toBe(saved.get(m));
    });
  }
});
