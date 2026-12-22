/* Bastah's plans (owner, 22 Dec 2026): Basic, Growth and Pro. The one place that says what each plan has, for the server
   and the pages alike: no React, no database.

   - The prices and numbers are Diwan's (platform setting "plans", PLANS_DEFAULT until saved); which features each plan
     has is written here (FEATURE_FROM). A number of 0 means the plan does not have that feature at all.
   - Which plan a store is on: shops.plan / plan_since / plan_paid_until (server/schema.ts), read by server/plans.ts.
     A store nobody gave a plan is on the free start (owner, 22 Dec 2026): Diwan's `fallback` plan's features, and its
     first `freeOrders` orders are free. Once they are used nothing locks: he is asked to choose a plan.
   - Every limit is checked on the server. The pages use the same rules only to say it before he tries.
   - A lower plan never deletes or hides anything he made and never stops his customers ordering: it only stops him from
     adding more, and what sends by itself pauses and says why.
   - No trial days and no fourth plan. Bastah Ship and WhatsApp messages are outside the plans. */

import type { Lang } from "./content";

export const PLAN_IDS = ["basic", "growth", "pro"] as const;
export type PlanId = (typeof PLAN_IDS)[number];
export const isPlanId = (v: unknown): v is PlanId => PLAN_IDS.includes(v as PlanId);

/** A plan's price (JOD a month) and its numbers, all changeable in Diwan */
export type PlanNumbers = {
  price: number;
  /** products in the store (deleted ones waiting in the bin don't count) */
  products: number;
  /** room for pictures and videos, in MB */
  pictureMb: number;
  /** campaign emails in a calendar month, Jordan time; 0: no campaigns */
  campaignEmails: number;
  /** automatic reminders for one abandoned cart, 0 to 3; 0: none */
  cartReminders: number;
  /** how many months back the reports go, this month included; 0: all of them */
  reportMonths: number;
};
export type PlanNumber = keyof PlanNumbers;

/** What Diwan saves (platform setting "plans") */
export type PlansSetting = {
  plans: Record<PlanId, PlanNumbers>;
  /** the features and limits of a store nobody has given a plan (the free start) */
  fallback: PlanId;
  /** how many of its first orders are free before it is asked to choose a plan */
  freeOrders: number;
  /** when "paid until" has passed: "notice" locks nothing (he sees a notice, Diwan lists the store); "basic" gives him
      Basic's features and limits until a payment is recorded */
  overdue: "notice" | "basic";
};

export const PLANS_DEFAULT: PlansSetting = {
  plans: {
    basic: { price: 9.99, products: 100, pictureMb: 250, campaignEmails: 0, cartReminders: 0, reportMonths: 3 },
    growth: { price: 19.99, products: 1_000, pictureMb: 1_000, campaignEmails: 5_000, cartReminders: 1, reportMonths: 0 },
    pro: { price: 39.99, products: 2_000, pictureMb: 3_000, campaignEmails: 40_000, cartReminders: 3, reportMonths: 0 },
  },
  /* not decided by the owner yet: nothing that works today locks by itself */
  fallback: "pro",
  freeOrders: 5,
  overdue: "notice",
};

/** The most free orders Diwan can set (at least 1) */
export const FREE_ORDERS_MAX = 1_000;

/** The most Diwan can set for each number */
export const PLAN_NUMBER_MAX: PlanNumbers = { price: 1_000, products: 20_000, pictureMb: 20_000, campaignEmails: 1_000_000, cartReminders: 3, reportMonths: 120 };

/** What a plan has or doesn't have */
export const PLAN_FEATURES = [
  "campaigns",
  "cartReminders",
  "ownDomain",
  "instagram",
  "backInStock",
  "nextOrder",
  "backgroundVideo",
  "reportHistory",
  "reportProfit",
  "busiestTimes",
  "reportFiles",
  "priority",
] as const;
export type PlanFeature = (typeof PLAN_FEATURES)[number];
export const isPlanFeature = (v: unknown): v is PlanFeature => PLAN_FEATURES.includes(v as PlanFeature);

/* the first plan that has each feature (the plans above it have it too). The ones decided by a number are not here. */
const FEATURE_FROM: Record<Exclude<PlanFeature, "campaigns" | "cartReminders" | "reportHistory">, PlanId> = {
  ownDomain: "growth",
  instagram: "growth",
  backInStock: "growth",
  nextOrder: "growth",
  backgroundVideo: "growth",
  reportProfit: "growth",
  busiestTimes: "growth",
  reportFiles: "growth",
  priority: "pro",
};

const rank = (p: PlanId) => PLAN_IDS.indexOf(p);

/** One of a plan's numbers */
export const limitOf = (s: PlansSetting, plan: PlanId, key: PlanNumber): number => s.plans[plan][key];

/** The room for pictures of a plan, in bytes (as components/mediaRules.ts counts: 1 MB is a million) */
export const pictureBytes = (s: PlansSetting, plan: PlanId): number => s.plans[plan].pictureMb * 1_000_000;

/** Whether a plan has a feature */
export function allows(s: PlansSetting, plan: PlanId, feature: PlanFeature): boolean {
  switch (feature) {
    case "campaigns":
      return s.plans[plan].campaignEmails > 0;
    case "cartReminders":
      return s.plans[plan].cartReminders > 0;
    case "reportHistory":
      return s.plans[plan].reportMonths === 0;
    default:
      return rank(plan) >= rank(FEATURE_FROM[feature]);
  }
}

/** The lowest plan that has a feature, or null when none has it (Diwan set its number to 0 everywhere) */
export const planWith = (s: PlansSetting, feature: PlanFeature): PlanId | null => PLAN_IDS.find((p) => allows(s, p, feature)) ?? null;

