import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { commissionSummary, DELIVERED_AT, keepOrderTerms } from "@/server/commission";
import { readSetting } from "@/server/settings";
import { body, notFound, shopId, shopNameOf } from "@/server/shopActions";
import { audit, staffRoute } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";
import { LIMITS, okLevels, rateBpOf, wholeIn, type CommissionSettings } from "@/components/diwan/platformSettings";

export const dynamic = "force-dynamic";

/* One store's commission on its Diwan page: its own values (empty: Diwan's default, Settings), its Dukkan Card, what it
   owes Dukkan (all time), its payment notices and its objections to the commission from the Wallet. PUT changes its own
   values. */

const FIELDS = ["rateBp", "payHours", "graceDays", "silver", "gold", "black"] as const;
type Field = (typeof FIELDS)[number];
const COLUMN: Record<Field, string> = { rateBp: "rate_bp", payHours: "pay_hours", graceDays: "grace_days", silver: "level_silver", gold: "level_gold", black: "level_black" };

export const GET = staffRoute("billing", async (_req, _staff, ctx) => {
  const id = await shopId(ctx);
  if (!id) return notFound();
  const pool = await db();
  const [s, defaults, notices, objections] = await Promise.all([
    commissionSummary(id),
    readSetting("commission"),
    (await db()).query(
      `SELECT n.public_id, n.amount, n.note, n.file_name, n.mime, n.bytes, n.status, n.reason, n.payment_id, n.created_at, n.reviewed_at,
              st.name AS reviewer
         FROM commission_notices n LEFT JOIN staff st ON st.id = n.reviewed_by
        WHERE n.account_id = $1 ORDER BY n.created_at DESC, n.id DESC LIMIT 20`,
      [id],
    ),
    /* its objections to the commission, newest first: the open one is answered here */
    pool.query(
      `SELECT ob.id, ob.public_id, ob.amount, ob.note, ob.file_name, ob.mime, ob.bytes, ob.status, ob.result, ob.answer, ob.created_at, ob.reviewed_at,
              st.name AS reviewer
         FROM commission_objections ob LEFT JOIN staff st ON st.id = ob.reviewed_by
        WHERE ob.account_id = $1 ORDER BY ob.created_at DESC, ob.id DESC LIMIT 10`,
      [id],
    ),
  ]);
  /* each case's orders, with Dukkan's count of each (its products after discount and its own rate) beside what the
     merchant says */
  const lines = objections.rows.length
    ? (
        await pool.query(
          `SELECT oo.objection_id, oo.number, oo.fee, oo.covered, oo.reason, oo.claimed, oo.decision, oo.corrected,
                  (o.subtotal - o.discount) AS base, o.commission_bp, ${DELIVERED_AT} AS delivered
             FROM commission_objection_orders oo JOIN store_orders o ON o.id = oo.order_id
            WHERE oo.objection_id = ANY($1::bigint[]) ORDER BY oo.number`,
          [objections.rows.map((r) => r.id)],
        )
      ).rows
    : [];
  const { own, ...settings } = s.settings;
  return answer({
    result: "ok",
    defaults,
    own,
    settings,
    card: s.card,
    owed: s.owed,
    paid: s.paid,
    due: s.due,
    late: s.late,
    payBy: s.payBy,
    held: s.held,
    objections: objections.rows.map((r) => ({
      n: Number(r.id),
      id: String(r.public_id),
      amount: String(r.amount),
      note: String(r.note ?? ""),
      file: r.mime ? { name: String(r.file_name ?? ""), mime: String(r.mime), bytes: Number(r.bytes) } : null,
      status: String(r.status),
      result: r.result ? String(r.result) : null,
      answer: r.answer ? String(r.answer) : "",
      at: r.created_at,
      reviewedAt: r.reviewed_at,
      reviewer: r.reviewer ? String(r.reviewer) : null,
      lines: lines
        .filter((l) => String(l.objection_id) === String(r.id))
        .map((l) => ({
          n: Number(l.number),
          base: String(l.base),
          bp: l.commission_bp == null ? settings.rateBp : Number(l.commission_bp),
          fee: String(l.fee),
          covered: String(l.covered),
          delivered: l.delivered,
          reason: String(l.reason),
          claimed: l.claimed == null ? null : String(l.claimed),
          decision: l.decision ? String(l.decision) : null,
          corrected: l.corrected == null ? null : String(l.corrected),
        })),
    })),
    notices: notices.rows.map((r) => ({
      id: String(r.public_id),
      amount: String(r.amount),
      note: String(r.note ?? ""),
      name: String(r.file_name ?? ""),
      mime: String(r.mime),
      bytes: Number(r.bytes),
      status: String(r.status),
      reason: r.reason ? String(r.reason) : "",
      payment: r.payment_id ? String(r.payment_id) : null,
      at: r.created_at,
      reviewedAt: r.reviewed_at,
      reviewer: r.reviewer ? String(r.reviewer) : null,
    })),
  });
});

