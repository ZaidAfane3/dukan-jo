/* The commission statement, round 2 (owner's rules R15, R16, R18, 19 Dec 2026). Each case failed before the fix.
   - R15: a payment counts on the day Bastah RECORDED (confirmed) it, never by an earlier "paid on" day written later; its
     paid-on day is shown as information. A corrected payment is a reversal of the old amount and a new entry on the day
     of the correction, so a closed statement made again later gives the same numbers.
   - R18: a refund followed in the same period by Bastah's answer to an objection is "commission back" first, and the
     answer only for what is left (each move at the commission as it stood at that move's own time).
   - R16: a card / CliQ order marked paid after delivery is due counting from when it began to owe (the paid moment),
     never from a delivery day already in the past. */
import { describe, expect, it, vi } from "vitest";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";

vi.mock("./settings", () => ({ readSettings: async () => ({ commission: SETTING_DEFAULTS.commission }) }));
vi.mock("./db", () => ({ db: async () => ({ query: async () => ({ rows: [] }) }) }));

import { commissionStatementOf, statementAsOf } from "./commissionStatement";
import { ledger, stateOf, type HistoryOrderRow, type OrderRow, type Q } from "./commission";
import { merchantRow } from "./storeOrders";
import { cleanStatement, paymentEntries, toFils, type StatementPayment } from "@/components/commissionStatement";
import { commissionMoves, commissionOf } from "@/components/commission";
import { commissionIn } from "@/components/sectionNumbers";
import { serverRows } from "@/components/useStoreOrders";
import { factsOf, type HistoryRow } from "@/components/orderHistory";
import type { OrderFacts } from "@/components/orderFacts";
import { buildFile, type FileInput } from "@/components/reportColumns";

const S = { ...SETTING_DEFAULTS.commission, rateBp: 250, payHours: 72, graceDays: 7 };
const t = (day: string, hm = "12:00") => new Date(`${day}T${hm}:00+03:00`).getTime();
const iso = (ms: number) => new Date(ms).toISOString();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/* 100.000 at 2.5% = 2.500, cash, delivered 10 Nov */
const order = (o: Partial<HistoryOrderRow> = {}): HistoryOrderRow => ({
  id: "1", number: 1001, status: "delivered", pay: "cash", payment: "paid", subtotal: 100, discount: 0, total: 100, bp: 250, hours: 72, grace: 7,
  placed: t("2026-11-09"), delivered: t("2026-11-10"), owes: [{ at: t("2026-11-10"), on: true }], history: [], ...o,
});
const v = (amount: number, paidOn: string, commission = true) => ({ amount, method: "cliq" as const, reference: "TX", paidOn, commission });

