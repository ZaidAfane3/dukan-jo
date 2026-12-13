import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/** The merchants' objections to the commission still open (their Wallet's «اعترض على العمولة»), oldest first, for the
    Payments page: the store, the case number, its orders (how many, and their numbers), how much they dispute, and when. Each is answered on
    its store's page. */
export const GET = staffRoute("billing", async () => {
  const { rows } = await (await db()).query(
    `SELECT ob.id, ob.account_id, ob.amount, ob.created_at, COALESCE(NULLIF(s.name, ''), s.slug, '') AS shop, s.store_number,
            (SELECT count(*)::int FROM commission_objection_orders oo WHERE oo.objection_id = ob.id) AS orders,
            (SELECT array_agg(oo.number ORDER BY oo.number) FROM commission_objection_orders oo WHERE oo.objection_id = ob.id) AS numbers
       FROM commission_objections ob LEFT JOIN shops s ON s.account_id = ob.account_id
      WHERE ob.status = 'open' ORDER BY ob.created_at, ob.id LIMIT 200`,
  );
  return answer({
    result: "ok",
    objections: rows.map((r) => ({
      n: Number(r.id),
      shopId: String(r.account_id),
      shop: String(r.shop ?? ""),
      /* the store number (server/storeNumber.ts), naming a store with no name yet */
      number: r.store_number == null ? null : Number(r.store_number),
      orders: Number(r.orders),
      /* the disputed orders' numbers (the queue lists them: "#1038, #1041") */
      numbers: Array.isArray(r.numbers) ? r.numbers.map(Number) : [],
      amount: String(r.amount),
      at: r.created_at,
    })),
  });
});
