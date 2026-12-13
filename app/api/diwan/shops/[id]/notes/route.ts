import { answer } from "@/server/auth";
import { open, seal } from "@/server/crypto";
import { db } from "@/server/db";
import { body, notFound, shopId, shopNameOf, textOf } from "@/server/shopActions";
import { audit, staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/* The team's internal notes about a store (shop_notes): the yellow sticky notes on its Diwan page (the redesign mock-up,
   html:1423, «ملاحظات داخلية»), newest first, each with who wrote it. The merchant never sees them. A note is written
   once and stays (no editing, like a ticket's internal note); adding one is written in the Staff log. */
const MAX = 1000;

export const GET = staffRoute("shops.read", async (_req, _staff, ctx) => {
  const id = await shopId(ctx);
  if (!id) return notFound();
  const { rows } = await (await db()).query(
    `SELECT n.id, n.body, n.created_at, st.name AS author
       FROM shop_notes n LEFT JOIN staff st ON st.id = n.staff_id
      WHERE n.account_id = $1 ORDER BY n.created_at DESC, n.id DESC LIMIT 50`,
    [id],
  );
  return answer({ result: "ok", rows: rows.map((r) => ({ ...r, id: String(r.id), body: open(r.body) ?? "" })) });
});

/* { body }: adds a note (1 to 1,000 characters) */
export const POST = staffRoute("shops.read", async (req, staff, ctx) => {
  const id = await shopId(ctx);
  if (!id) return notFound();
  const text = textOf((await body(req))?.body, MAX);
  if (!text) return answer({ result: "empty" }, 400);
  const { rows } = await (await db()).query(
    `INSERT INTO shop_notes (account_id, staff_id, body) VALUES ($1, $2, $3) RETURNING id, created_at`,
    [id, staff.id, seal(text)],
  );
  await audit(req, staff.id, "shop.note", { type: "shop", id }, null, { store: await shopNameOf(id) });
  return answer({ result: "ok", row: { id: String(rows[0].id), body: text, created_at: rows[0].created_at, author: staff.name } });
});