describe("R15: a payment counts on the day Bastah recorded it", () => {
  it("confirmed on 2 Dec with paid-on 28 Nov: November stays as issued, December shows it with its paid-on day", () => {
    const o = order();
    const issued = statementAsOf([o], S, [], [], "2026-11-01", "2026-11-30", t("2026-12-01", "09:00"));
    const pays = paymentEntries([{ id: "5", recorded: t("2026-12-02", "10:00"), ...v(2.5, "2026-11-28") }], []);
    const remade = statementAsOf([o], S, pays, [], "2026-11-01", "2026-11-30", t("2026-12-19"));
    expect(toFils(issued.closing)).toBe(2500);
    expect([toFils(remade.closing), toFils(remade.paid), remade.payments.length]).toEqual([2500, 0, 0]);
    const dec = statementAsOf([o], S, pays, [], "2026-12-01", "2026-12-31", t("2027-01-02"));
    expect([toFils(dec.opening), toFils(dec.paid), toFils(dec.closing)]).toEqual([2500, 2500, 0]);
    expect(dec.payments).toEqual([expect.objectContaining({ day: "2026-12-02", paidOn: "2026-11-28", amount: 2.5, entry: "paid" })]);
    expect(cleanStatement(JSON.parse(JSON.stringify(dec)))).toEqual(dec);
  });

  it("a payment recorded later the same day it counts from that moment, not from the day's start", () => {
    const pays = paymentEntries([{ id: "5", recorded: t("2026-12-05", "15:00"), ...v(1, "2026-12-05") }], []);
    const before = statementAsOf([order()], S, pays, [], "2026-12-01", "2026-12-05", t("2026-12-05", "14:00"));
    const after = statementAsOf([order()], S, pays, [], "2026-12-01", "2026-12-05", t("2026-12-05", "16:00"));
    expect(toFils(before.paid)).toBe(0);
    expect(toFils(after.paid)).toBe(1000);
  });

  it("a corrected payment: the old amount reversed and the new one entered on the day of the correction; November never changes", () => {
    const o = order();
    const rec = { id: "5", recorded: t("2026-11-20"), ...v(2.5, "2026-11-20") };
    /* recorded 2.000 on 20 Nov, corrected to 2.500 (and its paid-on day to 19 Nov) on 5 Dec */
    const edit = { payment: "5", at: t("2026-12-05"), before: v(2, "2026-11-20"), after: v(2.5, "2026-11-19") };
    const beforeEdit = paymentEntries([{ ...rec, ...v(2, "2026-11-20") }], []);
    const afterEdit = paymentEntries([rec], [edit]);
    expect(afterEdit.map((p) => [p.day, p.paidOn, p.amount, p.entry])).toEqual([
      ["2026-11-20", "2026-11-20", 2, "paid"],
      ["2026-12-05", "2026-11-20", -2, "reversed"],
      ["2026-12-05", "2026-11-19", 2.5, "corrected"],
    ]);
    const novIssued = statementAsOf([o], S, beforeEdit, [], "2026-11-01", "2026-11-30", t("2026-12-01"));
    const novRemade = statementAsOf([o], S, afterEdit, [], "2026-11-01", "2026-11-30", t("2026-12-19"));
    expect(novRemade).toEqual({ ...novIssued, asOf: novRemade.asOf });
    expect([toFils(novRemade.paid), toFils(novRemade.closing)]).toEqual([2000, 500]);
    const dec = statementAsOf([o], S, afterEdit, [], "2026-12-01", "2026-12-31", t("2027-01-02"));
    expect([toFils(dec.opening), toFils(dec.paid), toFils(dec.closing)]).toEqual([500, 500, 0]);
    expect(dec.payments.map((p) => p.amount)).toEqual([-2, 2.5]);
    expect(cleanStatement(JSON.parse(JSON.stringify(dec)))).not.toBeNull();
  });

  it("a payment moved off the commission later is reversed on that day; one moved onto it counts from that day", () => {
    const off = paymentEntries([{ id: "5", recorded: t("2026-11-20"), ...v(2, "2026-11-20", false) }], [{ payment: "5", at: t("2026-12-05"), before: v(2, "2026-11-20"), after: v(2, "2026-11-20", false) }]);
    expect(off.map((p) => [p.day, p.amount, p.entry])).toEqual([["2026-11-20", 2, "paid"], ["2026-12-05", -2, "reversed"]]);
    const on = paymentEntries([{ id: "6", recorded: t("2026-11-20"), ...v(2, "2026-11-20") }], [{ payment: "6", at: t("2026-12-05"), before: v(2, "2026-11-20", false), after: v(2, "2026-11-20") }]);
    expect(on.map((p) => [p.day, p.amount, p.entry])).toEqual([["2026-12-05", 2, "corrected"]]);
    /* a correction of only its note changes nothing on the statement */
    expect(paymentEntries([{ id: "7", recorded: t("2026-11-20"), ...v(2, "2026-11-20") }], [{ payment: "7", at: t("2026-12-05"), before: v(2, "2026-11-20"), after: v(2, "2026-11-20") }])).toHaveLength(1);
  });

  it("random stores with late-recorded and corrected payments: a remade month never changes and opens on the last closing", () => {
    let seed = 5;
    const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const day = (ms: number) => new Date(ms + 3 * HOUR).toISOString().slice(0, 10);
    for (let k = 0; k < 25; k++) {
      const rows = Array.from({ length: 10 }, (_, i) => {
        const on = t("2026-01-05") + Math.floor(r() * 300) * DAY;
        return order({ id: String(i + 1), number: 2000 + i, subtotal: Math.round(r() * 90_000) / 1000, placed: on - DAY, delivered: on, owes: [{ at: on, on: true }] });
      });
      const recs = Array.from({ length: 6 }, (_, i) => {
        const recorded = t("2026-01-10") + Math.floor(r() * 320) * DAY + Math.floor(r() * 20) * HOUR;
        /* paid on a day up to 40 days before it was recorded */
        return { id: String(i + 1), recorded, ...v(Math.round(r() * 3000) / 1000, day(recorded - Math.floor(r() * 40) * DAY), r() < 0.85) };
      });
      const edits = recs.filter(() => r() < 0.4).map((p) => ({ payment: p.id, at: p.recorded + (1 + Math.floor(r() * 60)) * DAY, before: v(Math.round(r() * 3000) / 1000, p.paidOn, r() < 0.8), after: { amount: p.amount, method: p.method, reference: p.reference, paidOn: p.paidOn, commission: p.commission } }));
      const now = t("2027-03-01");
      const all = paymentEntries(recs, edits);
      let last: number | null = null;
      for (let m = 0; m < 12; m++) {
        const from = new Date(Date.UTC(2026, m, 1)).toISOString().slice(0, 10);
        const to = new Date(Date.UTC(2026, m + 1, 0)).toISOString().slice(0, 10);
        const st = statementAsOf(rows, S, all, [], from, to, now);
        expect(toFils(st.opening) + toFils(st.commission) - toFils(st.back) + toFils(st.adjusted) - toFils(st.paid)).toBe(toFils(st.closing));
        if (last !== null) expect(toFils(st.opening)).toBe(last);
        last = toFils(st.closing);
        /* made just after the month ended: only the payments and corrections recorded by then */
        const end = t(new Date(Date.UTC(2026, m + 1, 1)).toISOString().slice(0, 10), "00:00") + HOUR;
        const thenRecs = recs.filter((p) => p.recorded < end).map((p) => {
          const later = edits.find((e) => e.payment === p.id && e.at >= end);
          return later ? { ...p, ...later.before } : p;
        });
        const then = paymentEntries(thenRecs, edits.filter((e) => e.at < end));
        const issued = statementAsOf(rows.map((o) => ({ ...o, owes: o.owes.filter((x) => x.at < end) })), S, then, [], from, to, end);
        expect([toFils(issued.opening), toFils(issued.paid), toFils(issued.closing)]).toEqual([toFils(st.opening), toFils(st.paid), toFils(st.closing)]);
      }
    }
  });
});

