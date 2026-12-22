import { describe, expect, it } from "vitest";
import { allows, askPlanHref, cleanPlans, extendPaidUntil, planDayOf, FIXED_FEATURES, freeStart, limitOf, merchantPlan, planNow, planStateOf, planTicket, planWith, planWithMore, PLAN_IDS, PLANS_DEFAULT, renewalOf, renewalStep, reportsFrom, type PlansSetting, type StorePlanRow } from "./plans";

/* The plans' own rules (components/plans.ts), as the owner approved them on 22 Dec 2026 */

const row = (r: Partial<StorePlanRow> = {}): StorePlanRow => ({ plan: null, since: null, paidUntil: null, ...r });
const T0 = Date.parse("2026-12-22T12:00:00Z");
const DAY = 86_400_000;

describe("the approved split", () => {
  it("prices and limits", () => {
    expect(PLAN_IDS.map((p) => PLANS_DEFAULT.plans[p].price)).toEqual([9.99, 19.99, 39.99]);
    expect(PLAN_IDS.map((p) => limitOf(PLANS_DEFAULT, p, "products"))).toEqual([100, 1000, 2000]);
    expect(PLAN_IDS.map((p) => limitOf(PLANS_DEFAULT, p, "pictureMb"))).toEqual([250, 1000, 3000]);
    expect(PLAN_IDS.map((p) => limitOf(PLANS_DEFAULT, p, "campaignEmails"))).toEqual([0, 5000, 40000]);
    expect(PLAN_IDS.map((p) => limitOf(PLANS_DEFAULT, p, "cartReminders"))).toEqual([0, 1, 3]);
  });
  it("features: none of the extras on Basic, all but priority on Growth, all on Pro", () => {
    for (const f of FIXED_FEATURES) {
      expect(allows(PLANS_DEFAULT, "basic", f)).toBe(false);
      expect(allows(PLANS_DEFAULT, "growth", f)).toBe(f !== "priority");
      expect(allows(PLANS_DEFAULT, "pro", f)).toBe(true);
    }
    expect(allows(PLANS_DEFAULT, "basic", "campaigns")).toBe(false);
    expect(allows(PLANS_DEFAULT, "basic", "reportHistory")).toBe(false);
    expect(allows(PLANS_DEFAULT, "growth", "reportHistory")).toBe(true);
  });
  it("the plan to ask for", () => {
    expect(planWith(PLANS_DEFAULT, "instagram")).toBe("growth");
    expect(planWith(PLANS_DEFAULT, "priority")).toBe("pro");
    expect(planWithMore(PLANS_DEFAULT, "basic", "products")).toBe("growth");
    expect(planWithMore(PLANS_DEFAULT, "pro", "products")).toBe(null);
  });
  it("a feature Diwan moved counts at once", () => {
    const s: PlansSetting = { ...PLANS_DEFAULT, features: { ...PLANS_DEFAULT.features, instagram: "basic", nextOrder: "pro" } };
    expect(allows(s, "basic", "instagram")).toBe(true);
    expect(allows(s, "growth", "nextOrder")).toBe(false);
  });
});

describe("what Diwan saves", () => {
  it("takes the defaults, and refuses what can't be right", () => {
    expect(cleanPlans(PLANS_DEFAULT)).toEqual(PLANS_DEFAULT);
    const bad: unknown[] = [
      null,
      { ...PLANS_DEFAULT, freeOrders: 0 },
      { ...PLANS_DEFAULT, freeOrders: 2.5 },
      { ...PLANS_DEFAULT, chooseDays: 0 },
      { ...PLANS_DEFAULT, chooseDays: 366 },
      { ...PLANS_DEFAULT, fallback: "gold" },
      { ...PLANS_DEFAULT, warnDays: 0 },
      { ...PLANS_DEFAULT, graceDays: 91 },
      { ...PLANS_DEFAULT, features: { ...PLANS_DEFAULT.features, instagram: "gold" } },
      { ...PLANS_DEFAULT, features: undefined },
      { ...PLANS_DEFAULT, plans: { ...PLANS_DEFAULT.plans, basic: { ...PLANS_DEFAULT.plans.basic, products: 5000 } } },
      { ...PLANS_DEFAULT, plans: { ...PLANS_DEFAULT.plans, basic: { ...PLANS_DEFAULT.plans.basic, price: 9.9999 } } },
    ];
    for (const b of bad) expect(cleanPlans(b)).toBe(null);
  });
});

