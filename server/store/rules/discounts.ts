import { nextCouponsOff, planHas, type StorePlan } from "@/server/plans";
import { mergeOnlineSales } from "@/server/storeOrders";
import { savedValue } from "../values";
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
