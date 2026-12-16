import { answer, readJsonOr, tooManyFor, unreadable } from "@/server/auth";
import { seal, sealBytes } from "@/server/crypto";
import { BODY_MAX, checkUpload, documentName, documentsRoute } from "@/server/documents";
import { storageFull } from "@/server/media";
import { heldOf, ledger, ordersOf, paidOf, storeCommission } from "@/server/commission";
import { filsOf, isReason, objectionData } from "@/server/objections";
import { readSetting } from "@/server/settings";
import { audit } from "@/server/staff";
import { inTransaction } from "@/server/tickets";
import { OBJECTION_NOTE_MAX, type ObjectionReason } from "@/components/commission";
import { storeToday } from "@/components/records";

export const dynamic = "force-dynamic";

const KEY = /^[A-Za-z0-9_-]{8,64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** The most orders one objection disputes (the page stops picks at the same number: components/WalletObjection.tsx
    ORDERS_MAX) */
const ORDERS_MAX = 100;

/* GET: what the objection pop-up shows (server/objections.ts objectionData): the audit tape for the Wallet's period
   (?from=&to=, Jordan days; none: this month), his numbers of all time, and his latest case for the stub. */
export const GET = documentsRoute(async (req, me) => {
  const q = req.nextUrl.searchParams;
  const today = storeToday();
  let from = q.get("from") ?? "";
  let to = q.get("to") ?? "";
  if (!DAY.test(from) || !DAY.test(to)) {
    from = `${today.slice(0, 7)}-01`;
    to = today;
  }
  if (from > to) [from, to] = [to, from];
  return answer({ result: "ok", objection: await objectionData(String(me.id), from, to) });
});

/* POST: «اضغط مطولًا لرفع الاعتراض», raising an objection to the commission:
   { orders: [{ n, reason, claimed? }], note?, data?, type?, name?, agreed: true, key }.
   n: a delivered order of his store that carries commission and was never objected to before; reason: one of
   OBJECTION_REASONS; claimed: his amount for "wrong_amount" (required there). note: required, ≤500, sealed. The proof is optional
   (an image or a PDF ≤5 MB, checked and sealed like the pay notice's). agreed: he ticked the four acknowledgments.
   The same key twice (a resend after a lost answer) is the same case. Refused: 403 "off" (Diwan switched objections
   off), 409 "open" (one is open already), 409 "objected" (an order was objected to before: `orders`), 400
   "too-many-orders" (more than ORDERS_MAX picked: `max`, said in the page's words), 400 "invalid"
   (`fields`; with `orders` when picked orders no longer carry commission, refunded or no longer delivered since the
   pop-up loaded: it takes them out of his picks and loads again), 423 "suspended", 429 "too-many-tries",
   503 "storage-full". */
export const POST = documentsRoute(async (req, me) => {
  if (tooManyFor(`commission-objection:${me.id}`, 10, 10)) return answer({ result: "too-many-tries" }, 429);
  /* Diwan's switch: off, no new objection (the ones open stay open and are answered as before) */
  if (!(await readSetting("commission_objection")).on) return answer({ result: "off" }, 403);
  /* the proof's room, plus the orders and the note */
  const read = await readJsonOr(req, BODY_MAX + 16_000);
  if (!("body" in read)) return unreadable(read.why);
  const b = read.body;
  const bad: string[] = [];
  /* the orders: distinct numbers, each with a reason (and his amount for a wrong amount) */
  const list = Array.isArray(b.orders) ? b.orders : null;
  /* too many: its own answer with the limit, so the page can say so (a bare "invalid" reads as a lost connection) */
  if (list && list.length > ORDERS_MAX) return answer({ result: "too-many-orders", max: ORDERS_MAX }, 400);
  const picked: { n: number; reason: ObjectionReason; claimed: number | null }[] = [];
  if (!list || !list.length) bad.push("orders");
  else
    for (const x of list) {
      const n = x && typeof x === "object" ? Number((x as Record<string, unknown>).n) : NaN;
      const reason = x && typeof x === "object" ? (x as Record<string, unknown>).reason : null;
      const claimed = reason === "wrong_amount" ? filsOf((x as Record<string, unknown>).claimed) : null;
      if (!Number.isInteger(n) || n < 1 || !isReason(reason) || (reason === "wrong_amount" && claimed === null) || picked.some((p) => p.n === n)) {
        bad.push("orders");
        break;
      }
      picked.push({ n, reason, claimed });
    }
  if (b.note !== undefined && typeof b.note !== "string") bad.push("note");
  const note = typeof b.note === "string" ? b.note.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim() : "";
  /* the explanation is required (owner, 14 Dec 2026: «اشرح لنا» is a must, only the proof is optional) */
  if (!note || note.length > OBJECTION_NOTE_MAX) bad.push("note");
  /* the proof is optional; when sent it must be a real image or PDF */
  const file = b.data === undefined || b.data === null || b.data === "" ? null : checkUpload(b.data, b.type);
  if (file === null && !(b.data === undefined || b.data === null || b.data === "")) bad.push("file");
  if (b.agreed !== true) bad.push("agreed");
  if (bad.length) return answer({ result: "invalid", fields: bad }, 400);
  const key = typeof b.key === "string" && KEY.test(b.key) ? b.key : null;
  const name = file ? documentName(b.name) : null;

  const done = await inTransaction(async (c) => {
    /* one at a time per store, so two sent together can't both pass the checks below */
    await c.query(`SELECT pg_advisory_xact_lock(71006, ($1::bigint % 2147483647)::int)`, [me.id]);
    if (key) {
      const same = await c.query(`SELECT id, created_at FROM commission_objections WHERE account_id = $1 AND request_key = $2`, [me.id, key]);
      if (same.rows[0]) return { ok: true as const, n: Number(same.rows[0].id), at: new Date(same.rows[0].created_at).getTime() };
    }
    const open = await c.query(`SELECT id FROM commission_objections WHERE account_id = $1 AND status = 'open'`, [me.id]);
    if (open.rows.length) return { why: "open" as const, n: Number(open.rows[0].id) };
    /* each order as the ledger counts it now: delivered, carrying commission, never objected to */
    const s = await storeCommission(me.id, c);
    const [orders, paid, held] = await Promise.all([ordersOf(me.id, c), paidOf(me.id, c), heldOf(me.id, c)]);
    const l = ledger(orders, s, paid, Date.now(), held);
    const owed = new Map(l.owed.map((x) => [x.id, x] as const));
    const byNumber = new Map(orders.map((o) => [o.number, o] as const));
    const rows: { id: string; n: number; fee: number; covered: number; reason: ObjectionReason; claimed: number | null }[] = [];
    const objected: number[] = [];
    const notOurs: number[] = [];
    for (const p of picked) {
      const o = byNumber.get(p.n);
      const x = o && owed.get(o.id);
      if (!o || !x) notOurs.push(p.n);
      /* objected to before, before the fee: a waived one owes 0 now, and is "objected", not "invalid" */
      else if (held.has(o.id)) objected.push(p.n);
      else if (x.fee <= 0) notOurs.push(p.n);
      else rows.push({ id: o.id, n: p.n, fee: x.fee, covered: x.covered, reason: p.reason, claimed: p.claimed });
    }
    if (notOurs.length) return { why: "invalid" as const, orders: notOurs };
    if (objected.length) return { why: "objected" as const, orders: objected };
    if (file && (await storageFull(c, file.size))) return { why: "storage-full" as const };
    const amount = rows.reduce((n, r) => n + r.fee, 0);
    const ins = await c.query(
      `INSERT INTO commission_objections (account_id, amount, note, file_name, data, mime, bytes, request_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, created_at`,
      [me.id, amount.toFixed(3), note ? seal(note) : "", name ? seal(name) : null, file ? sealBytes(file.bytes) : null, file?.mime ?? null, file?.size ?? null, key],
    );
    const id = ins.rows[0].id;
    for (const r of rows)
      await c.query(
        `INSERT INTO commission_objection_orders (objection_id, order_id, number, fee, covered, reason, claimed) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, r.id, r.n, r.fee.toFixed(3), r.covered.toFixed(3), r.reason, r.claimed === null ? null : r.claimed.toFixed(3)],
      );
    /* the activity log's line: raised by the merchant (no staff member), with the case and what it disputes */
    await audit(req, null, "shop.objection_raise", { type: "shop", id: me.id }, null, { case: String(id), orders: rows.length, amount: amount.toFixed(3), file: !!file }, c);
    return { ok: true as const, n: Number(id), at: new Date(ins.rows[0].created_at).getTime() };
  });
  if ("why" in done) {
    if (done.why === "open") return answer({ result: "open", case: done.n }, 409);
    if (done.why === "objected") return answer({ result: "objected", orders: done.orders }, 409);
    if (done.why === "invalid") return answer({ result: "invalid", fields: ["orders"], orders: done.orders }, 400);
    return answer({ result: "storage-full" }, 503);
  }
  return answer({ result: "ok", objection: { n: done.n, at: done.at } });
});
