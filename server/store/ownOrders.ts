import { everSale } from "@/components/orderDeleteRule";
import type { WithFacts } from "@/components/orderFacts";
import { stockMoves } from "@/components/reportFacts";
import { checkoutShipMode } from "@/components/safeOrder";
import { cleanOwnOrder, findOrder, madeBy, orderBooks, ownMove, setupOf, type OwnOrder } from "@/components/store/ownOrders";
import { keyOf, rowsOf } from "@/components/store/kinds";
import type { Facts, Op } from "@/components/store/ops";
import { courierApproved } from "@/server/courierProof";
import { plainText, seal } from "@/server/crypto";
import { handOrderFacts, noteStatusMove, noteStockMoves } from "@/server/reportData";
import { readSettings } from "@/server/settings";
import { storeArchive, storePaysFrom } from "@/server/storeOrders";
import type { KindServer, No, Tx } from "./change";
import type { Client } from "./rules/context";
import { bumpRev, changeValue, savedValue } from "./values";

/* THE ORDERS HE KEEPS HIMSELF, on the server (components/store/ownOrders.ts says what each change does): what only the
   server knows of them before a change, and the books it keeps of one, in its transaction. */

/** Diwan's switches */
async function ordersAhead(): Promise<Partial<Facts>> {
  const s = await readSettings(["payment_methods", "dukkan_ship", "discount_features", "email_checkout", "product_colours", "sales_tax"] as const);
  return {
    coloursOff: !s.product_colours.on,
    tax: s.sales_tax,
    preview: { pays: storePaysFrom(s.payment_methods), ship: s.dukkan_ship, features: s.discount_features, emailOnly: s.email_checkout.on },
  };
}

/* The order was ever a sale (R31), as its history says: as it is now, and as it was saved before the ops of this request */
async function soldOnce({ client, a, held, touched }: Tx, id: number): Promise<boolean> {
  const o = await findOrder(held, id);
  if (!o || o.deletedWhy) return false;
  const was = touched("orders").find((x) => x.id === String(id))?.before;
  for (const x of was ? [o, was] : [o]) if (everSale({ ...x, facts: await handOrderFacts(client, a.id, x) } as OwnOrder & WithFacts)) return true;
  return false;
}

/** What the store's own tables say, for the op about to be done */
async function ordersCheck(t: Tx, { op, id }: Op): Promise<No | null> {
  const { client, a, held, ctx } = t;
  if (op === "archive") ctx.facts.archive = await storeArchive(a.id, client);
  if (op === "delete" && (await soldOnce(t, Number(id)))) return { status: 409, body: { result: "sold", id } };
  if (op === "add") {
    const had = await madeBy(held, id);
    ctx.facts.formSold = !!had && (await soldOnce(t, had.id));
  }
  if (op === "add" || op === "preview") {
    const { rows } = await client.query(`SELECT COALESCE(MAX(number), 0) AS n FROM store_orders WHERE account_id = $1`, [a.id]);
    ctx.facts.storeNumber = Number(rows[0].n);
  }
  if (op === "preview" && ctx.facts.preview) {
    const setup = await setupOf(held);
    if (checkoutShipMode(setup) === "own") ctx.facts.preview = { ...ctx.facts.preview, courierApproved: await courierApproved(client, a.id, setup?.shipping?.phone) };
  }
  return null;
}

type Changed = { before: OwnOrder | null; next: OwnOrder | null };
/* each order's status history and refund (server/reportData.ts), and Diwan's record of the ones deleted: why, who and
   when, never the order itself */
async function keepBooks(c: Client, a: { id: string; email: string }, changed: readonly Changed[]): Promise<void> {
  const live: number[] = [];
  for (const { before, next } of changed) {
    if (!next) continue;
    const { step, record } = orderBooks(before, next);
    if (step) await noteStatusMove(c, { accountId: a.id, orderNo: next.id, actor: "merchant", ...step });
    if (record === null) live.push(next.id);
    if (record)
      await c.query(
        `INSERT INTO order_deletions (account_id, order_id, order_no, reason, deleted_by) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (account_id, order_id) DO UPDATE
           SET order_no = EXCLUDED.order_no, reason = EXCLUDED.reason, deleted_by = EXCLUDED.deleted_by, deleted_at = now()`,
        [a.id, next.id, plainText(`#${next.id}`), seal(record), seal(a.email)],
      );
  }
  if (live.length) await c.query(`DELETE FROM order_deletions WHERE account_id = $1 AND order_id = ANY($2::bigint[])`, [a.id, live]);
}

/** The last piece of an order he added himself came back (server/returns.ts refundReturn): the order is refunded, in the
    return's own transaction, under the store-order lock and then the save lock, once the return's row says so. It never
    moves stock or uses: only an order he added has a return here. The caller syncs the shop's row after its commit. */
export async function refundOwnOrder(c: Client, accountId: string, orderNo: number): Promise<void> {
  const key = keyOf("orders");
  const rows = rowsOf(await savedValue(c, accountId, key, "hold"));
  const row = rows.find((r) => r.id === orderNo);
  const o = row ? cleanOwnOrder(row) : null;
  if (o?.status !== "delivered" || o.channel === 1) throw new Error("the returned order could not become refunded");
  const { next } = ownMove(o, "refunded", Date.now());
  await changeValue(c, accountId, key, JSON.stringify(rows.map((r) => (r === row ? next : r))));
  await noteStatusMove(c, { accountId, orderNo, from: o.status, to: next.status, actor: "merchant", total: next.total });
  await bumpRev(c, accountId);
}

/** For SERVER (change.ts) */
export const ordersServer: KindServer = { ahead: ordersAhead, check: ordersCheck, kept: (t) => keepBooks(t.client, t.a, t.touched("orders")) };

/** The stock history of the products a change wrote, whichever kind it was asked of: an order from his preview moves it as
    his own edit does */
export async function stockKept(t: Tx): Promise<void> {
  const moves = t.touched("products").flatMap(({ before, next }) => stockMoves(before ? [before] : [], next ? [next] : []));
  await noteStockMoves(t.client, t.a.id, moves, "edit");
}
