import { NEXT_PREFIX_MAX } from "@/components/discounts";
import { cleanCoupon, type Coupon } from "@/components/records";
import { keyOf, rowsOf } from "@/components/store/kinds";
import { nextCouponsOff, planHas, planOf, type StorePlan } from "@/server/plans";
import { mergeOnlineSales } from "@/server/storeOrders";
import { savedValue } from "../values";
import type { No, Tx } from "../change";
import type { Client, Entry, Save } from "./context";

/** His discounts, inside the transaction under the store-order lock */
export async function discountsRule({ a, rewritten, planHeld }: Save, client: Client, entry: Entry, plan: StorePlan): Promise<void> {
  const asSent = entry[1];
  if (!planHas(plan, "nextOrder")) {
    const off = nextCouponsOff(await savedValue(client, a.id, "seen-coupons"), entry[1]);
    if (off !== null) {
      entry[1] = off;
      planHeld.nextOrder = true;
    }
  }
  /* the uses the store counted online that this copy has not seen, counted in it again */
  entry[1] = await mergeOnlineSales(client, a.id, "seen-coupons", entry[1]);
  if (entry[1] !== asSent) rewritten["seen-coupons"] = entry[1];
}

const KEY = keyOf("discounts");
const nextOn = (c: Coupon | null) => !!c && c.type === 3 && c.active;
/* the row there is, a removed one too: what one that comes back was */
const savedRow = async (t: Tx, id: string): Promise<Coupon | null> => {
  const row = rowsOf(await savedValue(t.client, t.a.id, KEY)).find((r) => r.id === id);
  return row ? cleanCoupon({ ...row, removed: undefined }) : null;
};
/** A discount that is new, changed or back (change.ts itemRule) */
export async function discountRule(t: Tx, { before, next, others }: { before: Coupon | null; next: Coupon; others: Coupon[] }): Promise<Coupon | { no: No }> {
  const coded = (c: Coupon) => (c.method === "auto" ? "" : c.code.toUpperCase());
  const code = coded(next);
  if (code && (!before || coded(before) !== code)) {
    /* room for the letters added to each customer's code (server/nextOrderCodes.ts) */
    if (next.type === 3 && code.length > NEXT_PREFIX_MAX) return { no: { status: 400, body: { result: "invalid" } } };
    if (others.some((c) => coded(c) === code)) return { no: { status: 409, body: { result: "code-taken", id: next.id } } };
  }
  /* a next-order coupon without the plan: new, or switched on now, it is kept off. One that was on stays on (its orders
     just get no new promise: server/storeOrders.ts). */
  if (!nextOn(next) || nextOn(before ?? (await savedRow(t, next.id))) || planHas(await planOf(t.a.id, t.client), "nextOrder")) return next;
  t.say({ planHeld: "nextOrder" });
  return { ...next, active: false };
}