describe("a store's plan now", () => {
  it("none given: Diwan's plan; given: his own", () => {
    expect(planNow(PLANS_DEFAULT, row(), "2026-12-22")).toEqual({ plan: "basic", active: "basic", overdue: false });
    expect(planNow({ ...PLANS_DEFAULT, fallback: "pro" }, row(), "2026-12-22").active).toBe("pro");
    expect(planNow(PLANS_DEFAULT, row({ plan: "growth" }), "2026-12-22").active).toBe("growth");
  });
  it("past its paid date the plan stays his, unless Diwan chose Basic; the last paid day still counts", () => {
    const r = row({ plan: "pro", paidUntil: "2026-12-21" });
    expect(planNow(PLANS_DEFAULT, r, "2026-12-21").overdue).toBe(false);
    expect(planNow(PLANS_DEFAULT, r, "2026-12-22")).toEqual({ plan: "pro", active: "pro", overdue: true });
    expect(planNow({ ...PLANS_DEFAULT, overdue: "basic" }, r, "2026-12-22").active).toBe("basic");
  });
  it("paid until: months added from the date, or from today when it passed", () => {
    expect(extendPaidUntil("2027-01-31", 1, "2026-12-22")).toBe("2027-02-28");
    expect(extendPaidUntil("2026-11-01", 1, "2026-12-22")).toBe("2027-01-22");
    expect(extendPaidUntil(null, 12, "2026-12-22")).toBe("2027-12-22");
  });
  /* `n` payments of `each` months one after another, as the payment route saves them */
  const paid = (until: string | null, day: number | null, each: number, n: number, today: string) => {
    for (let i = 0; i < n; i++) [until, day] = [extendPaidUntil(until, each, today, day), planDayOf(until, today, day)];
    return until;
  };
  it("month by month keeps the day through shorter months", () => {
    let u: string | null = "2027-01-31";
    let day: number | null = 31;
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) [u, day] = [extendPaidUntil(u, 1, "2027-01-01", day), planDayOf(u, "2027-01-01", day)], seen.push(u);
    expect(seen).toEqual(["2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31"]);
  });
  it("12 payments of a month end with one of 12 (and 4 of 3, and 24 with 2 of 12), from every day of 2027 and 2028", () => {
    let n = 0;
    for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2029, 0, 1); t += DAY) {
      const d = new Date(t).toISOString().slice(0, 10);
      /* saved with its day, saved before the day was kept, and no date yet (from today) */
      for (const [until, day] of [[d, Number(d.slice(8))], [d, null], [null, null]] as const) {
        const once = paid(until, day, 12, 1, d);
        expect([d, paid(until, day, 1, 12, d), paid(until, day, 3, 4, d)]).toEqual([d, once, once]);
        expect(paid(until, day, 1, 24, d)).toBe(paid(until, day, 12, 2, d));
        n++;
      }
    }
    expect(n).toBe(731 * 3);
  });
  it("the kept day counts only for the date it belongs to", () => {
    /* a late payment starts from today, with today's day */
    expect([extendPaidUntil("2027-02-28", 1, "2027-03-05", 31), planDayOf("2027-02-28", "2027-03-05", 31)]).toEqual(["2027-04-05", 5]);
    /* paid on the last paid day itself: not late */
    expect([extendPaidUntil("2027-02-28", 1, "2027-02-28", 31), planDayOf("2027-02-28", "2027-02-28", 31)]).toEqual(["2027-03-31", 31]);
    /* a date that isn't its month's last day, or a day that can't be: the date's own day */
    expect([planDayOf("2027-03-15", "2027-03-01", 31), planDayOf("2027-02-28", "2027-02-01", 5), planDayOf("2027-02-28", "2027-02-01", 99)]).toEqual([15, 28, 28]);
  });
  it("3 months of reports: this one and the two before", () => {
    expect(reportsFrom(3, "2026-12-22")).toBe("2026-10");
    expect(reportsFrom(3, "2027-01-01")).toBe("2026-11");
    expect(reportsFrom(0, "2027-01-01")).toBe(null);
  });
});

