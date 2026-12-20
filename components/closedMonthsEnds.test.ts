/* Closed months, a quarter's or a year's END (C3, C4; owner, 20 Dec 2026): what a quarter or a year reads at its end is
   its own end's, never a month's end added up or kept as it stood when that month closed:
   - C3: each row of its commission statement (State, Paid on it, Left to pay, Bastah's answer) as at the period's end,
     so the rows agree with the closing balance of the same file;
   - C4: its delivery ways and orders with no courier, the Order lines "Free delivery paid for" cell, and one Inventory
     row for a product deleted inside it.
   Each case is compared with the same period worked out whole at its end. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { SETTING_DEFAULTS } from "./diwan/platformSettings";
vi.mock("./merchantApi", () => ({ onServer: () => false, merchantCall: async () => null, signedInAs: () => null }));
vi.mock("../server/settings", () => ({ readSettings: async () => ({ commission: SETTING_DEFAULTS.commission }) }));
vi.mock("../server/db", () => ({ db: async () => ({ query: async () => ({ rows: [] }) }) }));

import { closeMonth, monthOf, monthSpan, pageFigures, periodFigures, periodFile, type ClosedMonthData, type MonthInput, type MonthKey } from "./closedMonths";
import { closeAll, col, hk, memoryStorage, order, PAY_HOURS, RATE, srcOf, t, TEA, type Mv } from "./closedMonthsFixtures";
import { buildFile, endColumns, formatFile, tourStatement, type ReportOrder } from "./reportColumns";
import { periodSpans, toFils, type Period } from "./storeNumbers";
import type { CommissionStatement, StatementPayment } from "./commissionStatement";
import { browserSource } from "./tourClosedMonths";
import { statementAsOf } from "../server/commissionStatement";
import type { HistoryOrderRow } from "../server/commission";

afterEach(() => vi.useRealTimers());

const Q3: Period = { kind: "quarter", year: 2026, quarter: 3 };
const Q4: Period = { kind: "quarter", year: 2026, quarter: 4 };
const Y26: Period = { kind: "year", year: 2026 };
const JUL_SEP: MonthKey[] = ["2026-07", "2026-08", "2026-09"];
const YEAR: MonthKey[] = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`);

/* a store order as it was known at T: placed by then, with its moves made by then */
const at =
  (id: number, pay: "cash" | "card", created: number, moves: Mv[], extra: Record<string, unknown> = {}, price = 30) =>
  (T: number): ReportOrder | null =>
    created < T ? order(id, pay, created, moves.filter((m) => m.at < T), extra, price) : null;
const known = (list: ((T: number) => ReportOrder | null)[]) => (T: number) => list.map((f) => f(T)).filter((o): o is ReportOrder => o !== null);
const sum = (w: Record<string, number>) => Object.values(w).reduce((a, b) => a + b, 0);

/* the months of a period closed on time; their live input (the open month's) is each month's own as the store stands at T */
const liveAt = (mk: (T: number) => ReportOrder[], T: number, products = TEA()) => (asked?: MonthKey): MonthInput => {
  /* (a source asked without a month: the open month's) */
  const m = asked ?? monthOf(T);
  return {
    orders: mk(T),
    products,
    visits: null,
    carts: [],
    statement: tourStatement(mk(T), RATE, PAY_HOURS, `${m}-01`, new Date(Math.min(monthSpan(m).to, T) - 1 + 3 * 3_600_000).toISOString().slice(0, 10), T),
    rateBp: RATE,
    now: T,
  };
};

/* ============================== C4: delivery ways and orders with no courier ============================== */

