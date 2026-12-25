/* The platform tour's Wallet agrees with the tour's Reports for the same period (R24, finding #43): "Collected on
   delivery" = Reports' Payments "Still to collect" (cash orders placed in the period and still on their way at its end,
   storeNumbers collectInPeriod), never every open cash order of all time. Failed before the fix. */
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { demoSeed } from "./demoData";
import { cleanOrder, parseList } from "./records";
import { localRows } from "./useStoreOrders";
import { paymentsReport, toFils } from "./storeNumbers";
import { dayNumberOfKey, dayNumberStart, keyOfDayNumber, storeToday } from "./jordanTime";
import { tourWallet } from "./Wallet";

const seed = demoSeed("en");
beforeAll(() => {
  const store = new Map([["bastah-guest-store", JSON.stringify({ values: seed.values })]]);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterAll(() => vi.unstubAllGlobals());

it("the tour Wallet's cash to collect = Reports' for each month", () => {
  const rows = localRows(parseList(seed.values["seen-orders"], cleanOrder), new Map(), true);
  const store = rows.filter((o) => o.channel === 1);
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
    const span = { from: dayNumberStart(dayNumberOfKey(from) as number), to: Math.min(now, dayNumberStart((dayNumberOfKey(to) as number) + 1)) };
    const pr = paymentsReport(store, span);
    expect(toFils(w.period.cashToCollect), `${from}: cash to collect`).toBe(toFils(pr.cash.toCollect));
    collectSeen += toFils(w.period.cashToCollect);
    /* its table is those figures' orders: the sold rows and the ones still to collect add up to them */
    const add = (due: boolean) => w.rows.filter((r) => !!r.due === due).reduce((n, r) => n + toFils(r.amount), 0);
    expect([add(false), add(true)], `${from}: the table's rows`).toEqual([toFils(w.period.sales), toFils(w.period.cashToCollect)]);
    expect(toFils(w.period.sales), `${from}: sales`).toBe(toFils(pr.cash.received + pr.cliq.received + pr.card.received));
  }
  /* the tour has open cash orders: some month shows them */
  expect(collectSeen).toBeGreaterThan(0);
}, 30_000);

function nextMonth(first: string): string {
  const y = Number(first.slice(0, 4));
  const m = Number(first.slice(5, 7));
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
}
