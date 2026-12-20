/* The Wallet, its commission statement and its objection page, round 4 (owner's rule R36, 20 Dec 2026). Each case
   failed before the fix.
   - F9: an objection's paused time belongs only to its own stint of owing: a stint that begins after a refund undone or a
     move back to Delivered gets a fresh time to pay (R24) with no pause carried from an objection on an earlier stint.
   - F10: the objection page's tape and its 8-week chart date each order by when it began to owe, as the Wallet's period
     commission and the statement do (a CliQ order marked paid after delivery, an order delivered again).
   - F11: the statement row of an order owing again shows the day it was delivered again, and is sorted by it.
   - F12: the objection page's "Commission of sales" is the shared integer percent (storeNumbers ratePercent). */
import { afterEach, describe, expect, it, vi } from "vitest";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const t = (day: string, hm = "10:00") => new Date(`${day}T${hm}:00+03:00`).getTime();
const iso = (n: number | null | undefined) => (n == null ? null : new Date(n).toISOString());

/* a fake database for the objection page, the statement and the Wallet */
type Db = { orders: Record<string, unknown>[]; hist: Record<string, unknown>[]; pays: Record<string, unknown>[] };
const data: Db = { orders: [], hist: [], pays: [] };
const query = async (sql: string, params?: unknown[]) => {
  if (sql.includes("FROM shop_commission")) return { rows: [] };
  if (sql.includes("FROM order_status_history")) {
    const ids = Array.isArray(params?.[1]) ? (params[1] as string[]).map(String) : null;
    return { rows: data.hist.filter((h) => !ids || ids.includes(String(h.store_order_id))) };
  }
  if (sql.includes("FROM store_orders o") && sql.includes("o.status <> 'cancelled'"))
    return { rows: data.orders.filter((o) => o.status !== "cancelled" && !((o.payment_method === "card" || o.payment_method === "cliq") && o.payment_status !== "paid")).map((o) => ({ ...o, delivered: o.status === "delivered" ? o.delivered : null })) };
  if (sql.includes("FROM store_orders o") && sql.includes("count(*)")) return { rows: [{ n: 0 }] };
  if (sql.includes("FROM store_orders o")) return { rows: data.orders };
  if (sql.includes("FROM shops")) return { rows: [{ name: "S", store_number: 1 }] };
  if (sql.includes("COALESCE(sum(amount), 0)")) return { rows: [{ paid: data.pays.reduce((n, p) => n + Number(p.amount), 0) }] };
  if (sql.includes("FROM payments p")) return { rows: data.pays };
  return { rows: [] };
};
vi.mock("@/server/db", () => ({ db: async () => ({ query }) }));
vi.mock("@/server/settings", () => ({
  readSettings: async () => ({
    commission: { ...SETTING_DEFAULTS.commission, rateBp: 250, payHours: 72, graceDays: 7 },
    commission_payee: {},
    payment_methods: { cod: { on: true }, cliq: { on: true }, card: { on: true } },
    commission_objection: { on: true, reviewDays: 7 },
  }),
}));
vi.mock("@/server/storeNumber", () => ({ giveStoreNumber: async () => 1, storeNumberText: () => "1" }));

import { heldFrom, ledger, owingFromOf, stateOf, walletOf, type HistoryOrderRow, type OrderRow, type Q } from "@/server/commission";
import { commissionStatementOf, statementAsOf } from "@/server/commissionStatement";
import { objectionData } from "@/server/objections";
import { owesMoves, type HistoryRow } from "@/components/orderHistory";
import { salesPercent } from "@/components/WalletObjection";

const S = { ...SETTING_DEFAULTS.commission, rateBp: 250, payHours: 72, graceDays: 7 };
const at = (when: number) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(when));
};
afterEach(() => {
  vi.useRealTimers();
  data.orders = [];
  data.hist = [];
  data.pays = [];
});

