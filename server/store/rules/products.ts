import { lastOrderNumber } from "@/components/orderNumbers";
import { PRODUCT_LAST_ID } from "@/components/productIds";
import { productsWithin, type StorePlan } from "@/server/plans";
import { keepAlertsWhenOff } from "@/server/productAlerts";
import { keepProductColours } from "@/server/productColours";
import { bigStockUnlimited, mergeOnlineSales, sizesNamedTwice } from "@/server/storeOrders";
import { savedValue } from "../values";
import type { Client, Entry, Refusal, Save } from "./context";

/** His products, inside the transaction under the store-order lock */
export async function productsRule({ a, rewritten, planHeld }: Save, client: Client, entry: Entry, plan: StorePlan): Promise<Refusal | null> {
  /* a product with two sizes of the same name ("M" and "m") is not kept: one of them would lose its stock. The page
     says it was not saved (the product form refuses it before it is sent) */
  if (await sizesNamedTwice(client, a.id, entry[1])) return { status: 400, body: { result: "invalid", why: "size-twice" } };
  const asSent = entry[1];
  /* more products than his plan has go to the bin (server/plans.ts productsWithin) */
  const held = productsWithin(await savedValue(client, a.id, "seen-products"), entry[1], plan.limits.products);
  if (held) {
    entry[1] = held.value;
    planHeld.products = held.held;
    planHeld.limit = plan.limits.products;
  }
  /* the product Alerts switched off in Diwan: each product keeps the alert values the server has */
  entry[1] = await keepAlertsWhenOff(client, a.id, entry[1]);
  /* product colours cleaned and the totals made from them; Diwan's switch off: the colours the server has stay */
  entry[1] = await keepProductColours(client, a.id, entry[1]);
  /* a set number above 999 pieces is kept as unlimited (only for products not already saved that way) */
  entry[1] = await bigStockUnlimited(client, a.id, entry[1]);
  /* what the store sold online that this copy has not seen, taken from it again */
  entry[1] = await mergeOnlineSales(client, a.id, "seen-products", entry[1]);
  if (entry[1] !== asSent) rewritten["seen-products"] = entry[1];
  return null;
}

/** The highest product id given (components/productIds.ts): an Instagram import raises it on the server too, so a save
    never lowers it. Inside the transaction. */
export async function productIdRule({ a, sent, rewritten }: Save, client: Client): Promise<void> {
  const productIdEntry = sent.get(PRODUCT_LAST_ID);
  if (productIdEntry) {
    const stored = lastOrderNumber(await savedValue(client, a.id, PRODUCT_LAST_ID));
    if (stored > lastOrderNumber(productIdEntry[1])) {
      productIdEntry[1] = String(stored);
      rewritten[PRODUCT_LAST_ID] = String(stored);
    }
  }
}