describe("C4: a quarter's or a year's delivery ways and orders with no courier are read at its own end", () => {
  /* ways and noCourier of the merged page equal those of the period worked out whole at its end, and the ways add up to
     the orders it counts (the base of the card's percentages) */
  async function check(p: Period, months: MonthKey[], mk: (T: number) => ReportOrder[], T: number) {
    const kept = closeAll(months, mk);
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const f = (await periodFigures(p, T, srcOf(kept, liveAt(mk, T)))).figures;
    const own = pageFigures(mk(T), TEA(), periodSpans(p, T).span, RATE, null, hk);
    expect({ ways: f.x.ways, noCourier: f.x.noCourier }).toEqual({ ways: own.x.ways, noCourier: own.x.noCourier });
    expect(sum(f.x.ways)).toBe(f.o.all);
    return f;
  }

  it("closed quarter: a cash order still open at July's end (delivered 4 Aug) and a card order still a test order then (paid 2 Aug)", async () => {
    const mk = known([
      at(401, "cash", t("2026-07-25"), [{ at: t("2026-08-04"), to: "delivered" }]),
      at(402, "card", t("2026-07-26"), [{ at: t("2026-08-02"), field: "payment", to: "paid" }, { at: t("2026-08-05"), to: "delivered" }]),
    ]);
    const f = await check(Q3, JUL_SEP, mk, t("2026-10-01", "02:00"));
    /* nothing is open at the quarter's end */
    expect(f.x.noCourier).toBe(0);
    expect(f.o.all).toBe(2);
  });

  it("closed quarter: a hand order with no way kept, open at July's end, and a Bastah Ship card order paid in August", async () => {
    const hand = (T: number): ReportOrder | null => {
      const o = at(1, "cash", t("2026-07-20"), [{ at: t("2026-08-05"), to: "delivered" }])(T);
      return o ? ({ ...o, channel: 0, store: undefined, payment: undefined, commissionBp: undefined, facts: undefined } as unknown as ReportOrder) : null;
    };
    const mk = known([hand, at(2, "card", t("2026-07-30"), [{ at: t("2026-08-02"), field: "payment", to: "paid" }, { at: t("2026-08-04"), to: "delivered" }], { shipBy: "dukkan" })]);
    await check(Q3, JUL_SEP, mk, t("2026-12-20"));
  });

  it("quarter still running: its end is now (Oct and Nov closed, December live)", async () => {
    const mk = known([
      at(411, "cash", t("2026-10-29"), [{ at: t("2026-11-03"), to: "delivered" }]),
      at(412, "card", t("2026-11-30"), [{ at: t("2026-12-02"), field: "payment", to: "paid" }]),
    ]);
    await check(Q4, ["2026-10", "2026-11"], mk, t("2026-12-20"));
  });

  it("closed year: a card order still a test order at June's end, paid and delivered in July", async () => {
    const mk = known([
      at(421, "card", t("2026-06-30"), [{ at: t("2026-07-02"), field: "payment", to: "paid" }, { at: t("2026-07-04"), to: "delivered" }]),
      at(422, "cash", t("2026-03-31"), [{ at: t("2026-04-02"), to: "delivered" }]),
    ]);
    await check(Y26, YEAR, mk, t("2027-01-15"));
  });
});

/* ============================== C4: Order lines "Free delivery paid for" ============================== */

describe("C4: the Order lines 'Free delivery paid for' cell of a quarter is read at its end", () => {
  const waived = (fee: number) => (o: ReportOrder | null): ReportOrder | null => (o ? ({ ...o, shipBy: "dukkan", facts: { ...((o as { facts?: object }).facts ?? {}), waived: { fee, exact: true } } } as unknown as ReportOrder) : null);
  const ids = ["number", "status", "freeDelivery"];

  it("the column is one of the end columns", () => {
    expect(endColumns(7)).toContain("freeDelivery");
  });

  async function q3Lines(mk: (T: number) => ReportOrder[]) {
    const T = t("2026-10-01", "02:00");
    const kept = closeAll(JUL_SEP, mk);
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const src = srcOf(kept, liveAt(mk, T));
    const merged = formatFile((await periodFile(Q3, 7, "en", T, src)).file, ids).rows;
    const own = buildFile(7, ids, Q3, { lang: "en", orders: mk(T), products: TEA(), visits: null, carts: [], statement: null, rateBp: RATE, now: new Date(T) }).rows;
    const sales = (await periodFile(Q3, 0, "en", T, src)).file;
    const sumFree = (await periodFigures(Q3, T, src)).figures.sum.freeDelivery;
    return { merged, own, salesFree: sales.total?.[sales.ids.indexOf("freeDelivery")], sumFree, lines: (await periodFile(Q3, 7, "en", T, src)).file };
  }

  it("placed 29 Jul with 1.750 free delivery, delivered 3 Aug: the quarter's cell is 1.750, as its Sales file", async () => {
    const mk = (T: number) => [waived(1.75)(at(501, "cash", t("2026-07-29"), [{ at: t("2026-08-03"), to: "delivered" }])(T))].filter((o): o is ReportOrder => o !== null);
    const r = await q3Lines(mk);
    expect(r.merged).toEqual(r.own);
    expect(col(r.lines, "freeDelivery")).toEqual([1.75]);
    expect(r.salesFree).toBe(1.75);
  });

  it("a card sale on 29 Jul with 3.000 free delivery, cancelled 2 Aug: no cell, as the quarter's own file and its Summary (0)", async () => {
    const mk = (T: number) => [waived(3)(at(7, "card", t("2026-07-28"), [{ at: t("2026-07-29"), field: "payment", to: "paid" }, { at: t("2026-08-02"), to: "cancelled" }], {}, 20)(T))].filter((o): o is ReportOrder => o !== null);
    const r = await q3Lines(mk);
    expect(r.sumFree).toBe(0);
    expect(r.merged).toEqual(r.own);
    expect(col(r.lines, "freeDelivery")).toEqual([null]);
  });
});