/* cash #1001, 100.000 at 2.5% = 2.500, 72 h to pay, 7 grace days: placed 30 Sep, delivered 1 Oct 10:00, then `moves` */
function cash1001(moves: [from: string, to: string, at: number][], now: number): HistoryOrderRow {
  const history = ([
    { field: "status", from: null, to: "pending", at: t("2026-09-30") },
    { field: "status", from: "pending", to: "delivered", at: t("2026-10-01") },
    ...moves.map(([from, to, a]) => ({ field: "status", from, to, at: a })),
  ] as HistoryRow[]).filter((h) => h.at < now);
  const last = history[history.length - 1].to;
  const base: OrderRow = {
    id: "1", number: 1001, status: last, pay: "cash", payment: "paid", subtotal: 100, discount: 0, total: 100,
    bp: 250, hours: 72, grace: 7, placed: t("2026-09-30"), delivered: t("2026-10-01"),
  };
  const owes = owesMoves({ pay: "cash", status: last as never, payment: "paid", created: base.placed }, history);
  return { ...base, owes, history, owingFrom: owingFromOf(base, owes) };
}
const objection = (raised: number, answered: number, decision: "keep" | "correct" = "keep", fee: string | null = null) => ({
  order_id: "1", covered: "0.000", decision, fee, status: "answered", created_at: iso(raised), reviewed_at: iso(answered),
  objection_id: "7", reason: "other", corrected: fee,
});

describe("F9: an objection's pause stays in its own stint of owing", () => {
  const NOW = t("2026-12-01", "12:00");
  const AGAIN = [["delivered", "refunded"], ["refunded", "delivered"]] as const;
  for (const [name, refund, raised, answered] of [
    ["raised 2 Oct, kept 30 Oct, refunded 31 Oct, delivered again 20 Nov", t("2026-10-31"), t("2026-10-02"), t("2026-10-30")],
    ["raised 2 Oct, kept 22 Oct, refunded 23 Oct, delivered again 20 Nov", t("2026-10-23"), t("2026-10-02"), t("2026-10-22")],
    ["raised 2 Oct, refunded 23 Oct while open, kept 1 Nov while refunded, delivered again 20 Nov", t("2026-10-23"), t("2026-10-02"), t("2026-11-01")],
  ] as const)
    it(name, () => {
      const o = cash1001([[AGAIN[0][0], AGAIN[0][1], refund], [AGAIN[1][0], AGAIN[1][1], t("2026-11-20")]], NOW);
      const rows = [objection(raised, answered)];
      expect(iso(o.owingFrom)).toBe(iso(t("2026-11-20")));
      /* the Wallet: due 23 Nov 10:00 (72 h after 20 Nov 10:00), late and past its grace (30 Nov 10:00), no Pay by */
      const l = ledger([o], S, 0, NOW, heldFrom(rows));
      const x = l.owed[0];
      expect({ dueAt: iso(x.dueAt), late: l.late, pastGrace: l.pastGrace, nextPayBy: l.nextPayBy, state: stateOf(o, x, S, NOW).state }).toEqual({
        dueAt: iso(t("2026-11-23")), late: 2.5, pastGrace: 2.5, nextPayBy: null, state: "late",
      });
      /* the November statement: the same due time and state */
      const nov = statementAsOf([o], S, [], rows, "2026-11-01", "2026-11-30", NOW);
      expect(nov.orders.map((r) => [r.n, iso(r.dueAt), r.state])).toEqual([[1001, iso(t("2026-11-23")), "late"]]);
    });

  it("an objection raised in the first stint and answered in the second pauses the second only from its start", () => {
    /* raised 2 Oct, refunded 10 Oct, delivered again 20 Nov 10:00, kept 25 Nov 10:00: 5 days of the new stint */
    const o = cash1001([["delivered", "refunded", t("2026-10-10")], ["refunded", "delivered", t("2026-11-20")]], NOW);
    const rows = [objection(t("2026-10-02"), t("2026-11-25"))];
    const l = ledger([o], S, 0, NOW, heldFrom(rows));
    expect({ dueAt: iso(l.owed[0].dueAt), late: l.late, pastGrace: l.pastGrace, nextPayBy: iso(l.nextPayBy) }).toEqual({
      dueAt: iso(t("2026-11-28")), late: 2.5, pastGrace: 0, nextPayBy: iso(t("2026-12-05")),
    });
    const nov = statementAsOf([o], S, [], rows, "2026-11-01", "2026-11-30", NOW);
    expect(nov.orders.map((r) => [iso(r.dueAt), r.state])).toEqual([[iso(t("2026-11-28")), "late"]]);
  });

  it("a later stint that ended in the period: the statement's row carries no pause from the earlier stint", () => {
    /* corrected to 1.000 on 30 Oct (raised 2 Oct), refunded 31 Oct, delivered again 20 Nov, refunded again 25 Nov */
    const o = cash1001([["delivered", "refunded", t("2026-10-31")], ["refunded", "delivered", t("2026-11-20")], ["delivered", "refunded", t("2026-11-25")]], NOW);
    const nov = statementAsOf([o], S, [], [objection(t("2026-10-02"), t("2026-10-30"), "correct", "1.000")], "2026-11-01", "2026-11-30", NOW);
    expect(nov.orders.map((r) => [iso(r.dueAt), r.state])).toEqual([[iso(t("2026-11-23")), "back"]]);
  });

  it("the same objection with no refund still pauses its own stint (28 days)", () => {
    const o = cash1001([], NOW);
    const l = ledger([o], S, 0, NOW, heldFrom([objection(t("2026-10-02"), t("2026-10-30"))]));
    expect(iso(l.owed[0].dueAt)).toBe(iso(t("2026-10-04") + 28 * DAY));
  });
});

