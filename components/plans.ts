/* Bastah's plans (owner, 22 Dec 2026): Basic, Growth and Pro. The one place that says what each plan has, for the server
   and the pages alike: no React, no database.

   - The prices and numbers are Diwan's (platform setting "plans", PLANS_DEFAULT until saved); which features each plan
     has too (`features`). A number of 0 means the plan does not have that feature at all.
   - Which plan a store is on: shops.plan / plan_since / plan_paid_until (server/schema.ts), read by server/plans.ts.
     A store nobody gave a plan is on the free start (owner, 22 Dec 2026): Diwan's `fallback` plan's features, and its
     first `freeOrders` orders are free. Then he has `chooseDays` days to choose a plan while his store keeps selling;
     with none chosen by then, new customer orders pause (server/freeStart.ts) until staff give him a plan. Everything
     else stays open to him, and his store and products stay visible.
   - Every limit is checked on the server. The pages use the same rules only to say it before he tries.
   - A lower plan, or a paid one whose date has passed, never deletes or hides anything he made and never stops his
     customers ordering: a lower plan only stops him from adding more, and what sends by itself pauses and says why.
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
  /** the first plan that has each feature (the plans above it have it too) */
  features: Record<FixedFeature, PlanId>;
  /** how many of its first orders are free before it is asked to choose a plan */
  freeOrders: number;
  /** the days it then has to choose one, before new customer orders pause */
  chooseDays: number;
  /** when "paid until" has passed: "pause" keeps the store selling for `graceDays` more days, then pauses new customer
      orders until a payment is recorded (owner, 22 Dec 2026); "notice" locks nothing (he sees a notice, Diwan lists the
      store); "basic" gives him Basic's features and limits */
  overdue: "pause" | "notice" | "basic";
  /** from how many days before the last paid day he is told every day to renew */
  warnDays: number;
  /** how many days the store keeps selling after it (with "pause") */
  graceDays: number;
};

export const PLANS_DEFAULT: PlansSetting = {
  plans: {
    basic: { price: 9.99, products: 100, pictureMb: 250, campaignEmails: 0, cartReminders: 0, reportMonths: 3 },
    growth: { price: 19.99, products: 1_000, pictureMb: 1_000, campaignEmails: 5_000, cartReminders: 1, reportMonths: 0 },
    pro: { price: 39.99, products: 2_000, pictureMb: 3_000, campaignEmails: 40_000, cartReminders: 3, reportMonths: 0 },
  },
  /* the free start has Basic's features and limits (owner, 22 Dec 2026) */
  fallback: "basic",
  features: {
    ownDomain: "growth",
    instagram: "growth",
    backInStock: "growth",
    nextOrder: "growth",
    backgroundVideo: "growth",
    reportProfit: "growth",
    busiestTimes: "growth",
    reportFiles: "growth",
    priority: "pro",
  },
  freeOrders: 5,
  chooseDays: 3,
  overdue: "pause",
  warnDays: 3,
  graceDays: 7,
};

/** The most free orders Diwan can set (at least 1) */
export const FREE_ORDERS_MAX = 1_000;
/** The most days to choose a plan Diwan can set (at least 1) */
export const CHOOSE_DAYS_MAX = 365;
/** The most warning days and days after the end Diwan can set */
export const WARN_DAYS_MAX = 30;
export const GRACE_DAYS_MAX = 90;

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

/** The features a plan has or not by itself; the others follow from its numbers (allows) */
export type FixedFeature = Exclude<PlanFeature, "campaigns" | "cartReminders" | "reportHistory">;
export const FIXED_FEATURES = PLAN_FEATURES.filter((f): f is FixedFeature => f !== "campaigns" && f !== "cartReminders" && f !== "reportHistory");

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
      return rank(plan) >= rank(s.features[feature]);
  }
}

/** The lowest plan that has a feature, or null when none has it (Diwan set its number to 0 everywhere) */
export const planWith = (s: PlansSetting, feature: PlanFeature): PlanId | null => PLAN_IDS.find((p) => allows(s, p, feature)) ?? null;

/** The lowest plan above `plan` with more of a number, or null: what to ask for when he reached it */
export const planWithMore = (s: PlansSetting, plan: PlanId, key: "products" | "pictureMb" | "campaignEmails" | "cartReminders"): PlanId | null =>
  PLAN_IDS.find((p) => rank(p) > rank(plan) && s.plans[p][key] > s.plans[plan][key]) ?? null;

