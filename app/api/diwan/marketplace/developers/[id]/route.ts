import type { NextRequest } from "next/server";
import { answer, readJson } from "@/server/auth";
import { changedMeanwhile, sameValue } from "@/server/sameSetting";
import { audit, staffRoute } from "@/server/staff";
import { inTransaction } from "@/server/tickets";
import { cleanDeveloper } from "../../shape";
import { emailKey, seal } from "@/server/crypto";

export const dynamic = "force-dynamic";

/** Changes a developer (all fields at once, as the form sends them). Answers: "ok", "taken", "invalid", "missing",
    "changed" (409, with the fields saved now: `was`, what the form was filled from, is not them any more). */
export const PATCH = staffRoute("marketplace", async (req: NextRequest, me, { params }) => {
  const id = /^\d{1,18}$/.test(params.id ?? "") ? params.id : null;
  const body = await readJson(req, 8_000);
  const d = cleanDeveloper(body);
  if (!id || !d) return answer({ result: "invalid" }, 400);
  let out: { now: Record<string, unknown>; saved: boolean } | null;
  try {
    out = await inTransaction(async (c) => {
      const { rows } = await c.query(`SELECT name, email, company, status, share_pct::float AS "sharePct" FROM developers WHERE id = $1 FOR UPDATE`, [id]);
      if (!rows[0]) return null;
      if (changedMeanwhile(body!.was, rows[0])) return { now: rows[0], saved: false };
      await c.query(`UPDATE developers SET name = $2, email = $3, company = $4, status = $5, share_pct = $6, email_hash = $7 WHERE id = $1`, [
        id, seal(d.name), seal(d.email), seal(d.company), d.status, d.sharePct, emailKey(d.email),
      ]);
      return { now: rows[0], saved: true };
    });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return answer({ result: "taken" }, 409);
    throw e;
  }
  if (!out) return answer({ result: "missing" }, 404);
  /* the same save sent again after a lost answer is already there: ok */
  if (!out.saved) return sameValue(d, out.now) ? answer({ result: "ok" }) : answer({ result: "changed", now: out.now }, 409);
  await audit(req, me.id, "marketplace.developer_change", { type: "developer", id }, null, { before: out.now, after: d });
  return answer({ result: "ok" });
});
