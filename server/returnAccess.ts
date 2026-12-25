import type { NextRequest } from "next/server";
import { orderOfShopper, orderOfToken, returnsOfShopper, type OrderKey } from "./returns";
import { currentShopper, shopperOrders, type ShopperOrder } from "./shoppers";

/** The order a customer's return request may be about: the one his private link's token opens, or, with a number, one of
    the signed-in shopper's own. Null: neither (the caller answers "none", never why). */
export async function returnOrderOf(req: NextRequest, slug: string, body: Record<string, unknown>): Promise<OrderKey | null> {
  if (body.token !== undefined) return orderOfToken(slug, body.token);
  const me = await currentShopper(req);
  return me ? orderOfShopper(me.hash, slug, body.number) : null;
}

/** The shopper's orders (server/shoppers.ts), each with what its return page would say of it now */
export async function ordersWithReturns(me: { hash: string }): Promise<ShopperOrder[]> {
  const orders = await shopperOrders(me);
  const returns = orders.length ? await returnsOfShopper(me.hash) : new Map<string, never>();
  return orders.map((o) => ({ ...o, ...(returns.has(o.key) ? { returns: returns.get(o.key) } : {}) }));
}