describe("the free start", () => {
  const used = row({ freeUsedAt: new Date(T0).toISOString(), freeUsedOf: 5 });
  it("counts up to the free orders", () => {
    expect(freeStart(PLANS_DEFAULT, row(), 3, T0)).toEqual({ used: 3, total: 5, done: false, endsAt: null, paused: false });
  });
  it("its days run from the last free order, then it pauses", () => {
    expect(freeStart(PLANS_DEFAULT, used, 7, T0 + 3 * DAY - 1)).toMatchObject({ used: 5, done: true, paused: false, endsAt: new Date(T0 + 3 * DAY).toISOString() });
    expect(freeStart(PLANS_DEFAULT, used, 7, T0 + 3 * DAY)?.paused).toBe(true);
  });
  it("an order deleted after the date was saved moves nothing", () => {
    expect(freeStart(PLANS_DEFAULT, used, 2, T0 + 4 * DAY)).toMatchObject({ done: true, paused: true });
  });
  it("orders over the number but no date saved yet (an old store): never paused", () => {
    expect(freeStart(PLANS_DEFAULT, row(), 80, T0)).toMatchObject({ used: 5, done: true, endsAt: null, paused: false });
  });
  it("Diwan's numbers: more days or more orders start it again, fewer don't restart it", () => {
    expect(freeStart({ ...PLANS_DEFAULT, chooseDays: 10 }, used, 5, T0 + 4 * DAY)?.paused).toBe(false);
    expect(freeStart({ ...PLANS_DEFAULT, freeOrders: 8 }, used, 6, T0 + 4 * DAY)).toMatchObject({ used: 6, total: 8, done: false, paused: false });
    expect(freeStart({ ...PLANS_DEFAULT, freeOrders: 2 }, used, 6, T0 + 4 * DAY)?.paused).toBe(true);
  });
  it("a plan ends it, even one past its paid date", () => {
    expect(freeStart(PLANS_DEFAULT, { ...used, plan: "basic", paidUntil: "2026-01-01" }, 9, T0 + 90 * DAY)).toBe(null);
  });
  it("Diwan's states", () => {
    const at = (r: StorePlanRow, n: number, now: number) => planStateOf(r.plan, freeStart(PLANS_DEFAULT, r, n, now), renewalOf(PLANS_DEFAULT, r, new Date(now).toISOString().slice(0, 10)));
    expect(at(row(), 1, T0)).toBe("free");
    expect(at(used, 5, T0)).toBe("choosing");
    expect(at(used, 5, T0 + 3 * DAY)).toBe("paused");
    expect(at({ ...used, plan: "growth" }, 5, T0 + 3 * DAY)).toBe("growth");
    expect(at(row({ plan: "pro", paidUntil: "2026-12-21" }), 5, T0)).toBe("pro");
    expect(at(row({ plan: "pro", paidUntil: "2026-12-10" }), 5, T0)).toBe("paused");
  });
});

