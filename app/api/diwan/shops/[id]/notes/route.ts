import { answer } from "@/server/auth";
import { open, seal } from "@/server/crypto";
import { db } from "@/server/db";
import { body, notFound, shopId, shopNameOf, textOf } from "@/server/shopActions";
import { onceByKey } from "@/server/onceKey";
import { audit, staffRoute } from "@/server/staff";

export const dynamic = "force-dynamic";

/* The team's internal notes about a store (shop_notes): the yellow sticky notes on its Diwan page (the redesign mock-up,
   html:1423, «ملاحظات داخلية»), newest first, each with who wrote it. The merchant never sees them. A note is written
   once and stays (no editing, like a ticket's internal note); adding one is written in the Staff log.
   GET gives them 50 at a time: «عرض المزيد» / "Load more" asks for the ones before the last shown (?before=, its id), so
   a note added meanwhile never shows twice; `next` is the id to ask with, or null when there are no more. */
const MAX = 1000;
const PAGE = 50;

export const GET = staffRoute("shops.read", async (req, _staff, ctx) => {
  const id = await shopId(ctx);
  if (!id) return notFound();
  const args: unknown[] = [id];
  /* the notes after the last one shown, in the list's own order (newest first, then by id) */
  const before = req.nextUrl.searchParams.get("before") ?? "";
  const after = /^\d{1,18}$/.test(before)
    ? `AND (n.created_at, n.id) < (SELECT b.created_at, b.id FROM shop_notes b WHERE b.id = $${args.push(before)} AND b.account_id = $1)`
    : "";
  const { rows } = await (await db()).query(
    `SELECT n.id, n.body, n.created_at, st.name AS author
       FROM shop_notes n LEFT JOIN staff st ON st.id = n.staff_id
      WHERE n.account_id = $1 ${after} ORDER BY n.created_at DESC, n.id DESC LIMIT ${PAGE + 1}`,
    args,
  );
  const page = rows.slice(0, PAGE);
  return answer({
    result: "ok",
    rows: page.map((r) => ({ ...r, id: String(r.id), body: open(r.body) ?? "" })),
    next: rows.length > PAGE ? String(page[page.length - 1].id) : null,
  });
});

/* { body, requestKey }: adds a note (1 to 1,000 characters), once per requestKey (server/onceKey.ts) */
export const POST = staffRoute("shops.read", async (req, staff, ctx) => {
  const id = await shopId(ctx);
  if (!id) return notFound();
  const sent = await body(req);
  const text = textOf(sent?.body, MAX);
  if (!text) return answer({ result: "empty" }, 400);
  return onceByKey(`shop-note:${staff.id}:${id}`, sent?.requestKey, async () => {
    const { rows } = await (await db()).query(
      `INSERT INTO shop_notes (account_id, staff_id, body) VALUES ($1, $2, $3) RETURNING id, created_at`,
      [id, staff.id, seal(text)],
    );
    await audit(req, staff.id, "shop.note", { type: "shop", id }, null, { store: await shopNameOf(id) });
    return answer({ result: "ok", row: { id: String(rows[0].id), body: text, created_at: rows[0].created_at, author: staff.name } });
  });
});
