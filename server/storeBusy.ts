import type { NextRequest } from "next/server";
import { reserveTry } from "./auth";
import { db } from "./db";
import { notify } from "./notify";
import { audit } from "./staff";

/* A store took as many orders as it can in an hour (app/api/public/store/[slug]/orders: STORE_ORDERS_HOUR), so the
   next customers are answered "store-busy" and asked to try again shortly. The merchant and Dukkan's team are told
   (owner decision, 4 Dec): one "storeBusy" notice in the merchant's bell, never an email, and one line in Diwan's
   activity log about the store ("store_order.over_cap"), which its page in Diwan shows in the store's history.

   At most once an hour per store, however many customers are turned away: the bell already holding a storeBusy notice
   from the last hour is the record that says so, so a restart or a second server doesn't tell the merchant again. A
   store being flooded answers thousands of "store-busy" a minute, so before that look in the database each store gets
   one look every few minutes, counted in this server's memory like the order limit itself. */

/** The most orders one store takes in an hour, from every customer together */
export const STORE_ORDERS_HOUR = 1000;

/* how often one store's "is the merchant told yet" is looked up while it stays busy: short next to the hour, so the
   next notice comes at most this long after the hour is up */
const LOOK_EVERY_MINUTES = 5;

/** Tells the merchant and Diwan that this store is turning customers away. Never waits and never throws: the customer's
    "store-busy" answer goes out at once whatever happens here, and a failure is only logged. */
export function storeBusy(req: NextRequest, slug: string): void {
  const name = String(slug ?? "").toLowerCase().slice(0, 64);
  if (!name || !reserveTry(`store-busy-told:${name}`, 1, LOOK_EVERY_MINUTES)) return;
  void tell(req, name).catch((e) => console.error("[store busy] the merchant could not be told:", name, (e as Error)?.message ?? e));
}

async function tell(req: NextRequest, name: string) {
  const pool = await db();
  const { rows } = await pool.query(
    `SELECT s.account_id,
            EXISTS (SELECT 1 FROM notifications n WHERE n.account_id = s.account_id AND n.kind = 'storeBusy'
                       AND n.created_at > now() - interval '1 hour') AS told
       FROM shops s WHERE lower(s.slug) = $1 LIMIT 1`,
    [name],
  );
  if (!rows[0] || rows[0].told) return;
  const shop = String(rows[0].account_id);
  /* the number goes with the notice, so the bell keeps saying what the limit was when it was reached */
  await notify(shop, "storeBusy", { max: STORE_ORDERS_HOUR });
  /* written by Dukkan itself (no staff member), like the store-report line of the same kind (app/api/store-reports) */
  await audit(req, null, "store_order.over_cap", { type: "shop", id: shop });
}