/** { rate ("2.5": a percent, or "" for the default), payHours, graceDays, silver, gold, black (each a whole number, or
    "" / null for the default), myPassword }. The cards, with the defaults filling the empty ones, must go up
    (Silver < Gold < Black). A new rate or hours to pay applies to orders placed from now on. */
export const PUT = staffRoute("billing", async (req, staff, ctx) => {
  const id = await shopId(ctx);
  if (!id) return notFound();
  const b = await body(req);
  if (!b) return answer({ result: "invalid" }, 400);
  const empty = (v: unknown) => v === null || v === undefined || (typeof v === "string" && v.trim() === "");
  const next: Partial<Record<Field, number | null>> = {};
  const bad: string[] = [];
  const read = (f: Field, raw: unknown, check: (v: unknown) => number | null) => {
    if (empty(raw)) next[f] = null;
    else {
      const n = check(raw);
      if (n === null) bad.push(f);
      else next[f] = n;
    }
  };
  read("rateBp", b.rate, rateBpOf);
  read("payHours", b.payHours, (v) => wholeIn(v, LIMITS.payHoursMin, LIMITS.payHoursMax));
  read("graceDays", b.graceDays, (v) => wholeIn(v, 0, LIMITS.graceDaysMax));
  read("silver", b.silver, (v) => wholeIn(v, 1, LIMITS.levelMax));
  read("gold", b.gold, (v) => wholeIn(v, 1, LIMITS.levelMax));
  read("black", b.black, (v) => wholeIn(v, 1, LIMITS.levelMax));
  if (bad.length) return answer({ result: "invalid", fields: bad }, 400);
  const d: CommissionSettings = await readSetting("commission");
  const lv = (f: "silver" | "gold" | "black") => next[f] ?? d[f];
  if (!okLevels(lv("silver"), lv("gold"), lv("black"))) return answer({ result: "invalid", fields: ["levels"] }, 400);
  const refused = await passwordAgain(req, staff, b.myPassword, "shop.commission");
  if (refused) return refused;

  const c = await (await db()).connect();
  try {
    await c.query("BEGIN");
    const was = await c.query(`SELECT rate_bp, pay_hours, grace_days, level_silver, level_gold, level_black FROM shop_commission WHERE account_id = $1 FOR UPDATE`, [id]);
    const before = Object.fromEntries(FIELDS.map((f) => [f, was.rows[0]?.[COLUMN[f]] ?? null]));
    const after = Object.fromEntries(FIELDS.map((f) => [f, next[f] ?? null]));
    /* his orders placed before keep the rate and hours they had (the store's own then, else the default) */
    if (before.rateBp !== after.rateBp || before.payHours !== after.payHours) await keepOrderTerms(c, d, id);
    await c.query(
      `INSERT INTO shop_commission (account_id, rate_bp, pay_hours, grace_days, level_silver, level_gold, level_black, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
       ON CONFLICT (account_id) DO UPDATE SET rate_bp = $2, pay_hours = $3, grace_days = $4, level_silver = $5, level_gold = $6, level_black = $7,
                                              updated_by = $8, updated_at = now()`,
      [id, after.rateBp, after.payHours, after.graceDays, after.silver, after.gold, after.black, staff.id],
    );
    await audit(req, staff.id, "shop.commission", { type: "shop", id }, null, { before, after, store: await shopNameOf(id) }, c);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  return answer({ result: "ok" });
});