describe("commissionStatementOf reads when each payment was recorded and its corrections", () => {
  it("payments.created_at and payment_edits, never paid_on alone", async () => {
    const fake: Q = {
      query: async (sql: string) => {
        if (sql.includes("FROM shop_commission")) return { rows: [] };
        if (sql.includes("FROM order_status_history")) return { rows: [] };
        if (sql.includes("FROM store_orders o"))
          return { rows: [{ id: "1", number: 1001, status: "delivered", payment_method: "cash", payment_status: "paid", subtotal: "100.000", discount: "0.000", total: "100.000", commission_bp: 250, commission_hours: 72, commission_grace_days: 7, created_at: iso(t("2026-11-09")), delivered: iso(t("2026-11-10")) }] };
        if (sql.includes("FROM payments p"))
          return {
            rows: [
              { id: "5", paid_on: "2026-11-28", amount: "1.000", method: "bank", reference: "B", purpose: "commission", created_at: iso(t("2026-12-02")) },
              { id: "6", paid_on: "2026-11-20", amount: "1.500", method: "cliq", reference: "A", purpose: "commission", created_at: iso(t("2026-11-20")) },
            ],
          };
        if (sql.includes("FROM payment_edits"))
          return { rows: [{ payment_id: "6", at: iso(t("2026-12-05")), old_amount: "1.000", old_method: "cliq", old_reference: "A", old_paid_on: "2026-11-20", old_purpose: "commission", new_amount: "1.500", new_method: "cliq", new_reference: "A", new_paid_on: "2026-11-20", new_purpose: "commission" }] };
        if (sql.includes("commission_objection_orders oo")) return { rows: [] };
        /* no month closed yet: no watermarks (server/closedMarks.ts) */
        if (sql.includes("FROM closed_months")) return { rows: [] };
        throw new Error(`unexpected query: ${sql}`);
      },
    };
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-05T12:00:00+03:00"));
    try {
      const nov = await commissionStatementOf("9", "2026-11-01", "2026-11-30", fake);
      expect([nov.paid, nov.closing]).toEqual([1, 1.5]);
      const dec = await commissionStatementOf("9", "2026-12-01", "2026-12-31", fake);
      expect([dec.opening, dec.paid, dec.closing]).toEqual([1.5, 1.5, 0]);
      expect(dec.payments.map((p) => [p.day, p.paidOn, p.amount, p.entry])).toEqual([
        ["2026-12-02", "2026-11-28", 1, "paid"],
        ["2026-12-05", "2026-11-20", -1, "reversed"],
        ["2026-12-05", "2026-11-20", 1.5, "corrected"],
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("the statement file's payments table shows the day recorded, the paid-on day and the kind of entry, in Arabic and English", () => {
    const pays: StatementPayment[] = paymentEntries([{ id: "5", recorded: t("2026-12-02"), ...v(2.5, "2026-11-28") }], [{ payment: "5", at: t("2026-12-05"), before: v(2.5, "2026-11-28"), after: v(2, "2026-11-28") }]);
    const st = statementAsOf([order()], S, pays, [], "2026-12-01", "2026-12-31", t("2027-01-02"));
    const input = (lang: "ar" | "en"): FileInput => ({ lang, orders: [], products: [], visits: null, carts: null, statement: st, rateBp: 250, now: new Date(t("2027-01-02")) });
    const en = buildFile(8, ["number"], { kind: "month", year: 2026, month: 12 }, input("en")).more[0].rows;
    expect(en[0]).toEqual(["Recorded on", "Paid on (as written)", "Entry", "Amount (JOD)", "Way", "Reference"]);
    expect(en.slice(1).map((r) => [r[0], r[1], r[2], r[3]])).toEqual([
      ["2 December 2026", "28 November 2026", "Payment", "2.50"],
      ["5 December 2026", "28 November 2026", "Correction: earlier amount reversed", "-2.50"],
      ["5 December 2026", "28 November 2026", "Correction: amount now", "2.00"],
    ]);
    const ar = buildFile(8, ["number"], { kind: "month", year: 2026, month: 12 }, input("ar")).more[0].rows;
    expect(ar[0].slice(0, 3)).toEqual(["تاريخ التسجيل", "تاريخ الدفع (كما كُتب)", "القيد"]);
    expect(ar[2][2]).toBe("تصحيح: عكس المبلغ السابق");
  });
});

/* ---------- R18: commission back first, then the answer for what is left ---------- */

type H = { field: "status" | "payment"; from: string | null; to: string; at: number };
/* the same order as Reports reads it (merchantRow, facts from its real status history) */
const reportOrder = (r: Record<string, unknown>, hist: H[]) => {
  const o = serverRows(JSON.parse(JSON.stringify([merchantRow(r)])))[0];
  const facts: OrderFacts = factsOf({ status: o.status, channel: 1, pay: o.pay, payment: o.payment, created: o.created } as never, hist as HistoryRow[], [], true);
  return [{ ...o, facts }];
};
const DEC = { from: t("2026-12-01", "00:00"), to: t("2027-01-01", "00:00") };

describe("R18: a refund then Bastah's answer in the same period", () => {
  /* cash 100.000 at 2.5% = 2.500, delivered 5 Oct, objected to 10 Oct, refunded 3 Dec, answered 10 Dec */
  const o = order({ status: "refunded", payment: "test", placed: t("2026-10-04"), delivered: t("2026-10-05"), owes: [{ at: t("2026-10-05"), on: true }, { at: t("2026-12-03"), on: false }] });
  const ob = (decision: string, fee: string, corrected: string | null, answered = t("2026-12-10")) => [
    { order_id: "1", covered: "0", decision, fee, status: "answered", created_at: iso(t("2026-10-10")), reviewed_at: iso(answered), objection_id: 7, reason: "returned", corrected },
  ];
  it("waived after the refund: back 2.500, answers 0, the same split as Reports", () => {
    const dec = statementAsOf([o], S, [], ob("waive", "0", null), "2026-12-01", "2026-12-31", t("2027-01-15"));
    expect([toFils(dec.opening), toFils(dec.back), toFils(dec.adjusted), toFils(dec.closing)]).toEqual([2500, 2500, 0, 0]);
    const hist: H[] = [
      { field: "status", from: null, to: "pending", at: t("2026-10-04") },
      { field: "status", from: "pending", to: "delivered", at: t("2026-10-05") },
      { field: "status", from: "delivered", to: "refunded", at: t("2026-12-03") },
    ];
    const rep = reportOrder(
      { id: "1", number: 1001, created_at: iso(t("2026-10-04")), status: "refunded", items: [{ id: 1, name: "A", qty: 1, price: 100, cost: 60 }], subtotal: "100.000", discount: "0.000", delivery_fee: "0.000", total: "100.000", fulfil: "delivery", customer_name: "A", customer_phone: "0790000001", payment_method: "cash", payment_status: "test", ship_by: "own", commission_bp: 250, commission_fixed: "0", commission_answered_at: iso(t("2026-12-10")) },
      hist,
    );
    const r = commissionIn(rep as never, DEC, 250, "sold");
    /* Reports: fee −2.500 of which answers 0 */
    expect(toFils(dec.commission) - toFils(dec.back)).toBe(toFils(r.fee) - toFils(r.adjusted));
    expect(toFils(dec.adjusted)).toBe(toFils(r.adjusted));
  });
  it("corrected to 1.000 after the refund: back 2.500, answers 0", () => {
    const dec = statementAsOf([o], S, [], ob("correct", "1.000", "1.000"), "2026-12-01", "2026-12-31", t("2027-01-15"));
    expect([toFils(dec.back), toFils(dec.adjusted)]).toEqual([2500, 0]);
  });
  it("answered before the refund: the answer first, nothing left to give back", () => {
    const dec = statementAsOf([o], S, [], ob("waive", "0", null, t("2026-12-02")), "2026-12-01", "2026-12-31", t("2027-01-15"));
    expect([toFils(dec.back), toFils(dec.adjusted), toFils(dec.closing)]).toEqual([0, -2500, 0]);
  });
  it("delivered, refunded and then answered all in one period: its row and its commission back cancel, nothing adjusted", () => {
    const q = order({ status: "refunded", payment: "test", placed: t("2026-12-02"), delivered: t("2026-12-03"), owes: [{ at: t("2026-12-03"), on: true }, { at: t("2026-12-10"), on: false }] });
    const answer = [{ order_id: "1", covered: "0", decision: "waive", fee: "0", status: "answered", created_at: iso(t("2026-12-05")), reviewed_at: iso(t("2026-12-15")), objection_id: 7, reason: "returned", corrected: null }];
    const dec = statementAsOf([q], S, [], answer, "2026-12-01", "2026-12-31", t("2027-01-15"));
    expect([toFils(dec.commission), toFils(dec.back), toFils(dec.adjusted), toFils(dec.closing)]).toEqual([2500, 2500, 0, 0]);
    expect(dec.orders[0]).toMatchObject({ state: "back", covered: 0, left: 0 });
  });
  it("random stores: commission back = the moves out of owing as commissionMoves values them, month by month", () => {
    let seed = 41;
    const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const key = (x: number) => new Date(x + 3 * HOUR).toISOString().slice(0, 10);
    for (let k = 0; k < 30; k++) {
      const cases = Array.from({ length: 10 }, (_, i) => {
        const on = t("2026-01-03") + Math.floor(r() * 300) * DAY + Math.floor(r() * 20) * HOUR;
        const owes = [{ at: on, on: true }];
        let when = on;
        while (r() < 0.5) {
          when += (1 + Math.floor(r() * 30)) * DAY;
          owes.push({ at: when, on: !owes[owes.length - 1].on });
        }
        const subtotal = Math.round(r() * 90_000) / 1000;
        const h = order({ id: String(i + 1), number: 3000 + i, status: owes[owes.length - 1].on ? "delivered" : "refunded", subtotal, total: subtotal, placed: on - DAY, delivered: on, owes });
        if (r() < 0.4) return { h, ob: null, answer: null };
        const raised = on + (1 + Math.floor(r() * 5)) * DAY;
        const at = raised + (1 + Math.floor(r() * 50)) * DAY + Math.floor(r() * 23) * HOUR;
        const waive = r() < 0.5;
        const fee = waive ? 0 : Math.floor(r() * subtotal * 25) / 1000;
        const row = { order_id: h.id, objection_id: 100 + i, covered: 0, decision: waive ? "waive" : "correct", fee, status: "answered", created_at: iso(raised), reviewed_at: iso(at), reason: "other", corrected: waive ? null : fee };
        return { h, ob: row, answer: { fee, at } };
      });
      const objections = cases.flatMap((c) => (c.ob ? [c.ob] : []));
      let last: number | null = null;
      for (let m = 0; m < 13; m++) {
        const from = t(new Date(Date.UTC(2026, m, 1)).toISOString().slice(0, 10), "00:00");
        const to = t(new Date(Date.UTC(2026, m + 1, 1)).toISOString().slice(0, 10), "00:00");
        const st = statementAsOf(cases.map((c) => c.h), S, [], objections, key(from), key(to - 1), t("2027-03-01"));
        const back = cases.reduce((f, c) => {
          const was = commissionOf(c.h.subtotal, 250);
          return f - commissionMoves(c.h.owes, was, c.answer).filter((x) => x.d === -1 && x.at >= from && x.at < to).reduce((n, x) => n + x.fils, 0);
        }, 0);
        expect(toFils(st.back)).toBe(back);
        expect(toFils(st.opening) + toFils(st.commission) - toFils(st.back) + toFils(st.adjusted) - toFils(st.paid)).toBe(toFils(st.closing));
        if (last !== null) expect(toFils(st.opening)).toBe(last);
        last = toFils(st.closing);
      }
    }
  });
});

/* ---------- R16: card / CliQ paid after delivery ---------- */

describe("R16: a CliQ order marked paid after delivery is due from when it began to owe", () => {
  /* CliQ 40.000 (1.000 at 2.5%, 72 h, 7 grace days), delivered 12 Nov, payment marked received 3 Dec 12:00 */
  const paidAt = t("2026-12-03");
  const o: OrderRow = { id: "1", number: 1001, status: "delivered", pay: "cliq", payment: "paid", subtotal: 40, discount: 0, total: 40, bp: 250, hours: 72, grace: 7, placed: t("2026-11-11"), delivered: t("2026-11-12"), owingFrom: paidAt };
  it("the Wallet: due for 71 more hours an hour after it was marked paid, never late", () => {
    const now = t("2026-12-03", "13:00");
    const l = ledger([o], S, 0, now);
    expect(l.owed[0].dueAt).toBe(paidAt + 72 * HOUR);
    expect(stateOf(o, l.owed[0], S, now)).toMatchObject({ state: "due", hoursLeft: 71 });
    expect([l.late, l.payBy]).toEqual([0, paidAt + 72 * HOUR]);
  });
  it("the statement: November closes at 0, December lists it due 6 Dec, the same as the Wallet", () => {
    const h: HistoryOrderRow = { ...o, owingFrom: undefined, owes: [{ at: paidAt, on: true }], history: [] };
    const nov = statementAsOf([h], S, [], [], "2026-11-01", "2026-11-30", t("2026-12-01"));
    expect(toFils(nov.closing)).toBe(0);
    const dec = statementAsOf([h], S, [], [], "2026-12-01", "2026-12-31", t("2027-01-02"));
    expect(dec.orders[0].dueAt).toBe(paidAt + 72 * HOUR);
    expect(dec.orders[0].dueAt).toBeGreaterThanOrEqual(t("2026-12-01", "00:00"));
    /* a cash order moved out of owing and back: its first stint counts from its delivery, and the stint it began when it
       owed again counts from then (R24, owner 20 Dec 2026: a fresh time to pay, never late at once) */
    const cash: HistoryOrderRow = { ...h, pay: "cash", owes: [{ at: t("2026-11-12"), on: true }, { at: t("2026-11-13"), on: false }, { at: t("2026-11-20"), on: true }] };
    expect(statementAsOf([cash], S, [], [], "2026-11-01", "2026-11-30", t("2026-12-01")).orders.map((x) => x.dueAt)).toEqual([t("2026-11-15"), t("2026-11-23")]);
  });
});
