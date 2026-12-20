import { answer, readJson } from "@/server/auth";
import { seal } from "@/server/crypto";
import { db } from "@/server/db";
import { documentId } from "@/server/documents";
import { notify } from "@/server/notify";
import { filsOf, resultOf } from "@/server/objections";
import { notFound, reasonOf, shopId, shopNameOf } from "@/server/shopActions";
import { audit, staffRoute } from "@/server/staff";
import { passwordAgain } from "@/server/staffConfirm";
import type { ObjectionDecision } from "@/components/commission";

export const dynamic = "force-dynamic";

const DECISIONS: ObjectionDecision[] = ["waive", "correct", "keep"];

/* A merchant's objection to the commission, answered on the store's Diwan page («أرسل الرد»):
   { decisions: [{ n, decision ("waive" | "correct" | "keep"), corrected? }], note?, myPassword }.
   Every disputed order gets a decision: waive (no commission on it), correct (`corrected`, the commission it owes
   instead, in JOD: never more than Bastah counted on it, or the answer is 400 "too-high" with those orders' numbers, so
   25 typed for 2.5 never raises what he owes under an "accepted") or keep (as Bastah counted it; its time to pay runs again from where it stopped). The note is what
   the merchant reads with the answer: required (5 to 500 characters) when any order is kept, optional otherwise. The
   orders themselves are never changed: the ledger reads the decisions (server/commission.ts). The merchant's bell says
   accepted / partly accepted / turned down, linking to his Wallet. Only an open case; one answered already is 409
   "answered". Diwan's objection switch does not matter here: an open case is always answered. */
export const POST = staffRoute("billing", async (req, staff, ctx) => {
  const id = await shopId(ctx);
  const oid = documentId(ctx.params.oid);
  if (!id || !oid) return notFound();
  const b = await readJson(req, 16_000);
  const list = Array.isArray(b?.decisions) ? (b.decisions as unknown[]) : null;
  if (!list || !list.length) return answer({ result: "invalid", fields: ["decisions"] }, 400);
  const asked = new Map<number, { decision: ObjectionDecision; corrected: number | null }>();
  for (const x of list) {
    const r = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    const n = Number(r.n);
    const decision = DECISIONS.includes(r.decision as ObjectionDecision) ? (r.decision as ObjectionDecision) : null;
    const corrected = decision === "correct" ? filsOf(r.corrected) : null;
    if (!Number.isInteger(n) || !decision || (decision === "correct" && corrected === null) || asked.has(n)) return answer({ result: "invalid", fields: ["decisions"] }, 400);
    asked.set(n, { decision, corrected });
  }
  const kept = [...asked.values()].some((d) => d.decision === "keep");
  const typed = typeof b?.note === "string" && b.note.trim() ? reasonOf(b.note) : null;
  if ((kept && !typed) || (typeof b?.note === "string" && b.note.trim() && !typed)) return answer({ result: "invalid", fields: ["note"] }, 400);
  const refused = await passwordAgain(req, staff, b?.myPassword, "shop.objection_answer");
  if (refused) return refused;

  const c = await (await db()).connect();
  let result: ReturnType<typeof resultOf>;
  let number: number;
  try {
    await c.query("BEGIN");
    const { rows } = await c.query(`SELECT id, status FROM commission_objections WHERE public_id = $1 AND account_id = $2 FOR UPDATE`, [oid, id]);
    const o = rows[0] as { id: string; status: string } | undefined;
    if (!o) {
      await c.query("ROLLBACK");
      return notFound();
    }
    if (o.status !== "open") {
      await c.query("ROLLBACK");
      return answer({ result: "answered" }, 409);
    }
    const lines = (await c.query(`SELECT order_id, number, fee FROM commission_objection_orders WHERE objection_id = $1`, [o.id])).rows;
    /* one decision for each disputed order, no more and no fewer */
    if (lines.length !== asked.size || lines.some((l) => !asked.has(Number(l.number)))) {
      await c.query("ROLLBACK");
      return answer({ result: "invalid", fields: ["decisions"] }, 400);
    }
    /* a corrected commission is a lower one: above the order's own fee it would raise what he owes */
    const tooHigh = lines
      .filter((l) => {
        const d = asked.get(Number(l.number));
        return d?.decision === "correct" && (d.corrected as number) > Number(l.fee);
      })
      .map((l) => Number(l.number));
    if (tooHigh.length) {
      await c.query("ROLLBACK");
      return answer({ result: "too-high", fields: ["decisions"], orders: tooHigh }, 400);
    }
    for (const l of lines) {
      const d = asked.get(Number(l.number)) as { decision: ObjectionDecision; corrected: number | null };
      await c.query(`UPDATE commission_objection_orders SET decision = $3, corrected = $4 WHERE objection_id = $1 AND order_id = $2`, [
        o.id,
        l.order_id,
        d.decision,
        d.decision === "correct" ? (d.corrected as number).toFixed(3) : null,
      ]);
    }
    const decisions = [...asked.values()].map((d) => d.decision);
    result = resultOf(decisions);
    number = Number(o.id);
    await c.query(`UPDATE commission_objections SET status = 'answered', result = $2, answer = $3, reviewed_by = $4, reviewed_at = now() WHERE id = $1`, [
      o.id,
      result,
      typed ? seal(typed) : null,
      staff.id,
    ]);
    const count = (k: ObjectionDecision) => decisions.filter((d) => d === k).length;
    await audit(req, staff.id, "shop.objection_answer", { type: "shop", id }, typed, {
      case: String(o.id),
      result,
      waived: count("waive"),
      corrected: count("correct"),
      kept: count("keep"),
      store: await shopNameOf(id, c),
    }, c);
    await notify(id, "objectionAnswered", { case: String(o.id), result }, c);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  return answer({ result: "ok", answer: { case: number, result } });
});
