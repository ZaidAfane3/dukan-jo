/* The platform tour's Wallet agrees with the tour's statement and Reports for the same period (R24, findings #10, #43):
   "Commission paid" = the statement's "Paid to Bastah" (each made-up payment dated on its due moment), and "Collected on
   delivery" = Reports' Payments "Still to collect" (cash orders placed in the period and still on their way at its
   end, storeNumbers collectInPeriod), never every open cash order of all time. Failed before the fix. */
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { demoSeed } from "./demoData";
import { cleanOrder, parseList, storeToday } from "./records";
import { localRows } from "./useStoreOrders";
import { paymentsReport, toFils } from "./storeNumbers";
import { tourStatement, type ReportOrder } from "./reportColumns";
import { dayNumberOfKey, dayNumberStart, keyOfDayNumber } from "./jordanTime";
import { SETTING_DEFAULTS } from "./diwan/platformSettings";
import { tourWallet } from "./Wallet";

const seed = demoSeed("en") as { local: Record<string, string> };
beforeAll(() => {
  const store = new Map(Object.entries(seed.local));
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterAll(() => vi.unstubAllGlobals());

it("the tour Wallet's commission paid and cash to collect = the tour statement's and Reports' for each month", () => {
  const rows = localRows(parseList(seed.local["seen-orders"], cleanOrder), new Map(), true);
  const store = rows.filter((o) => o.channel === 1);
  const c = SETTING_DEFAULTS.commission;
  const now = Date.now();
  const today = storeToday();
  /* this month and the five before it */
  const months: { from: string; to: string }[] = [];
  let first = `${today.slice(0, 7)}-01`;
  for (let i = 0; i < 6; i++) {
    const end = keyOfDayNumber((dayNumberOfKey(first) as number) - 1);
    months.push({ from: first, to: i === 0 ? today : keyOfDayNumber((dayNumberOfKey(nextMonth(first)) as number) - 1) });
    first = `${end.slice(0, 7)}-01`;
  }
  let collectSeen = 0;
  for (const { from, to } of months) {
    const w = tourWallet(from, to, today);
    const st = tourStatement(store as unknown as ReportOrder[], c.rateBp, c.payHours, from, to, now);
    expect(toFils(w.period.commissionPaid), `${from}: commission paid`).toBe(toFils(st.paid));
    expect(toFils(w.period.commission), `${from}: commission`).toBe(toFils(st.commission));
    const span = { from: dayNumberStart(dayNumberOfKey(from) as number), to: Math.min(now, dayNumberStart((dayNumberOfKey(to) as number) + 1)) };
    const pr = paymentsReport(store, span);
    expect(toFils(w.period.cashToCollect), `${from}: cash to collect`).toBe(toFils(pr.cash.toCollect));
    collectSeen += toFils(w.period.cashToCollect);
  }
  /* the tour has open cash orders: some month shows them */
  expect(collectSeen).toBeGreaterThan(0);
}, 30_000);

function nextMonth(first: string): string {
  const y = Number(first.slice(0, 4));
  const m = Number(first.slice(5, 7));
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
}
