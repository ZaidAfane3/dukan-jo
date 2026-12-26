import { GUIDE_PAGES } from "@/components/welcomeGuidePages";
import { answer, readJson, tooMany } from "@/server/auth";
import { db } from "@/server/db";
import { merchantRoute } from "@/server/tickets";

export const dynamic = "force-dynamic";

/* The welcome guide «جولة تعريفية» (components/welcomeGuideState.ts), opened by itself once per account (owner, 24 Dec 2026):
   what the account keeps of it (accounts.guide_step, guide_end, guide_ended_at, server/schema.ts).

   GET: { ask, step }: whether it still opens by itself, and the furthest step reached (null: none yet).
   POST { step, end? }: a step reached, or how it ended there: "done" or "skip". The step only grows, so a late answer
   never moves it back, and once ended nothing changes it: the first end is kept. Anything else: "invalid" (400). */

export const GET = merchantRoute(async (_req, me) => {
  const { rows } = await (await db()).query(`SELECT guide_step AS step, guide_ended_at IS NULL AS ask FROM accounts WHERE id = $1`, [me.id]);
  return answer({ result: "ok", ask: rows[0]?.ask === true, step: rows[0]?.step ?? null });
});

export const POST = merchantRoute(async (req, me) => {
  if (tooMany(req, "welcome-guide", 60, 15)) return answer({ result: "slow-down" }, 429);
  const { step, end } = (await readJson(req, 200)) ?? {};
  if (!Number.isInteger(step) || Number(step) < 1 || Number(step) > GUIDE_PAGES.length) return answer({ result: "invalid" }, 400);
  if (end !== undefined && end !== "done" && end !== "skip") return answer({ result: "invalid" }, 400);
  await (await db()).query(
    `UPDATE accounts SET guide_step = GREATEST(guide_step, $2::smallint), guide_end = $3::text, guide_ended_at = CASE WHEN $3::text IS NULL THEN NULL ELSE now() END
      WHERE id = $1 AND guide_ended_at IS NULL`,
    [me.id, step, end ?? null],
  );
  return answer({ result: "ok" });
});