describe("F11: the statement row of an order owing again shows when it was delivered again", () => {
  it("cash #1001 delivered 1 Oct, refunded 31 Oct, delivered again 20 Nov: November says 20 Nov, October 1 Oct", () => {
    const NOW = t("2026-12-01", "12:00");
    const o = cash1001([["delivered", "refunded", t("2026-10-31")], ["refunded", "delivered", t("2026-11-20")]], NOW);
    const nov = statementAsOf([o], S, [], [], "2026-11-01", "2026-11-30", NOW);
    const oct = statementAsOf([o], S, [], [], "2026-10-01", "2026-10-31", NOW);
    expect(nov.orders.map((r) => [r.n, iso(r.delivered), iso(r.dueAt), r.state])).toEqual([[1001, iso(t("2026-11-20")), iso(t("2026-11-23")), "late"]]);
    expect(oct.orders.map((r) => [r.n, iso(r.delivered), r.state])).toEqual([[1001, iso(t("2026-10-01")), "back"]]);
  });

  it("rows sort by that date: an order delivered again on 20 Nov comes after one first delivered on 10 Nov", () => {
    const NOW = t("2026-12-01", "12:00");
    const again = cash1001([["delivered", "refunded", t("2026-10-31")], ["refunded", "delivered", t("2026-11-20")]], NOW);
    const hist: HistoryRow[] = [
      { field: "status", from: null, to: "pending", at: t("2026-11-09") },
      { field: "status", from: "pending", to: "delivered", at: t("2026-11-10") },
    ];
    const b: OrderRow = { ...again, id: "2", number: 1000, status: "delivered", placed: t("2026-11-09"), delivered: t("2026-11-10"), owingFrom: undefined };
    const owes = owesMoves({ pay: "cash", status: "delivered", payment: "paid", created: b.placed }, hist);
    const other: HistoryOrderRow = { ...b, owes, history: hist, owingFrom: owingFromOf(b, owes) };
    const nov = statementAsOf([again, other], S, [], [], "2026-11-01", "2026-11-30", NOW);
    expect(nov.orders.map((r) => r.n)).toEqual([1000, 1001]);
  });

  it("a CliQ order marked paid after delivery keeps its real delivery date", () => {
    const NOW = t("2026-12-10", "12:00");
    const hist: HistoryRow[] = [
      { field: "status", from: null, to: "pending", at: t("2026-11-29", "12:00") },
      { field: "status", from: "pending", to: "delivered", at: t("2026-11-30", "12:00") },
      { field: "payment", from: "unpaid", to: "paid", at: t("2026-12-02", "12:00") },
    ];
    const b: OrderRow = { id: "2", number: 1002, status: "delivered", pay: "cliq", payment: "paid", subtotal: 40, discount: 0, total: 40, bp: 250, hours: 72, grace: 7, placed: t("2026-11-29", "12:00"), delivered: t("2026-11-30", "12:00") };
    const owes = owesMoves({ pay: "cliq", status: "delivered", payment: "paid", created: b.placed }, hist);
    const o: HistoryOrderRow = { ...b, owes, history: hist, owingFrom: owingFromOf(b, owes) };
    const dec = statementAsOf([o], S, [], [], "2026-12-01", "2026-12-31", NOW);
    expect(dec.orders.map((r) => [r.n, iso(r.delivered)])).toEqual([[1002, iso(t("2026-11-30", "12:00"))]]);
  });
});

/* ---------- F10: the objection page over the fake database ---------- */
const orderRow = (o: Record<string, unknown>) => ({ discount: "0.000", commission_bp: 250, commission_hours: 72, commission_grace_days: 7, status: "delivered", payment_status: "paid", ...o });
const histRows = (id: string, list: [field: "status" | "payment", from: string | null, to: string, at: number][]) =>
  list.map(([field, from, to, a]) => ({ store_order_id: id, field, from_value: from, to_value: to, changed_at: iso(a) }));
