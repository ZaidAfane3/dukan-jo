/* A return finished in the platform tour moves the tour's own order, stock and status log, as the server does for a real
   one (server/returns.ts). */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { demoSeed } from "./demoData";
import { readTourReturns, saveTourReturns } from "./tourReturnsKept";
import { guestStore } from "./guestFixture";
import { cleanOrder, parseList, type Order } from "./records";
import { summaryFigures } from "./sectionNumbers";
import { localRows } from "./storeOrderRows";
import { readTourMoves } from "./tourMoves";
import { tourReturnHold, tourReturnStep } from "./tourReturns";
import { tourWallet } from "./Wallet";
import { storeToday } from "./jordanTime";

let store: Map<string, string>;
beforeEach(() => {
  store = new Map([["bastah-guest-store", JSON.stringify({ values: demoSeed("en").values })]]);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterEach(() => vi.unstubAllGlobals());

const stockOf = (id?: number) => (JSON.parse(guestStore().get("seen-products") ?? "[]") as { id: number; stock: number }[]).find((p) => p.id === id)?.stock ?? NaN;
const orderOf = (n: number) => parseList(guestStore().get("seen-orders"), cleanOrder).find((o) => o.id === n) as Order;
const tourSums = (n: number) => {
  const s = summaryFigures(localRows([orderOf(n)], new Map(), true, readTourMoves()), [], { from: 1, to: Date.now() + 86_400_000 });
  return { refunds: s.refunds.amount, after: s.afterRefunds };
};
const at = (status: string) => readTourReturns().list.find((r) => r.status === status)!;

it("every piece back: the stock rises once, the order becomes refunded and the change is dated", () => {
  const first = at("accepted");
  const order = orderOf(first.number);
  /* the whole order comes back */
  const whole = { ...first, lines: (order.items ?? []).map((it, i) => ({ ...first.lines[0], i, q: it.qty, name: it.name, id: it.id })) };
  saveTourReturns({ ...readTourReturns(), list: readTourReturns().list.map((r) => (r.id === first.id ? whole : r)) });
  const id = whole.lines[0].id as number;
  const had = stockOf(id);
  const got = tourReturnStep(whole, { step: "receive", stock: whole.lines.map(() => true) });
  expect(got.ret?.status).toBe("received");
  const now = stockOf(id);
  expect(now).toBe(had + whole.lines.filter((l) => l.id === id).reduce((n, l) => n + l.q, 0));
  /* pressed again: refused, nothing moves */
  expect(tourReturnStep(whole, { step: "receive", stock: whole.lines.map(() => true) }).result).toBe("changed");
  /* its products are back and the money is not: it waits */
  expect(tourReturnHold(orderOf(whole.number), "cancelled")).toBe("return-open");
  const done = tourReturnStep(got.ret!, { step: "refund", amount: 5, pay: "cash" });
  expect(done.full).toBe(true);
  expect(stockOf(id)).toBe(now);
  expect(orderOf(whole.number)).toMatchObject({ status: "refunded", held: false });
  expect(readTourMoves().filter((m) => m.id === whole.number)).toMatchObject([{ from: "delivered", to: "delivered", part: { amount: 5 } }, { from: "delivered", to: "refunded" }]);
  /* 5 given back for all of it: the rest is his, in the reports and the Wallet */
  const today = storeToday();
  expect(tourSums(whole.number).refunds).toBe(5);
  expect(tourWallet("2020-01-01", today, today).rows.find((r) => r.n === whole.number)).toMatchObject({ back: true, part: 5 });
  /* and it stays refunded, whatever status is asked for */
  for (const to of ["pending", "processing", "delivered", "cancelled"]) expect(tourReturnHold(orderOf(whole.number), to)).toBe("returned");
});

it("some pieces back: the order stays delivered, and a switched-off piece does not go back", () => {
  const first = at("accepted");
  const o = orderOf(first.number);
  /* one more piece stays with the customer */
  store.set("seen-orders", JSON.stringify(parseList(guestStore().get("seen-orders"), cleanOrder).map((x) => (x.id === o.id ? { ...x, items: (x.items ?? []).map((it, i) => (i === 0 ? { ...it, qty: it.qty + 1 } : it)) } : x))));
  const id = first.lines[0].id as number;
  const had = stockOf(id);
  const got = tourReturnStep(first, { step: "receive", stock: [false] });
  expect(stockOf(id)).toBe(had);
  const before = tourSums(o.id);
  const most = orderOf(o.id).total;
  expect(tourReturnStep(got.ret!, { step: "refund", amount: most, pay: "cash" }).full).toBe(false);
  /* its reports take the money off, as a real store's do (all of it given back leaves no sales); its Wallet keeps the sale whole */
  expect(before.after).toBeGreaterThan(0);
  expect(tourSums(o.id)).toEqual({ refunds: most, after: 0 });
  const today = storeToday();
  expect(tourWallet("2020-01-01", today, today).rows.find((r) => r.n === o.id)).toMatchObject({ amount: most });
  expect(orderOf(o.id).status).toBe("delivered");
  expect(readTourMoves()).toMatchObject([{ id: o.id, to: "delivered", part: { amount: most } }]);
  expect(tourReturnHold(orderOf(o.id), "refunded")).toBe(null);
});
