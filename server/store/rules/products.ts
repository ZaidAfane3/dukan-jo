import { productProblems, type Product, type ProductProblem } from "@/components/records";
import { stockMoves } from "@/components/reportFacts";
import { inBin } from "@/components/safeOrder";
import { same } from "@/components/store/item";
import type { Op } from "@/components/store/ops";
import type { ProductFacts } from "@/components/store/products";
import { setupAfterProducts } from "@/components/store/setup";
import { planOf } from "@/server/plans";
import { noteStockMoves } from "@/server/reportData";
import { readSetting } from "@/server/settings";
import type { No, Tx } from "../change";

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

/** His products after a request: what his plan has room for, what the form asks of each, and the setup's product step */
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
  await setupAfterProducts(t.held);
  return null;
}

/** Each stock that changed, in the stock history (server/reportData.ts) */
export async function productKept(t: Tx): Promise<void> {
  const touched = t.touched("products");
  const all = (side: "before" | "next") => touched.flatMap((x) => x[side] ?? []);
  await noteStockMoves(t.client, t.a.id, stockMoves(all("before"), all("next")), "edit");
}