/* ============================== C4: Inventory, a product deleted inside the period ============================== */

describe("C4: Inventory keys a product by its id through deletion: one row", () => {
  const sold = known([at(601, "cash", t("2026-07-10"), [{ at: t("2026-07-11"), to: "delivered" }]), at(602, "cash", t("2026-08-10"), [{ at: t("2026-08-11"), to: "delivered" }])]);
  const tea = (T: number) => TEA(40, T > t("2026-08-20") ? t("2026-08-20") : undefined);
  const rows = (f: { ids: string[]; cells: (string | number | null)[][] }) => f.cells.map((r) => [r[f.ids.indexOf("product")], r[f.ids.indexOf("units")]]);

  it("Tea sold 1 in July and 1 in August, deleted 20 Aug: the quarter has one Tea row of 2", async () => {
    const T = t("2026-10-01", "02:00");
    const kept = closeAll(JUL_SEP, sold, tea);
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const f = (await periodFile(Q3, 6, "en", T, srcOf(kept, liveAt(sold, T, tea(T))))).file;
    expect(rows(f)).toEqual([["Tea", 2]]);
  });

  it("the same in the year (deleted Tea, months closed before and after the deletion)", async () => {
    const T = t("2027-01-15");
    const kept = closeAll(YEAR, sold, tea);
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const f = (await periodFile(Y26, 6, "en", T, srcOf(kept, liveAt(sold, T, tea(T))))).file;
    expect(rows(f)).toEqual([["Tea", 2]]);
  });
});

/* ============================== C3: the statement's rows at the period's end ============================== */

const SIDS = ["number", "state", "covered", "left", "answer"];
/* each row's end values in a built statement, and the bottom's closing balance (fils) */
function stmt(f: Parameters<typeof formatFile>[0]) {
  const rows = formatFile(f, SIDS).rows.slice(1);
  const L = f.ids.indexOf("left");
  const closing = f.bottom.find((l) => l[0].startsWith("Closing balance"));
  const opening = f.bottom.find((l) => l[0].startsWith("Opening balance"));
  return { rows, leftFils: f.cells.reduce((n, r) => n + toFils(Number(r[L] ?? 0)), 0), closingFils: toFils(Number(closing?.[1])), openingFils: toFils(Number(opening?.[1])) };
}
/* the same period's own statement, whole, as a file */
const ownStmt = (p: Period, s: CommissionStatement, T: number) => buildFile(8, SIDS, p, { lang: "en", orders: [], products: [], visits: null, carts: [], statement: s, rateBp: RATE, now: new Date(T) }).rows.slice(1);

