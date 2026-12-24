import { lastOrderNumber } from "@/components/orderNumbers";
import { PRODUCT_LAST_ID } from "@/components/productIds";
import { productProblems, type Product, type ProductProblem } from "@/components/records";
import { stockMoves } from "@/components/reportFacts";
import { inBin } from "@/components/safeOrder";
import { same } from "@/components/store/item";
import type { Op } from "@/components/store/ops";
import type { ProductFacts } from "@/components/store/products";
import { planOf, productsWithin, type StorePlan } from "@/server/plans";
import { keepAlertsWhenOff } from "@/server/productAlerts";
import { keepProductColours } from "@/server/productColours";
import { noteStockMoves } from "@/server/reportData";
import { readSetting } from "@/server/settings";
import { bigStockUnlimited, mergeOnlineSales, sizesNamedTwice } from "@/server/storeOrders";
import type { No, Tx } from "../change";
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

/* ---------------- one change at a time (server/store/change.ts) ---------------- */

/** What Diwan has off: the fields a page sends of it are left out (components/store/products.ts applyProduct) */
export async function productAhead(): Promise<ProductFacts> {
  const [alerts, colours] = await Promise.all([readSetting("product_alerts"), readSetting("product_colours")]);
  return { alertsOff: !alerts.on, coloursOff: !colours.on };
}

/** The Undo of a new product: whether an order names it since. One with no limit has nothing else that says it sold. */
export async function productCheck(t: Tx, op: Op): Promise<null> {
  if (op.op === "remove" && op.was) {
    const r = await t.client.query(`SELECT 1 FROM store_orders WHERE account_id = $1 AND items @> $2::jsonb LIMIT 1`, [t.a.id, JSON.stringify([{ id: Number(op.id) }])]);
    if (r.rowCount) t.ctx.facts.ordered = [...(t.ctx.facts.ordered ?? []), op.id];
  }
  return null;
}

/* what each check of the form looks at */
const LOOKS_AT: Record<ProductProblem, (p: Product) => unknown> = {
  name: (p) => p.name,
  price: (p) => p.price,
  sale: (p) => [p.price, p.sale],
  images: (p) => p.images,
  quantity: (p) => [p.kind, p.unlimited, p.quantity],
  sizes: (p) => [p.kind, p.sizes?.map((z) => z.name)],
};
/* What is wrong with a product after this change, or null. One saved before with something missing may still change
   something else, and one that is not on show may lack its price or name, as an imported one does. */
function wrongIn(before: Product | null, next: Product): ProductProblem | null {
  /* back from being deleted for good: it is in the bin, as it was */
  if (!before && inBin(next)) return null;
  const found = productProblems(next).filter((x) => (!before || !same(LOOKS_AT[x](before), LOOKS_AT[x](next))) && !(before && next.hidden && (x === "price" || x === "name")));
  return found[0] ?? (before?.hidden && !next.hidden && next.price === null ? "price" : null);
}

/** His products after a request: what his plan has room for, and what the form asks of each */
export async function productRule(t: Tx): Promise<No | null> {
  const touched = t.touched("products");
  /* only what comes into the store needs room: a plan with less takes nothing away */
  const live = (p: Product | null) => (p && !inBin(p) ? 1 : 0);
  const more = touched.reduce((n, x) => n + live(x.next) - live(x.before), 0);
  if (more > 0) {
    const limit = (await planOf(t.a.id, t.client)).limits.products;
    if ((await t.held.rows("products")).filter((p) => !inBin(p)).length > limit) return { status: 409, body: { result: "plan", limit } };
  }
  for (const { id, before, next } of touched) {
    const why = next && wrongIn(before, next);
    if (why) return { status: 400, body: { result: "invalid", id, why } };
  }
  return null;
}

/** Each stock that changed, in the stock history (server/reportData.ts) */
export async function productKept(t: Tx): Promise<void> {
  const touched = t.touched("products");
  const all = (side: "before" | "next") => touched.flatMap((x) => x[side] ?? []);
  await noteStockMoves(t.client, t.a.id, stockMoves(all("before"), all("next")), "edit");
}