describe("what the pages get", () => {
  it("a locked feature says the plan that has it, and the ticket is written for him", () => {
    const p = merchantPlan(PLANS_DEFAULT, row({ plan: "basic" }), "2026-12-22", 0, { products: 1, pictureBytes: 0, campaignEmails: 0 }, T0);
    expect(p.features.instagram).toBe(false);
    expect(p.from.instagram).toBe("growth");
    expect(p.free).toBe(null);
    const q = new URL(askPlanHref("instagram", "growth"), "https://x.test").searchParams;
    for (const lang of ["ar", "en"] as const) {
      const ticket = planTicket(q.get("plan"), q.get("about"), lang);
      expect(ticket?.subject).toBeTruthy();
      expect(`${ticket?.subject} ${ticket?.message}`).not.toMatch(/[\u2013\u2014]/);
    }
    /* the pricing page's button names the plan he chose; with none chosen the ticket asks in general */
    const chosen = new URL(askPlanHref("start", "growth"), "https://x.test").searchParams;
    expect(planTicket(chosen.get("plan"), chosen.get("about"), "en")?.message).toContain("Growth");
    expect(planTicket(chosen.get("plan"), chosen.get("about"), "ar")?.message).toContain("النمو");
    expect(planTicket("any", "start", "en")?.subject).toBe("Choose a plan for my store");
    expect(planTicket("gold", "instagram", "en")).toBe(null);
    expect(planTicket("pro", "<b>", "en")).toBe(null);
  });
});

describe("renewal", () => {
  const until = "2027-01-10";
  const day = (n: number) => new Date(Date.parse(`${until}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
  const paid = row({ plan: "growth", paidUntil: until });
  const on = (s: PlansSetting, n: number) => {
    const r = renewalOf(s, paid, day(n));
    return r && [r.state, r.left, renewalStep(s, r)];
  };

  it("settings saved before the two numbers existed still load, with the defaults; wrong numbers are refused", () => {
    const { warnDays, graceDays, ...old } = PLANS_DEFAULT;
    expect([warnDays, graceDays]).toEqual([3, 7]);
    expect(cleanPlans({ ...old, overdue: "notice" })).toEqual({ ...PLANS_DEFAULT, overdue: "notice" });
    expect(cleanPlans({ ...PLANS_DEFAULT, graceDays: 0 })?.graceDays).toBe(0);
    for (const bad of [{ warnDays: 0 }, { warnDays: 31 }, { warnDays: 1.5 }, { warnDays: "3" }, { graceDays: -1 }, { graceDays: 91 }, { graceDays: NaN }, { overdue: "stop" }])
      expect(cleanPlans({ ...PLANS_DEFAULT, ...bad })).toBe(null);
  });
  it("day by day: 3 days of warnings, 7 more days of selling, then paused", () => {
    expect(on(PLANS_DEFAULT, -4)).toBe(null);
    expect([-3, -2, -1, 0].map((n) => on(PLANS_DEFAULT, n))).toEqual([3, 2, 1, 0].map((left) => ["ending", left, `ending ${left}`]));
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => on(PLANS_DEFAULT, n))).toEqual([
      ["late", -1, "late 7"],
      ["late", -2, null],
      ["late", -3, null],
      ["late", -4, null],
      ["late", -5, "late 3"],
      ["late", -6, "late 2"],
      ["late", -7, "late 1"],
    ]);
    expect(renewalOf(PLANS_DEFAULT, paid, day(7))?.stopsOn).toBe(day(8));
    for (const n of [8, 9, 400]) expect(on(PLANS_DEFAULT, n)).toEqual(["paused", -n, "paused"]);
  });
  it("no days after the end: paused the next day", () => {
    const s = { ...PLANS_DEFAULT, graceDays: 0 };
    expect(on(s, 0)).toEqual(["ending", 0, "ending 0"]);
    expect(on(s, 1)).toEqual(["paused", -1, "paused"]);
  });
  it("\"notice\" and \"basic\" never pause, and say one thing after the end", () => {
    for (const overdue of ["notice", "basic"] as const) {
      const s = { ...PLANS_DEFAULT, overdue };
      expect(on(s, -1)).toEqual(["ending", 1, "ending 1"]);
      for (const n of [1, 8, 400]) expect(on(s, n)).toEqual(["late", -n, "late"]);
      expect(renewalOf(s, paid, day(1))?.stopsOn).toBe(null);
    }
  });
  it("no plan or no paid date: nothing", () => {
    expect(renewalOf(PLANS_DEFAULT, row({ plan: "pro" }), "2030-01-01")).toBe(null);
    expect(renewalOf(PLANS_DEFAULT, row({ paidUntil: "2020-01-01" }), "2030-01-01")).toBe(null);
  });
});
