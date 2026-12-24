/* Shared test fixtures for the closed-months tests (closedMonths*.test.ts): store orders with the facts the server would
   send from their history, months closed in order, a source as app/api/closed-months builds it. Test-only. */
import { vi } from "vitest";
import { guestStore } from "./guestFixture";
import { closeMonth, CLOSED_CARTS_NOTE, monthSpan, type ClosedMonthData, type MonthInput, type MonthKey, type MonthSource } from "./closedMonths";
import { factsOf, storePayment, type HistoryRow, type RefundRow } from "./orderHistory";
import { cleanFacts } from "./orderFacts";
import { cleanProduct, type Product } from "./records";
import type { CountedOrder } from "./storeNumbers";
import type { ReportOrder } from "./reportColumns";

export const t = (d: string, hm = "12:00") => Date.parse(`${d}T${hm}:00+03:00`);
export const F = (n: number) => Math.round(n * 1000);
export const hk = (k: string) => k;
export const WORDS = { closedMonth: (d: string) => `closed ${d}`, openMonth: "open", closedMonths: "all closed", someOpen: "some open", notClosed: "not closed", someNotClosed: "some not closed", beforeStore: "before", beforeOpen: "before, open" };

/** A localStorage in memory; returns the store kept in it, to read, put and clear between tests */
export function memoryStorage() {
  const mem = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } as Storage;
  return { ...guestStore(), clear: () => mem.clear() };
}

export type Mv = { at: number; field?: "status" | "payment"; to: string };
/** A store order (cash or card) with the facts the server would send from its history (made at `created`) */
export function order(id: number, pay: "cash" | "card", created: number, moves: Mv[], extra: Record<string, unknown> = {}, price = 30): ReportOrder {
  const rows: HistoryRow[] = [{ field: "status", from: null, to: "pending", at: created }];
  let status = "pending";
  let raw = pay === "cash" ? "unpaid" : "test";
  const refunds: RefundRow[] = [];
  for (const m of moves) {
    if ((m.field ?? "status") === "status") {
      rows.push({ field: "status", from: status, to: m.to, at: m.at });
      if (m.to === "refunded") refunds.push({ amount: price, at: m.at, undoneAt: null });
      status = m.to;
    } else {
      rows.push({ field: "payment", from: raw, to: m.to, at: m.at });
      raw = m.to;
    }
  }
  const payment = storePayment(pay, status, raw);
  const now = { status: status as CountedOrder["status"], channel: 1 as const, pay, payment };
  const facts = cleanFacts(JSON.parse(JSON.stringify(factsOf({ ...now, created }, rows, refunds, true))));
  return { id, customer: `K${id}`, phone: `07911110${id}`, total: price, delivery: 0, items: [{ id: 9, name: "Tea", qty: 1, price, cost: 12 }], created, ...now, ...(facts ? { facts } : {}), ...extra } as unknown as ReportOrder;
}

/** The one product the fixtures sell (id 9), `deletedAt` when deleted */
export const TEA = (q = 40, deletedAt?: number): Product[] => [cleanProduct({ id: 9, name: "Tea", price: 30, quantity: q, cost: 12, ...(deletedAt ? { deletedAt } : {}) }) as Product];

/** Months closed in order, each 1 hour after it ended, from the orders as known then (`mk`) */
export function closeAll(months: MonthKey[], mk: (T: number) => ReportOrder[], prods: (T: number) => Product[] = () => TEA()) {
  const kept = new Map<MonthKey, ClosedMonthData>();
  for (const m of months) {
    const T = monthSpan(m).to + 3_600_000;
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const orders = mk(T);
    const d = closeMonth(m, { orders, products: prods(T), visits: null, carts: null, cartsNote: CLOSED_CARTS_NOTE, now: T }, { hashKey: hk });
    kept.set(m, JSON.parse(JSON.stringify(d)));
  }
  vi.useRealTimers();
  return kept;
}

/** A source whose live input is each month's own (as app/api/closed-months gives it) */
export const srcOf = (kept: Map<MonthKey, ClosedMonthData>, live: (m: MonthKey) => MonthInput): MonthSource => ({
  closed: async (ms) => new Map(ms.filter((m) => kept.has(m)).map((m) => [m, kept.get(m) as ClosedMonthData])),
  live: async (m) => live(m),
  hashKey: hk,
});

/** One column of a built file */
export const col = (f: { ids: string[]; cells: (string | number | null)[][] }, id: string) => f.cells.map((r) => r[f.ids.indexOf(id)]);