describe("C3: a quarter's or a year's commission statement rows stand as at the period's end", () => {
  /* tour commission (2.5 %, paid when due after 72 h): orders delivered near a month's end are due (paid) the next month */
  const nearEnds = known([
    at(701, "cash", t("2026-07-30"), [{ at: t("2026-07-31", "10:00"), to: "delivered" }]),
    at(702, "cash", t("2026-08-30"), [{ at: t("2026-08-31", "22:00"), to: "delivered" }], {}, 40),
    /* due 3 Oct: still due at the quarter's end */
    at(703, "cash", t("2026-09-29"), [{ at: t("2026-09-30", "20:00"), to: "delivered" }], {}, 50),
    at(704, "cash", t("2026-08-10"), [{ at: t("2026-08-11"), to: "delivered" }], {}, 20),
  ]);

  it("closed as the server and the tour close (the quarter's own statement kept when September closes): rows = the quarter's own, left adds to the closing", async () => {
    const T = t("2026-10-01", "02:00");
    const kept = closeAll(JUL_SEP, nearEnds, undefined, (m, at2, orders) => (m === "2026-09" ? { endStatements: { quarter: tourStatement(orders, RATE, PAY_HOURS, "2026-07-01", "2026-09-30", at2), year: null } } : {}));
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const f = (await periodFile(Q3, 8, "en", T, srcOf(kept, liveAt(nearEnds, T)))).file;
    const s = stmt(f);
    const own = tourStatement(nearEnds(T), RATE, PAY_HOURS, "2026-07-01", "2026-09-30", T);
    expect(s.rows).toEqual(ownStmt(Q3, own, T));
    /* #701 delivered 31 Jul, paid 3 Aug: Paid 0.75, nothing left (July kept it Due) */
    expect(s.rows.find((r) => r[0] === "#701")).toEqual(["#701", "Paid", "0.75", "0.00", ""]);
    expect(s.rows.find((r) => r[0] === "#703")?.[1]).toBe("Due");
    expect(s.leftFils).toBe(s.closingFils - s.openingFils);
  });

  it("months saved before their end kept the statement: the rows come from the period's own statement (MonthSource.endStatement)", async () => {
    const T = t("2026-12-20");
    const kept = closeAll(JUL_SEP, nearEnds);
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const own = tourStatement(nearEnds(T), RATE, PAY_HOURS, "2026-07-01", "2026-09-30", T);
    const f = (await periodFile(Q3, 8, "en", T, srcOf(kept, liveAt(nearEnds, T), async (p) => (p.kind === "quarter" && p.quarter === 3 ? own : null)))).file;
    const s = stmt(f);
    expect(s.rows).toEqual(ownStmt(Q3, own, T));
    expect(s.leftFils).toBe(s.closingFils - s.openingFils);
  });

  it("tour (browserSource): Q3 viewed on 20 Dec, its months closed in the browser", async () => {
    memoryStorage();
    const T = t("2026-12-20");
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const orders = nearEnds(T);
    const f = (await periodFile(Q3, 8, "en", T, browserSource({ orders, products: TEA(), visits: null, now: T, tour: true }))).file;
    const s = stmt(f);
    expect(s.rows).toEqual(ownStmt(Q3, tourStatement(orders, RATE, PAY_HOURS, "2026-07-01", "2026-09-30", T), T));
    expect(s.leftFils).toBe(s.closingFils - s.openingFils);
  });

  it("tour: a quarter still running reads its rows now (an order delivered 30 Nov, paid 3 Dec)", async () => {
    memoryStorage();
    const T = t("2026-12-20");
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const orders = known([at(711, "cash", t("2026-11-29"), [{ at: t("2026-11-30", "20:00"), to: "delivered" }]), at(712, "cash", t("2026-10-30"), [{ at: t("2026-10-31", "21:00"), to: "delivered" }], {}, 60)])(T);
    const f = (await periodFile(Q4, 8, "en", T, browserSource({ orders, products: TEA(), visits: null, now: T, tour: true }))).file;
    const s = stmt(f);
    expect(s.rows).toEqual(ownStmt(Q4, tourStatement(orders, RATE, PAY_HOURS, "2026-10-01", "2026-12-20", T), T));
    expect(s.rows.map((r) => r[1])).toEqual(["Paid", "Paid"]);
    expect(s.leftFils).toBe(s.closingFils - s.openingFils);
  });

  it("tour: the year 2026 (an order delivered at March's end, paid in April)", async () => {
    memoryStorage();
    const T = t("2027-01-15");
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const orders = known([at(721, "cash", t("2026-03-30"), [{ at: t("2026-03-31", "21:00"), to: "delivered" }]), at(722, "cash", t("2026-12-30"), [{ at: t("2026-12-31", "10:00"), to: "delivered" }], {}, 40)])(T);
    const f = (await periodFile(Y26, 8, "en", T, browserSource({ orders, products: TEA(), visits: null, now: T, tour: true }))).file;
    const s = stmt(f);
    expect(s.rows).toEqual(ownStmt(Y26, tourStatement(orders, RATE, PAY_HOURS, "2026-01-01", "2026-12-31", T), T));
    expect(s.rows.find((r) => r[0] === "#721")?.[1]).toBe("Paid");
    expect(s.rows.find((r) => r[0] === "#722")?.[1]).toBe("Due");
    expect(s.leftFils).toBe(s.closingFils - s.openingFils);
  });

  /* the server's statement (server/commissionStatement.ts statementAsOf): each month closed from its own days, chained on
     the last closing, and closing December also reads the quarter's own statement at its end (server/closedMonths.ts
     monthInput: endStatements) */
  describe("server-shaped months (statementAsOf)", () => {
    const S = { ...SETTING_DEFAULTS.commission, rateBp: 250, payHours: 72, graceDays: 7 };
    const row = (id: string, n: number, sub: number, day: string): HistoryOrderRow => ({
      id, number: n, status: "delivered", pay: "cash", payment: "paid", subtotal: sub, discount: 0, total: sub, bp: 250, hours: 72, grace: 7,
      placed: t(day) - 3_600_000, delivered: t(day), owes: [{ at: t(day), on: true }], history: [],
    } as unknown as HistoryOrderRow);
    const MONTHS = [["2026-10", "2026-10-01", "2026-10-31"], ["2026-11", "2026-11-01", "2026-11-30"], ["2026-12", "2026-12-01", "2026-12-31"]] as const;

    function closeQ4(rows: HistoryOrderRow[], pays: StatementPayment[], obj: Record<string, unknown>[]) {
      const out = new Map<MonthKey, ClosedMonthData>();
      let prev: ClosedMonthData | null = null;
      for (const [m, from, to] of MONTHS) {
        const closeAt = monthSpan(m).to + 31 * 60_000;
        const s = statementAsOf(rows, S, pays, obj as never, from, to, closeAt);
        const endStatements = m === "2026-12" ? { endStatements: { quarter: statementAsOf(rows, S, pays, obj as never, "2026-10-01", "2026-12-31", closeAt), year: null } } : {};
        const d = closeMonth(m, { orders: [], products: [], visits: null, carts: null, rateBp: 250, statement: s, now: closeAt, ...endStatements }, { hashKey: hk, openingFils: prev?.statement ? toFils(prev.statement.closing) : null });
        out.set(m, JSON.parse(JSON.stringify(d)));
        prev = d;
      }
      return out;
    }
    const noLive = (): MonthInput => {
      throw new Error("every month is closed");
    };

    it("an October order paid on 5 Nov: the Q4 row is Paid 2.50, nothing left, as the closing (0.00)", async () => {
      const rows = [row("1", 1001, 100, "2026-10-20")];
      const pays: StatementPayment[] = [{ day: "2026-11-05", at: t("2026-11-05"), amount: 2.5, method: "cliq", reference: "x" }];
      const NOW = t("2027-01-15");
      const f = (await periodFile(Q4, 8, "en", NOW, srcOf(closeQ4(rows, pays, []), noLive))).file;
      const s = stmt(f);
      expect(s.rows).toEqual(ownStmt(Q4, statementAsOf(rows, S, pays, [], "2026-10-01", "2026-12-31", NOW), NOW));
      expect(s.rows[0].slice(0, 4)).toEqual(["#1001", "Paid", "2.50", "0.00"]);
      expect(s.closingFils).toBe(0);
      expect(s.leftFils).toBe(s.closingFils - s.openingFils);
    });

    it("an objection raised 25 Oct and waived 10 Nov: the Q4 row shows the answer and nothing left, as the closing", async () => {
      const rows = [row("1", 1001, 100, "2026-10-20")];
      const obj = [{ order_id: "1", covered: 0, decision: "waive", fee: 0, status: "answered", created_at: new Date(t("2026-10-25")), reviewed_at: new Date(t("2026-11-10")), objection_id: 7, reason: "returned", corrected: null }];
      const NOW = t("2027-01-15");
      const f = (await periodFile(Q4, 8, "en", NOW, srcOf(closeQ4(rows, [], obj), noLive))).file;
      const s = stmt(f);
      const own = ownStmt(Q4, statementAsOf(rows, S, [], obj as never, "2026-10-01", "2026-12-31", NOW), NOW);
      expect(s.rows).toEqual(own);
      expect(s.rows[0][3]).toBe("0.00");
      expect(s.rows[0][4]).not.toBe("Under review");
      expect(s.closingFils).toBe(0);
    });
  });
});
