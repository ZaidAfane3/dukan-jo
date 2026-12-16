import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/** The merchants' commission payment notices still waiting for Bastah to confirm them (their Wallet's "I've paid"),
    oldest first, for the Payments page. Each is answered on its store's page. */
export const GET = staffRoute("billing", async () => {
  const { rows } = await (await db()).query(
    `SELECT n.public_id, n.account_id, n.amount, n.created_at, COALESCE(NULLIF(s.name, ''), s.slug, '') AS shop, s.store_number
       FROM commission_notices n LEFT JOIN shops s ON s.account_id = n.account_id
      WHERE n.status = 'waiting' ORDER BY n.created_at, n.id LIMIT 200`,
  );
  return answer({
    result: "ok",
    /* number: the store number the merchant writes in his transfer note (server/storeNumber.ts), to match the money */
    notices: rows.map((r) => ({ id: String(r.public_id), shopId: String(r.account_id), shop: String(r.shop ?? ""), number: r.store_number == null ? null : Number(r.store_number), amount: String(r.amount), at: r.created_at })),
  });
});
