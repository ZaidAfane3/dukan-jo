import { storeToday } from "@/components/records";
import { allows, freeStart, isPlanId, pictureBytes, planNow, PLAN_FEATURES, PLAN_IDS, planWith, planWithMore, reportsFrom, type PlanFeature, type PlanId, type PlanNumbers, type MerchantPlan, type PlansSetting } from "@/components/plans";
import { db } from "./db";
import { readSetting, type Reader } from "./settings";
import { REAL_STORE_ORDER } from "./shops";

/* The plan each store is on (components/plans.ts), read where the server adds, sends or shows something a plan decides.
   A caller holding a connection (a transaction, a lock) passes it as `q`: never a second one from the pool then
   (server/settings.ts Reader). Read each time, so a change in Diwan counts at once. */

export type StorePlan = {
  /** the plan he has (the one given, else Diwan's fallback) and the one whose limits count now (components/plans.ts planNow) */
  plan: PlanId;
  active: PlanId;
  /** whether somebody gave it to him (false: the free start) */
  given: boolean;
  since: string | null;
  paidUntil: string | null;
  overdue: boolean;
  limits: PlanNumbers;
  setting: PlansSetting;
};

/** A store's plan now */
export async function planOf(accountId: string, q?: Reader): Promise<StorePlan> {
  const on = q ?? (await db());
  const setting = await readSetting("plans", on);
  const { rows } = await on.query(`SELECT plan, plan_since::text AS plan_since, plan_paid_until::text AS plan_paid_until FROM shops WHERE account_id = $1`, [accountId]);
  const r = rows[0] ?? {};
  const row = { plan: isPlanId(r.plan) ? r.plan : null, since: (r.plan_since as string | null) ?? null, paidUntil: (r.plan_paid_until as string | null) ?? null };
  const now = planNow(setting, row, storeToday());
  return { ...now, given: row.plan !== null, since: row.since, paidUntil: row.paidUntil, limits: setting.plans[now.active], setting };
}

/** Whether a store's plan has a feature now */
export const planHas = (p: StorePlan, feature: PlanFeature): boolean => allows(p.setting, p.active, feature);

/** What a route answers (403) when the plan doesn't have a feature: the lowest plan that has it */
export const planRefusal = (p: StorePlan, feature: PlanFeature) => ({ result: "plan" as const, feature, plan: planWith(p.setting, feature) });

/** The plan whose limits count now, as SQL over a shops row (the same rule as components/plans.ts planNow), for a query
    over many stores. Only fixed words go into the text. */
export function activePlanSql(s: PlansSetting, shop: string): string {
  const own = `COALESCE(${shop}.plan, '${s.fallback}')`;
  return s.overdue === "basic" ? `CASE WHEN ${shop}.plan_paid_until < ${JORDAN_TODAY} THEN 'basic' ELSE ${own} END` : own;
}
/** Today in Jordan, in SQL */
export const JORDAN_TODAY = `(now() AT TIME ZONE 'Asia/Amman')::date`;

/** The most automatic reminders a cart gets by its store's plan, as SQL over a shops row */
export const planRemindersSql = (s: PlansSetting, shop: string): string =>
  `(CASE ${activePlanSql(s, shop)} ${PLAN_IDS.map((p) => `WHEN '${p}' THEN ${Number(s.plans[p].cartReminders)}`).join(" ")} END)`;

/* ---------------- products ---------------- */