/** A store's plan as saved (dates "2026-12-31", Jordan days; plan null: nobody gave it one) */
export type StorePlanRow = {
  plan: PlanId | null;
  since: string | null;
  paidUntil: string | null;
  /** when its last free order came (ISO), and how many free orders there were then; null: not yet */
  freeUsedAt?: string | null;
  freeUsedOf?: number | null;
};

/** "Paid until" is the last day paid for: overdue from the day after it. A store with no date is never overdue. */
export const planOverdue = (paidUntil: string | null, today: string): boolean => paidUntil !== null && today > paidUntil;

/** The plan a store has, and the one whose limits count now (`active`: Basic when overdue and Diwan chose that) */
export function planNow(s: PlansSetting, row: StorePlanRow, today: string): { plan: PlanId; active: PlanId; overdue: boolean } {
  const plan = row.plan ?? s.fallback;
  const overdue = planOverdue(row.paidUntil, today);
  return { plan, active: overdue && s.overdue === "basic" ? "basic" : plan, overdue };
}

const dayAt = (d: string) => Date.parse(`${d}T00:00:00Z`);
const daysBetween = (from: string, to: string) => Math.round((dayAt(to) - dayAt(from)) / 86_400_000);
const addDays = (d: string, n: number) => new Date(dayAt(d) + n * 86_400_000).toISOString().slice(0, 10);

/** Where a store stands near and past the last paid day of its plan */
export type Renewal = {
  /** "ending": its last paid day is near, or today; "late": it passed and the store still sells; "paused": new customer
      orders are paused until a payment is recorded */
  state: "ending" | "late" | "paused";
  /** whole days until the last paid day (0: today is the last one; below 0: days since) */
  left: number;
  /** the first day new orders are paused ("2027-01-19"); null: Diwan pauses nothing */
  stopsOn: string | null;
};

/** Null while there is nothing to say: no plan, no paid-until date, or more than `warnDays` days left */
export function renewalOf(s: PlansSetting, row: StorePlanRow, today: string): Renewal | null {
  if (row.plan === null || row.paidUntil === null) return null;
  const left = daysBetween(today, row.paidUntil);
  if (left > s.warnDays) return null;
  const stopsOn = s.overdue === "pause" ? addDays(row.paidUntil, s.graceDays + 1) : null;
  return { state: left >= 0 ? "ending" : stopsOn !== null && today >= stopsOn ? "paused" : "late", left, stopsOn };
}

/** What he is told today, as a key that changes when there is something new to say, or null on a quiet day: every day
    before the end; the first day after it and every one of the last `warnDays` before orders pause; the pause */
export function renewalStep(s: PlansSetting, r: Renewal): string | null {
  if (r.state !== "late") return r.state === "ending" ? `ending ${r.left}` : "paused";
  if (r.stopsOn === null) return "late";
  const toStop = s.graceDays + 1 + r.left;
  return r.left === -1 || toStop <= s.warnDays ? `late ${toStop}` : null;
}

/** The free start of a store nobody gave a plan */
export type FreeStart = {
  /** how many of its free orders it used (never more than there are) */
  used: number;
  total: number;
  /** all of them are used */
  done: boolean;
  /** when its days to choose a plan end (ISO); null until the last free order is recorded */
  endsAt: string | null;
  /** they ended: new customer orders are paused until it has a plan */
  paused: boolean;
};

/** Where a store is on its free start, or null for a store with a plan. The day its last free order came is saved once
    (`freeUsedAt`), so an order cancelled or deleted later moves nothing. It counts while Diwan's number of free orders is
    not above the one it was saved for (`freeUsedOf`): a higher number gives the store the extra orders, then new days. */
export function freeStart(s: PlansSetting, row: StorePlanRow, orders: number, now: number): FreeStart | null {
  if (row.plan !== null) return null;
  const at = row.freeUsedAt && (row.freeUsedOf ?? 0) >= s.freeOrders ? new Date(row.freeUsedAt).getTime() : null;
  const ends = at === null ? null : at + s.chooseDays * 86_400_000;
  const done = at !== null || orders >= s.freeOrders;
  return { used: done ? s.freeOrders : orders, total: s.freeOrders, done, endsAt: ends === null ? null : new Date(ends).toISOString(), paused: ends !== null && now >= ends };
}

/** Where a store stands, for Diwan's lists: its plan (ending soon, or past its paid day), or on the free start: free orders
    left, or its days to choose a plan running; "paused": its new orders are paused, after either */
