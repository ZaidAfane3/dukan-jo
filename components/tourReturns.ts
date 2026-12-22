/* The platform tour's own answer to a step of a return request (OrderReturns.tsx), by the server's rules
   (server/returns.ts receiveReturn, refundReturn): received, the pieces he left on go back into the tour's stock; paid
   back with nothing left with the customer, the order becomes refunded, so the tour's Orders, Wallet and Reports follow.
   A return's money is kept in the tour's log (tourMoves.ts), so its reports take it off as a real store's do. All of it
   stays in the tour's storage (demoSandbox.ts). */

import { readTourReturns, saveTourReturns } from "./demoData";
import { countDiscountUses, LEGACY_FD_ID } from "./discounts";
import type { StepAnswer, StepBody } from "./OrderReturns";
import { cleanOrder, countCouponUse, parseList, type Order, type OrderItem } from "./records";
import { piecesLeft, returnPart } from "./returnRules";
import { stockNotBack, takeStock } from "./safeOrder";
import { noteTourMove, readTourMoves } from "./tourMoves";
import type { MerchantReturn } from "@/server/returns";

const listOf = (key: string): unknown[] => {
  const v: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
  return Array.isArray(v) ? v : [];
};
const keep = (key: string, v: unknown) => localStorage.setItem(key, JSON.stringify(v));

/* the pieces that came back leave what the order holds, so a cancel later never gives them back again */
function backToStock(order: Order, r: MerchantReturn, on: boolean[]): { items: OrderItem[]; notBack: { name: string; qty: number; size?: string }[] } {
  const items = [...(order.items ?? [])];
  const back: (OrderItem & { took: number })[] = [];
  r.lines.forEach((l, k) => {
    const it = items[l.i];
    if (!it) return;
    const took = order.held === false ? 0 : (it.took ?? it.qty);
    const give = Math.min(l.q, took);
    if (on[k] && give > 0) back.push({ ...it, took: give });
    items[l.i] = { ...it, took: took - give };
  });
  const products = listOf("seen-products");
  if (back.length) keep("seen-products", takeStock(products, back.map((x) => ({ ...x, qty: -x.took }))));
  return { items, notBack: stockNotBack(products, back).map((x) => ({ name: x.name, qty: x.took, ...(x.size ? { size: x.size } : {}) })) };
}

/** Why a tour order can't move to `to`, by the server's rule (server/storeOrders.ts changeStatusIn): its products are back
    and the money is not ("return-open"), or all of it came back and it stays refunded ("returned"); null: it can */
export function tourReturnHold(order: Order, to: string): "return-open" | "returned" | null {
  if (order.channel !== 1) return null;
  const mine = readTourReturns().list.filter((x) => x.number === order.id);
  if (mine.some((x) => x.status === "received") && to !== "delivered") return "return-open";
  const done = mine.filter((x) => x.status === "refunded").map((x) => x.lines);
  if (order.status !== "refunded" || !done.length) return null;
  return piecesLeft(order.items ?? [], done).some((n) => n > 0) ? null : "returned";
}

export function tourReturnStep(r: MerchantReturn, b: StepBody, now = Date.now()): StepAnswer {
  const t = readTourReturns();
  const save = (ret: MerchantReturn, more: Partial<StepAnswer> = {}): StepAnswer => {
    saveTourReturns({ ...t, list: t.list.map((x) => (x.id === r.id ? ret : x)) });
    return { result: "ok", ret, ...more };
  };
  /* only from the status the step starts at, so a step pressed twice never gives stock or a refund twice */
  const from = b.step === "accept" ? ["requested"] : b.step === "refuse" ? ["requested", "accepted"] : b.step === "receive" ? ["accepted"] : ["received"];
  const is = t.list.find((x) => x.id === r.id)?.status;
  if (!is || !from.includes(is)) return { result: "changed" };
  if (b.step === "accept") return save({ ...r, status: "accepted", answered: now });
  if (b.step === "refuse") return save({ ...r, status: "refused", answered: now, refuse: b.reason });
  try {
    const orders = parseList(localStorage.getItem("seen-orders"), cleanOrder);
    const order = orders.find((x) => x.id === r.number);
    if (order?.status !== "delivered") return { result: "not-delivered" };
    const put = (next: Order) => keep("seen-orders", orders.map((x) => (x === order ? next : x)));
    if (b.step === "receive") {
      const { items, notBack } = backToStock(order, r, b.stock);
      put({ ...order, items });
      return save({ ...r, status: "received", received: now, lines: r.lines.map((l, i) => ({ ...l, stock: b.stock[i] })) }, notBack.length ? { notBack } : {});
    }
    const done = t.list.filter((x) => x.id !== r.id && x.number === r.number && x.status === "refunded").map((x) => x.lines);
    const full = !piecesLeft(order.items ?? [], [...done, r.lines]).some((n) => n > 0);
    const before = readTourMoves().flatMap((m) => (m.id === order.id && m.part ? [{ ...m.part, at: m.at }] : []));
    noteTourMove({ id: order.id, from: "delivered", to: "delivered", at: now, ...(order.doneAt ? { doneAt: order.doneAt } : {}), part: { amount: b.amount, lines: returnPart(order, before, r.lines, b.amount) } });
    if (full) {
      const { archived: _a, boardAt: _b, doneAt, ...rest } = order;
      put({ ...rest, status: "refunded", held: false });
      noteTourMove({ id: order.id, from: "delivered", to: "refunded", at: now, ...(doneAt ? { doneAt } : {}) });
      /* its discounts' uses go back with it, as with any refund */
      const ids = order.discounts?.filter((x) => x !== LEGACY_FD_ID);
      if (ids?.length) keep("seen-coupons", countDiscountUses(listOf("seen-coupons"), ids, { by: -1 }));
      else if (!ids && order.coupon) keep("seen-coupons", countCouponUse(listOf("seen-coupons"), order.coupon.code, { by: -1 }));
    }
    return save({ ...r, status: "refunded", refunded: now, amount: b.amount, pay: b.pay }, { full });
  } catch {
    /* the tour's storage can't be read or written */
    return {};
  }
}
