import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { merchantRoute } from "@/server/tickets";
import { SETUP_STEPS } from "@/components/safeOrder";

export const dynamic = "force-dynamic";

/** The «مبروك! متجرك مفتوح الآن» pop-up (components/StoreOpenedPopup.tsx), shown once per store (owner, 15 Dec 2026): the
    first time it is open to customers once every setup step is done, wherever he opened it from (the home page's banner,
    the account menu's switch, his store's own page). This claims it: { greet: true } only for the one call that marks it
    shown (shops.open_greeted_at), so another tab or device never shows it again; { seen: true } once it was shown before.
    The store must be open now (published, not paused, not suspended) and have been seen open by the server (opened_at,
    server/shops.ts syncShop), with every setup step done. */
export const POST = merchantRoute(async (_req, me) => {
  const pool = await db();
  const { rowCount } = await pool.query(
    `UPDATE shops SET open_greeted_at = now()
      WHERE account_id = $1 AND open_greeted_at IS NULL AND opened_at IS NOT NULL
        AND published AND NOT paused AND status <> 'suspended' AND setup_done >= $2`,
    [me.id, SETUP_STEPS],
  );
  if (rowCount) return answer({ result: "ok", greet: true });
  const { rows } = await pool.query(`SELECT open_greeted_at IS NOT NULL AS seen FROM shops WHERE account_id = $1`, [me.id]);
  return answer({ result: "ok", greet: false, seen: rows[0]?.seen === true });
});