export const PLAN_STATES = ["free", "choosing", "paused", ...PLAN_IDS, "ending", "overdue"] as const;
export type PlanState = (typeof PLAN_STATES)[number];
export const planStateOf = (plan: PlanId | null, free: FreeStart | null, renewal: Renewal | null): Exclude<PlanState, "overdue" | "ending"> =>
  free?.paused || renewal?.state === "paused" ? "paused" : (plan ?? (free?.done ? "choosing" : "free"));

/** The day of the month a plan is paid to (shops.plan_day), kept through shorter months, so paying month by month ends on
    the same day as paying all at once. It counts only while the saved date still agrees with it; else (none saved, an
    older row) it is the date's own day, or today's when the months start from today. */
export function planDayOf(paidUntil: string | null, today: string, planDay: number | null): number {
  const from = paidUntil !== null && paidUntil >= today ? paidUntil : today;
  const [y, m, d] = from.split("-").map(Number);
  const agrees = from === paidUntil && planDay !== null && planDay > d && planDay <= 31 && d === new Date(Date.UTC(y, m, 0)).getUTCDate();
  return agrees ? planDay : d;
}

/** `months` more on a "paid until" date: from that date, or from `today` when there is none or it has passed. The day of
    the month is `planDay` (planDayOf), or the month's last day when it has no such day: 31 January, 28 February, 31 March. */
export function extendPaidUntil(paidUntil: string | null, months: number, today: string, planDay: number | null = null): string {
  const from = paidUntil !== null && paidUntil >= today ? paidUntil : today;
  const [y, m] = from.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0));
  const day = Math.min(planDayOf(paidUntil, today, planDay), last.getUTCDate());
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
  if (!isObj(v) || !isObj(v.plans) || !isPlanId(v.fallback) || (v.overdue !== "pause" && v.overdue !== "notice" && v.overdue !== "basic")) return null;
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
  const days = v.chooseDays;
  if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > CHOOSE_DAYS_MAX) return null;
  /* saved before these two existed: the defaults */
  const { warnDays = PLANS_DEFAULT.warnDays, graceDays = PLANS_DEFAULT.graceDays } = v;
  if (typeof warnDays !== "number" || !Number.isInteger(warnDays) || warnDays < 1 || warnDays > WARN_DAYS_MAX) return null;
  if (typeof graceDays !== "number" || !Number.isInteger(graceDays) || graceDays < 0 || graceDays > GRACE_DAYS_MAX) return null;
  if (!isObj(v.features)) return null;
  const features = {} as Record<FixedFeature, PlanId>;
  for (const f of FIXED_FEATURES) {
    const from = v.features[f];
    if (!isPlanId(from)) return null;
    features[f] = from;
  }
  return { plans, features, fallback: v.fallback, freeOrders: free, chooseDays: days, overdue: v.overdue, warnDays, graceDays };
}

