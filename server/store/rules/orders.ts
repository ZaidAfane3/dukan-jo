import { lastOrderNumber, ORDER_NUMBER_KEY } from "@/components/orderNumbers";
import { renumberHandOrders } from "@/server/storeOrders";
import { savedValue } from "../values";
import type { Client, Save } from "./context";

/** His own orders and the last order number given, inside the transaction under the store-order lock */
export async function ordersRule({ a, set, sent, rewritten }: Save, client: Client): Promise<void> {
  /* the last order number the store gave (components/orderNumbers.ts): store orders raise it too, so a save never lowers it */
  let numberEntry = sent.get(ORDER_NUMBER_KEY);
  /* a new order of his whose number a store order already has gets the next free one: the kept list comes back in
     "rewritten" (the Orders page shows it again), and the last number given is raised with it */
  const ordersEntry = set.find(([k]) => k === "seen-orders");
  if (ordersEntry) {
    const moved = await renumberHandOrders(client, a.id, ordersEntry[1]);
    if (moved) {
      ordersEntry[1] = moved.value;
      rewritten["seen-orders"] = moved.value;
      if (numberEntry) {
        const raised = String(Math.max(lastOrderNumber(numberEntry[1]), moved.last));
        if (raised !== numberEntry[1]) {
          numberEntry[1] = raised;
          rewritten[ORDER_NUMBER_KEY] = raised;
        }
      } else {
        /* not sent with this save: kept on the server all the same, so the next store order goes on after it */
        numberEntry = [ORDER_NUMBER_KEY, String(moved.last)];
        set.push(numberEntry);
      }
    }
  }
  if (numberEntry) {
    const stored = lastOrderNumber(await savedValue(client, a.id, ORDER_NUMBER_KEY, "hold"));
    const kept = Math.max(stored, lastOrderNumber(numberEntry[1]));
    if (kept > 0 && String(kept) !== numberEntry[1]) {
      numberEntry[1] = String(kept);
      rewritten[ORDER_NUMBER_KEY] = String(kept);
    }
  }
}