/** The lowest plan above `plan` with more of a number, or null: what to ask for when he reached it */
export const planWithMore = (s: PlansSetting, plan: PlanId, key: "products" | "pictureMb" | "campaignEmails" | "cartReminders"): PlanId | null =>
  PLAN_IDS.find((p) => rank(p) > rank(plan) && s.plans[p][key] > s.plans[plan][key]) ?? null;

/** A store's plan as saved (dates "2026-12-31", Jordan days; plan null: nobody gave it one) */
export type StorePlanRow = { plan: PlanId | null; since: string | null; paidUntil: string | null };

/** "Paid until" is the last day paid for: overdue from the day after it. A store with no date is never overdue. */
export const planOverdue = (paidUntil: string | null, today: string): boolean => paidUntil !== null && today > paidUntil;

/** The plan a store has, and the one whose limits count now (`active`: Basic when overdue and Diwan chose that) */
export function planNow(s: PlansSetting, row: StorePlanRow, today: string): { plan: PlanId; active: PlanId; overdue: boolean } {
  const plan = row.plan ?? s.fallback;
  const overdue = planOverdue(row.paidUntil, today);
  return { plan, active: overdue && s.overdue === "basic" ? "basic" : plan, overdue };
}

/** The free start of a store nobody gave a plan: how many of its free orders it used (never more than there are), and
    whether they are all used. null for a store with a plan. */
export function freeStart(s: PlansSetting, given: boolean, orders: number): { used: number; total: number; done: boolean } | null {
  return given ? null : { used: Math.min(orders, s.freeOrders), total: s.freeOrders, done: orders >= s.freeOrders };
}

/** `months` more on a "paid until" date: from that date, or from `today` when there is none or it has passed. The day of
    the month stays, or becomes the month's last day (31 January + 1 = 28 February). */
export function extendPaidUntil(paidUntil: string | null, months: number, today: string): string {
  const from = paidUntil !== null && paidUntil >= today ? paidUntil : today;
  const [y, m, d] = from.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0));
  const day = Math.min(d, last.getUTCDate());
  return `${last.getUTCFullYear()}-${String(last.getUTCMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** The first Jordan month ("2026-10") the reports of a plan go back to, or null for all of them */
export function reportsFrom(months: number, today: string): string | null {
  if (months <= 0) return null;
  const [y, m] = today.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - months, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/* ---------- checking what Diwan saves ---------- */

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Diwan's plans, checked: every number whole and within PLAN_NUMBER_MAX (a price has up to 3 decimals), at least one
    product, and no plan with less than the one below it. null when it can't be used; never rounded. */
export function cleanPlans(v: unknown): PlansSetting | null {
  if (!isObj(v) || !isObj(v.plans) || !isPlanId(v.fallback) || (v.overdue !== "notice" && v.overdue !== "basic")) return null;
  const plans = {} as Record<PlanId, PlanNumbers>;
  for (const id of PLAN_IDS) {
    const p = v.plans[id];
    if (!isObj(p)) return null;
    const out = {} as PlanNumbers;
    for (const k of Object.keys(PLAN_NUMBER_MAX) as PlanNumber[]) {
      const n = p[k];
      if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > PLAN_NUMBER_MAX[k]) return null;
      if (k === "price" ? Math.abs(n * 1000 - Math.round(n * 1000)) > 1e-6 : !Number.isInteger(n)) return null;
      out[k] = n;
    }
    if (out.products < 1 || out.pictureMb < 1 || out.price <= 0) return null;
    plans[id] = out;
  }
  for (const [low, high] of [["basic", "growth"], ["growth", "pro"]] as const) {
    for (const k of ["price", "products", "pictureMb", "campaignEmails", "cartReminders"] as const) if (plans[high][k] < plans[low][k]) return null;
    const months = (id: PlanId) => plans[id].reportMonths || Infinity;
    if (months(high) < months(low)) return null;
  }
  const free = v.freeOrders;
  if (typeof free !== "number" || !Number.isInteger(free) || free < 1 || free > FREE_ORDERS_MAX) return null;
  return { plans, fallback: v.fallback, freeOrders: free, overdue: v.overdue };
}

/** What the merchant's pages (GET /api/plan) and Diwan's page of a store show of its plan (server/plans.ts planForMerchant) */
export type MerchantPlan = {
  plan: PlanId;
  active: PlanId;
  /** the free start, null once he has a plan */
  free: { used: number; total: number; done: boolean } | null;
  price: number;
  /** the cheapest plan's price, for the free start's words */
  fromPrice: number;
  since: string | null;
  paidUntil: string | null;
  overdue: boolean;
  limits: PlanNumbers;
  pictureBytes: number;
  /** the first month his reports go back to ("2026-10"), null: all */
  reportsFrom: string | null;
  features: Record<PlanFeature, boolean>;
  /** the lowest plan with each feature, and the next one with more of each number */
  from: Record<PlanFeature, PlanId | null>;
  more: Record<"products" | "pictureMb" | "campaignEmails" | "cartReminders", PlanId | null>;
  used: { products: number; pictureBytes: number; campaignEmails: number };
};

/* ---------- words ---------- */

export const PLAN_NAMES: Record<PlanId, Record<Lang, string>> = {
  basic: { en: "Basic", ar: "الأساسية" },
  growth: { en: "Growth", ar: "النمو" },
  pro: { en: "Pro", ar: "الاحترافية" },
};
/** The plan inside a sentence: "the Growth plan" / «باقة النمو» */
export const planPhrase = (plan: PlanId, lang: Lang): string =>
  lang === "ar" ? (plan === "growth" ? `باقة ${PLAN_NAMES.growth.ar}` : `الباقة ${PLAN_NAMES[plan].ar}`) : `the ${PLAN_NAMES[plan].en} plan`;
