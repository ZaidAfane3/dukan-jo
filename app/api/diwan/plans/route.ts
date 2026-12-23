import { PLAN_STATES, planStateOf, renewalOf, type PlanId, type PlansSetting, type PlanState } from "@/components/plans";
import { answer } from "@/server/auth";
import { db } from "@/server/db";
import { pausedSinceSql } from "@/server/planRenewals";
import { readSetting } from "@/server/settings";
import { freeStartOf, prepareShops, SHOP_LIST_COLUMNS, shopListSql } from "@/server/shops";
import { staffRoute } from "@/server/staff";
import { storeToday } from "@/components/jordanTime";

export const dynamic = "force-dynamic";

const PAGE = 50;

/* newest first, but the stores that wait for something by how long they have: the days that end first, the longest paused
   or past their paid day first (paused: the free start's and the paid plans' together, by when their orders paused) */
const orderOf = (state: PlanState | undefined, plans: PlansSetting): string => {
  if (state === "choosing") return "s.free_used_at";
  if (state === "paused") return pausedSinceSql(plans, "s");
  return state === "ending" || state === "overdue" ? "s.plan_paid_until" : "s.created_at DESC";
};

/* Diwan's Plans page: the stores by where they stand with their plan (components/plans.ts PLAN_STATES), with their free
   orders used, their days left and their paid-until date. Changing one is on the store's own page
   (shops/[id]/plan, which asks for the password). */
export const GET = staffRoute("billing", async (req) => {
  await prepareShops();
  const p = req.nextUrl.searchParams;
  const page = Math.max(1, Math.min(10_000, Number.parseInt(p.get("page") ?? "1", 10) || 1));
  const plans: PlansSetting = await readSetting("plans");
  const asked = p.get("state") ?? "";
  const state = PLAN_STATES.find((x) => x === asked);
  const only = new URLSearchParams();
  if (state) only.set("plan", state);
  const q = p.get("q")?.trim();
  if (q) only.set("q", q);
  const { sql, params } = shopListSql(only, plans);
  const order = orderOf(state, plans);
  const pool = await db();
  const [rows, count] = await Promise.all([
    pool.query(`SELECT ${SHOP_LIST_COLUMNS} ${sql} ORDER BY ${order}, s.account_id DESC LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, params),
    pool.query(`SELECT count(*)::int AS n ${sql}`, params),
  ]);
  const now = Date.now();
  const today = storeToday();
  return answer({
    result: "ok",
    rows: rows.rows.map((r) => {
      const free = freeStartOf(r, plans, now);
      const renewal = renewalOf(plans, { plan: r.plan, since: null, paidUntil: r.plan_paid_until }, today);
      return { id: r.id, name: r.name, owner: r.owner, plan: r.plan as PlanId | null, state: planStateOf(r.plan, free, renewal), free, renewal, paidUntil: r.plan_paid_until, overdue: r.overdue };
    }),
    total: count.rows[0].n,
    page,
    pages: Math.max(1, Math.ceil(count.rows[0].n / PAGE)),
  });
});
