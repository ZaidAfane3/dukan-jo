/* The platform tour's screens agree (findings 3, 7, 36; R20): its Wallet's "Your sales" and its Reports date a delivered
   store order by the same day, and its free delivery over 25 (the store's older automatic offer) shows as a cost, an
   offer on the discount card, and in the files. */
import { expect, it } from "vitest";
import { demoSeed } from "./demoData";
import { cleanOrder, cleanProduct, FREE_DELIVERY_OFFER, parseList, storeToday } from "./records";
import { localRows } from "./useStoreOrders";
import { periodSpans, salesFigures, toFils } from "./storeNumbers";
import { promotionName, sectionNumbers } from "./sectionNumbers";
import { jordanDayKey } from "./jordanTime";

const seed = demoSeed("en") as { local: Record<string, string> };
const rows = localRows(parseList(seed.local["seen-orders"], cleanOrder), new Map(), true);
const products = parseList(seed.local["seen-products"], cleanProduct);
const store = rows.filter((o) => o.channel === 1);

it("the tour Wallet's 'Your sales' (delivered store orders by the day delivered) = the tour Reports' total charged", () => {
  const now = Date.now();
  for (const p of [{ kind: "last7" }, { kind: "last30" }, { kind: "thisMonth" }] as const) {
    const span = periodSpans(p, now).span;
    const from = jordanDayKey(span.from);
    const to = jordanDayKey(span.to - 1);
    /* Wallet.tsx tourWallet's own rule */
    let wallet = 0;
    for (const o of store) {
      if (o.status !== "delivered") continue;
      const d = storeToday(new Date(o.doneAt ?? o.created));
      if (d >= from && d <= to) wallet += toFils(o.total);
    }
    expect(salesFigures(store, [], span).fils.charged).toBe(wallet);
  }
});

it("the tour's free delivery is a cost he paid, and an offer on the discount card named as the Discounts page names it", () => {
  const all = { from: 0, to: Date.now() + 86_400_000 };
  const f = salesFigures(rows, products, all);
  const sold = store.filter((o) => o.status === "delivered" && o.shipNames?.includes(FREE_DELIVERY_OFFER));
  expect(sold.length).toBeGreaterThan(20);
  expect(f.freeDeliveryOrders).toBe(sold.length);
  expect(f.freeDelivery).toBeGreaterThan(0);
  const card = sectionNumbers(rows, products, all).promotions.find((r) => r.key === FREE_DELIVERY_OFFER);
  expect(card?.orders).toBe(sold.length);
  expect(promotionName(FREE_DELIVERY_OFFER, "en")).toBe("Free delivery");
});