type Item = Record<string, unknown>;
const isItem = (x: unknown): x is Item => !!x && typeof x === "object" && !Array.isArray(x);
const listOf = (text: string | null): unknown[] | null => {
  if (text === null) return [];
  try {
    const v: unknown = JSON.parse(text);
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
};
/* a product in the bin (deletedAt) takes no place (server/shops.ts productCount) */
const inStore = (p: unknown): p is Item => isItem(p) && p.deletedAt == null;

/** How many products a saved list has in the store */
export const productsIn = (text: string | null): number => (listOf(text) ?? []).filter(inStore).length;

/** A save of the products kept within the plan (app/api/store, under the store's lock): `stored` is the list the server
    has. A list over the limit is kept whole when it adds nothing: what he has stays, and he edits and deletes it freely.
    What goes over by adding (new products, or ones taken back out of the bin) is kept in the bin instead, the last ones
    in the list first, so nothing he typed is lost; he takes them out once there is room. Null: the list is kept as sent. */
export function productsWithin(stored: string | null, sent: string, limit: number, now = Date.now()): { value: string; held: number } | null {
  const next = listOf(sent);
  if (!next) return null;
  const over = next.filter(inStore).length - limit;
  if (over <= 0) return null;
  const had = new Set((listOf(stored) ?? []).filter(inStore).map((p) => String(p.id)));
  const seen = new Set<string>();
  const added: unknown[] = [];
  for (const p of next) {
    if (!inStore(p)) continue;
    const id = String(p.id);
    /* a second product under an id that was in the store is an added one too */
    if (!had.has(id) || seen.has(id)) added.push(p);
    seen.add(id);
  }
  /* he also deleted some in the same save: only what is over the limit now is held */
  const held = new Set(added.slice(-Math.min(over, added.length)));
  if (!added.length) return null;
  return { value: JSON.stringify(next.map((p) => (held.has(p) ? { ...(p as Item), deletedAt: now } : p))), held: held.size };
}

/* ---------------- the next-order code and the background video ---------------- */

/* a next-order coupon (components/records.ts Coupon type 3) that is on */
const nextOrderOn = (c: unknown): c is Item => isItem(c) && c.type === 3 && c.active === true;

/** A save of the coupons while the plan has no next-order code: a next-order coupon that is new, or was off, is kept
    switched off. One that was already on stays as it is (its orders just get no new promise: server/storeOrders.ts).
    Null: kept as sent. */
export function nextCouponsOff(stored: string | null, sent: string): string | null {
  const next = listOf(sent);
  if (!next) return null;
  const on = new Set((listOf(stored) ?? []).filter(nextOrderOn).map((c) => String(c.id)));
  let changed = false;
  const kept = next.map((c) => {
    if (!nextOrderOn(c) || on.has(String(c.id))) return c;
    changed = true;
    return { ...c, active: false };
  });
  return changed ? JSON.stringify(kept) : null;
}

/** A save of the design while the plan has no background video: a video put behind the page now is not kept, and the page
    keeps the background it had. The video it already had stays. Null: kept as sent. */
export function backgroundVideoOff(stored: string | null, sent: string): string | null {
  const read = (t: string | null): Item | null => {
    try {
      const v: unknown = t === null ? null : JSON.parse(t);
      return isItem(v) ? v : null;
    } catch {
      return null;
    }
  };
  const design = read(sent);
  const bg = design?.pageBackground;
  if (!design || !isItem(bg) || bg.kind !== "video") return null;
  const before = read(stored)?.pageBackground;
  if (isItem(before) && before.kind === "video" && before.media === bg.media) return null;
  return JSON.stringify({ ...design, pageBackground: isItem(before) ? before : { ...bg, kind: "none", media: "" } });
}

/* ---------------- what he used ---------------- */

/** The campaign emails a store used this calendar month in Jordan: every reader of a campaign still going out, and what
    really went out of a finished one. `q`: the connection to read through (the start of a campaign holds a lock). */
export async function campaignEmailsUsed(accountId: string, q: Reader): Promise<number> {
  const { rows } = await q.query(
    `SELECT COALESCE(sum(CASE WHEN status = 'sending' THEN recipients ELSE sent END), 0)::int AS used
       FROM store_campaigns WHERE account_id = $1 AND channel = 'email'
        AND started_at >= date_trunc('month', now() AT TIME ZONE 'Asia/Amman') AT TIME ZONE 'Asia/Amman'`,
    [accountId],
  );
  return Number(rows[0]?.used) || 0;
}

/** The orders that use up the free start: the ones customers placed on the store's page, counted as Diwan and the
    merchant's Home count them (server/shops.ts REAL_STORE_ORDER): a cash order whatever its status, a cancelled one too;
    a card or CliQ one once its payment was received. Never the orders the merchant added himself. */
export async function customerOrders(accountId: string, q: Reader): Promise<number> {
  const { rows } = await q.query(`SELECT count(*)::int AS n FROM store_orders o WHERE o.account_id = $1 AND ${REAL_STORE_ORDER()}`, [accountId]);
  return Number(rows[0]?.n) || 0;
}

/** The first Jordan month his reports go back to ("2026-10"), or null for all of them */
export const reportsStart = (p: StorePlan): string | null => reportsFrom(p.limits.reportMonths, storeToday());

/** What the merchant's pages show of his plan (GET /api/plan) */
export async function planForMerchant(accountId: string): Promise<MerchantPlan> {
  const pool = await db();
  const p = await planOf(accountId);
  const [products, media, emails, orders] = await Promise.all([
    pool.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-products'`, [accountId]),
    pool.query(`SELECT COALESCE(sum(bytes), 0)::bigint AS total FROM media WHERE account_id = $1`, [accountId]),
    campaignEmailsUsed(accountId, pool),
    p.given ? 0 : customerOrders(accountId, pool),
  ]);
  const each = <T>(f: (x: PlanFeature) => T) => Object.fromEntries(PLAN_FEATURES.map((x) => [x, f(x)])) as Record<PlanFeature, T>;
  return {
    plan: p.plan,
    active: p.active,
    /* the free start, null once he has a plan */
    free: freeStart(p.setting, p.given, orders),
    price: p.setting.plans[p.plan].price,
    /* what the cheapest plan costs, for the free start's words */
    fromPrice: p.setting.plans.basic.price,
    since: p.since,
    paidUntil: p.paidUntil,
    overdue: p.overdue,
    limits: p.limits,
    pictureBytes: pictureBytes(p.setting, p.active),
    reportsFrom: reportsStart(p),
    features: each((f) => planHas(p, f)),
    /* the plan to ask for: the lowest with each feature, and the next with more of each number */
    from: each((f) => planWith(p.setting, f)),
    more: {
      products: planWithMore(p.setting, p.active, "products"),
      pictureMb: planWithMore(p.setting, p.active, "pictureMb"),
      campaignEmails: planWithMore(p.setting, p.active, "campaignEmails"),
      cartReminders: planWithMore(p.setting, p.active, "cartReminders"),
    },
    used: { products: productsIn((products.rows[0]?.value as string | undefined) ?? null), pictureBytes: Number(media.rows[0]?.total) || 0, campaignEmails: emails },
  };
}