/** What the merchant's pages (GET /api/plan) and Diwan's page of a store show of its plan (server/plans.ts planForMerchant) */
export type MerchantPlan = {
  plan: PlanId;
  active: PlanId;
  /** the free start, null once he has a plan */
  free: FreeStart | null;
  price: number;
  /** the cheapest plan's price, for the free start's words */
  fromPrice: number;
  since: string | null;
  paidUntil: string | null;
  overdue: boolean;
  /** his plan ends soon, or ended (renewalOf) */
  renewal: Renewal | null;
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

/** All of it from the plans, the store's own row, its orders and what it used (the server's, and the tour's sample) */
export function merchantPlan(s: PlansSetting, row: StorePlanRow, today: string, orders: number, used: MerchantPlan["used"], now = Date.now()): MerchantPlan {
  const { plan, active, overdue } = planNow(s, row, today);
  const each = <T>(f: (x: PlanFeature) => T) => Object.fromEntries(PLAN_FEATURES.map((x) => [x, f(x)])) as Record<PlanFeature, T>;
  return {
    plan,
    active,
    free: freeStart(s, row, orders, now),
    price: s.plans[plan].price,
    fromPrice: s.plans.basic.price,
    since: row.since,
    paidUntil: row.paidUntil,
    overdue,
    renewal: renewalOf(s, row, today),
    limits: s.plans[active],
    pictureBytes: pictureBytes(s, active),
    reportsFrom: reportsFrom(s.plans[active].reportMonths, today),
    features: each((f) => allows(s, active, f)),
    from: each((f) => planWith(s, f)),
    more: {
      products: planWithMore(s, active, "products"),
      pictureMb: planWithMore(s, active, "pictureMb"),
      campaignEmails: planWithMore(s, active, "campaignEmails"),
      cartReminders: planWithMore(s, active, "cartReminders"),
    },
    used,
  };
}

/* ---------- words ---------- */

export const PLAN_NAMES: Record<PlanId, Record<Lang, string>> = {
  basic: { en: "Basic", ar: "الأساسية" },
  growth: { en: "Growth", ar: "النمو" },
  pro: { en: "Pro", ar: "الاحترافية" },
};
/** Each feature as the pages name it */
export const FEATURE_NAMES: Record<PlanFeature, Record<Lang, string>> = {
  campaigns: { en: "Campaigns", ar: "الحملات التسويقية" },
  cartReminders: { en: "Automatic cart reminders", ar: "التذكيرات التلقائية للسلات" },
  ownDomain: { en: "Your own domain", ar: "النطاق الخاص" },
  instagram: { en: "Instagram import", ar: "الاستيراد من إنستغرام" },
  backInStock: { en: "Back-in-stock emails", ar: "رسائل توفّر المنتج" },
  nextOrder: { en: "The next-order code", ar: "كود الطلب القادم" },
  backgroundVideo: { en: "The background video", ar: "فيديو الخلفية" },
  reportHistory: { en: "Older reports", ar: "التقارير الأقدم" },
  reportProfit: { en: "Costs and profit", ar: "التكاليف والربح" },
  busiestTimes: { en: "Your busiest times", ar: "أكثر الأوقات ازدحامًا" },
  reportFiles: { en: "Report files", ar: "ملفات التقارير" },
  priority: { en: "Priority support", ar: "أولوية الدعم" },
};

/** What an upgrade is asked for: a feature, more of a number, renewing, or choosing a first plan */
export const PLAN_ASKS = [...PLAN_FEATURES, "products", "pictures", "campaignEmails", "renew", "start"] as const;
export type PlanAsk = (typeof PLAN_ASKS)[number];
/** The Support page with a new ticket already written (components/Support.tsx): nothing is sent until he sends it */
export const askPlanHref = (about: PlanAsk, plan: PlanId | null): string => `/support?plan=${plan ?? "any"}&about=${about}`;
/** That ticket's words, or null for an address that is not one of ours */
export function planTicket(plan: string | null, about: string | null, lang: Lang): { subject: string; message: string } | null {
  if (!PLAN_ASKS.includes(about as PlanAsk) || !(plan === "any" || isPlanId(plan))) return null;
  const a = about as PlanAsk;
  const ar = lang === "ar";
  const to = isPlanId(plan) ? planPhrase(plan, lang) : null;
  if (a === "renew") return ar ? { subject: "تجديد باقتي", message: "أريد تجديد باقتي. كيف أدفع؟" } : { subject: "Renew my plan", message: "I want to renew my plan. How do I pay?" };
  /* the plan he chose on the pricing page is named, so staff know which one */
  if (a === "start" && isPlanId(plan)) {
    const name = planPhrase(plan, lang);
    return ar ? { subject: `اختيار ${name}`, message: `أريد ${name} لمتجري. كيف أشترك؟` } : { subject: `Choose ${name}`, message: `I want ${name} for my store. How do I subscribe?` };
  }
  if (a === "start") return ar ? { subject: "اختيار باقة لمتجري", message: "أريد اختيار باقة لمتجري. كيف أشترك؟" } : { subject: "Choose a plan for my store", message: "I want to choose a plan for my store. How do I subscribe?" };
  const what = isPlanFeature(a) ? FEATURE_NAMES[a][lang] : { products: { en: "More products", ar: "منتجات أكثر" }, pictures: { en: "More room for pictures", ar: "مساحة أكبر للصور" }, campaignEmails: { en: "More campaign emails", ar: "رسائل حملات أكثر" } }[a][lang];
  return ar
    ? { subject: to ? `الانتقال إلى ${to}` : "ترقية باقتي", message: `أريد الانتقال إلى ${to ?? "باقة أعلى"}. ما أحتاجه: ${what}.` }
    : { subject: to ? `Move to ${to}` : "Upgrade my plan", message: `I want to move to ${to ?? "a higher plan"}. What I need: ${what}.` };
}

/** The plan inside a sentence: "the Growth plan" / «باقة النمو» */
export const planPhrase = (plan: PlanId, lang: Lang): string =>
  lang === "ar" ? (plan === "growth" ? `باقة ${PLAN_NAMES.growth.ar}` : `الباقة ${PLAN_NAMES[plan].ar}`) : `the ${PLAN_NAMES[plan].en} plan`;