const pay = (id: string, when: number, amount: string) => ({ id, paid_on: new Date(when + 3 * HOUR).toISOString().slice(0, 10), amount, method: "bank", reference: "", purpose: "commission", created_at: iso(when) });

async function pages(from: string, to: string) {
  const ob = await objectionData("9", from, to);
  const st = await commissionStatementOf("9", from, to, { query } as Q);
  const wal = await walletOf("9", from, to);
  return {
    tape: ob.tape.map((x) => [x.n, iso(x.at), x.state]),
    stmt: st.orders.map((r) => [r.n, iso(r.delivered), r.state]),
    commission: wal.period.commission,
    weeks: ob.stats.weeks,
  };
}

describe("F10: the objection page dates orders by when they began to owe", () => {
  it("(a) CliQ #1002 delivered 30 Nov, payment marked received 2 Dec, 1.000 recorded 3 Dec: a December order", async () => {
    data.orders = [orderRow({ id: "2", number: 1002, payment_method: "cliq", subtotal: "40.000", total: "40.000", created_at: iso(t("2026-11-29", "12:00")), delivered: iso(t("2026-11-30", "12:00")) })];
    data.hist = histRows("2", [["status", null, "pending", t("2026-11-29", "12:00")], ["status", "pending", "delivered", t("2026-11-30", "12:00")], ["payment", "unpaid", "paid", t("2026-12-02", "12:00")]]);
    data.pays = [pay("p1", t("2026-12-03", "12:00"), "1.000")];
    at(t("2026-12-10", "12:00"));
    const nov = await pages("2026-11-01", "2026-11-30");
    const dec = await pages("2026-12-01", "2026-12-31");
    expect(nov).toMatchObject({ tape: [], stmt: [], commission: 0 });
    /* the tape's date is the order's delivery, as the statement's row writes it */
    expect(dec).toMatchObject({ tape: [[1002, iso(t("2026-11-30", "12:00")), "paid"]], stmt: [[1002, iso(t("2026-11-30", "12:00")), "paid"]], commission: 1 });
    /* the chart: in the week it began to owe (2 Dec, 1 week before 10 Dec) */
    expect(dec.weeks).toEqual([0, 0, 0, 0, 0, 0, 1, 0]);
  });

  it("(b) cash #1001 delivered 1 Oct, refunded 2 Oct, delivered again 20 Nov, 2.500 paid 21 Nov: a November order", async () => {
    data.orders = [orderRow({ id: "1", number: 1001, payment_method: "cash", subtotal: "100.000", total: "100.000", created_at: iso(t("2026-09-30")), delivered: iso(t("2026-10-01")) })];
    data.hist = histRows("1", [
      ["status", null, "pending", t("2026-09-30")],
      ["status", "pending", "delivered", t("2026-10-01")],
      ["status", "delivered", "refunded", t("2026-10-02")],
      ["status", "refunded", "delivered", t("2026-11-20")],
    ]);
    data.pays = [pay("p1", t("2026-11-21"), "2.500")];
    at(t("2026-12-10", "12:00"));
    const oct = await pages("2026-10-01", "2026-10-31");
    const nov = await pages("2026-11-01", "2026-11-30");
    expect(oct).toMatchObject({ tape: [], stmt: [[1001, iso(t("2026-10-01")), "back"]], commission: 0 });
    expect(nov).toMatchObject({ tape: [[1001, iso(t("2026-11-20")), "paid"]], stmt: [[1001, iso(t("2026-11-20")), "paid"]], commission: 2.5 });
    /* the chart: 20 Nov is 2 weeks and some days before 10 Dec (never 1 Oct, 10 weeks back) */
    expect(nov.weeks).toEqual([0, 0, 0, 0, 0, 2.5, 0, 0]);
  });
});

describe("F12: Commission of sales uses the shared integer percent", () => {
  it("base 0.400 at fee 0.007 (1.75%) is 1.8%, never 1.7%", () => {
    expect(salesPercent(0.007, 0.4)).toBe("1.8%");
    expect(salesPercent(0.014, 0.8)).toBe("1.8%");
    expect(salesPercent(0.063, 3.6)).toBe("1.8%");
    expect(salesPercent(2.5, 100)).toBe("2.5%");
    expect(salesPercent(0, 0)).toBe("—");
  });
});
