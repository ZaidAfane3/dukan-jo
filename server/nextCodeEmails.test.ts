/* The next-order code's own email (server/nextCodeEmails.ts; owner, 17 Dec 2026: "only after delivery, within an hour
   he receives it"). The database is a small stand-in that keeps the codes, the orders and the sent records and answers
   the sweep's few queries the way Postgres would; the clock is a fake one, moved by hand. Email is "on" and every send
   is recorded. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALL_FEATURES } from "@/components/discounts";
import type { Coupon } from "@/components/records";

const sends: { to: string; text: string; key?: string }[] = [];
let failNext = 0;
/* Diwan's order emails: the "delivered" email OFF for every store (the code's email goes all the same) */
const ORDER_NOTICES = { received: true, confirmed: true, shipping: true, delivered: false, refund: true, perDay: 200 };

vi.mock("./db", () => ({ db: async () => { throw new Error("no database in tests"); } }));
vi.mock("./settings", () => ({
  readSettings: async () => ({ discount_features: ALL_FEATURES }),
  readSetting: async () => ORDER_NOTICES,
}));
vi.mock("./auth", () => ({ reserveTry: () => () => {} }));
vi.mock("./campaigns", () => ({ shopOf: async () => ({ slug: "shop", store: "Shop", status: "active", logo: "" }) }));
vi.mock("./email", () => ({
  emailOn: () => true,
  sendEmail: async (e: { to: string; text: string }, o: { key?: string } = {}) => {
    await new Promise((r) => setTimeout(r, 0));
    if (failNext > 0) {
      failNext--;
      throw new Error("Resend refused the email (500)");
    }
    sends.push({ to: e.to, text: e.text, key: o.key });
  },
}));
vi.mock("./orderEmailData", () => ({
  orderForEmail: async (_q: unknown, accountId: string, by: { id: string }) => {
    const o = db.orders.find((x) => x.id === by.id && x.account_id === accountId);
    return o
      ? { number: o.number, store: "Shop", name: "Sara Ali", at: new Date(), items: [], subtotal: 10, discount: 0, delivery: 0, total: 10, pay: o.payment_method, fulfil: "delivery", email: o.email, lang: "ar" }
      : null;
  },
}));

const { CODE_EMAIL_AFTER_MINUTES, sweepNextCodeEmails } = await import("./nextCodeEmails");

type Order = { id: string; account_id: string; number: number; status: string; payment_method: string; payment_status: string; delivered_at: Date | null; email: string };
type Code = { account_id: string; code: string; coupon_id: string; order_number: number; starts: string; ends: string; used_order: number | null; created_at: Date };
const db = { orders: [] as Order[], codes: [] as Code[], sent: new Set<string>(), coupons: [] as Coupon[] };

const coupon = (x: Partial<Coupon> = {}): Coupon => ({
  id: "n1", type: 3, name: "", code: "THANKS", kind: "percent", value: 15, minOrder: 0, start: "", end: "", limit: 0, validDays: 30, used: 0, active: true, ...x,
});
const live = (o: Order) => o.status === "delivered" && (o.payment_method === "cash" || o.payment_status === "paid");
const orderOf = (c: Code) => db.orders.find((o) => o.account_id === c.account_id && o.number === c.order_number);

/** The stand-in database: the sweep's queries, as Postgres would answer them */
const q = {
  query: async (sql: string, values: unknown[]) => {
    await Promise.resolve();
    if (sql.includes("FROM store_next_codes n JOIN store_orders o")) {
      const [today, due] = values as [string, Date];
      const rows = db.codes.flatMap((c) => {
        const o = orderOf(c);
        if (!o || c.used_order !== null || c.ends < today || !live(o)) return [];
        const since = Math.max(c.created_at.getTime(), (o.delivered_at ?? c.created_at).getTime());
        if (since > due.getTime() || db.sent.has(`${o.id}:next-code`)) return [];
        return [{ account_id: c.account_id, order_id: o.id, order_number: c.order_number }];
      });
      return { rows };
    }
    if (sql.startsWith("INSERT INTO store_order_notices_sent")) {
      const k = `${values[0]}:${values[1]}`;
      if (db.sent.has(k)) return { rows: [] };
      db.sent.add(k);
      return { rows: [{ "?column?": 1 }] };
    }
    if (sql.startsWith("DELETE FROM store_order_notices_sent")) {
      db.sent.delete(`${values[0]}:${values[1]}`);
      return { rows: [] };
    }
    if (sql.includes("FROM store_next_codes n LEFT JOIN store_orders o")) {
      const c = db.codes.find((x) => x.account_id === values[0] && x.order_number === values[1]);
      const o = c && orderOf(c);
      return { rows: c ? [{ code: c.code, coupon_id: c.coupon_id, order_number: c.order_number, phone_hash: "ph", email_hash: null, starts: c.starts, ends: c.ends, used_order: c.used_order, live: !!o && live(o) }] : [] };
    }
    if (sql.includes("FROM store_data")) return { rows: [{ account_id: "1", value: JSON.stringify(db.coupons) }] };
    throw new Error(`unexpected query: ${sql.slice(0, 80)}`);
  },
} as unknown as Parameters<typeof sweepNextCodeEmails>[0];

const NOW = new Date("2026-12-17T10:00:00Z");
const minutes = (n: number) => new Date(NOW.getTime() + n * 60_000);
const at = (n: number) => vi.setSystemTime(minutes(n));

/** One order of store 1, delivered (cash) at `deliveredAt` minutes from NOW, with its code made then */
function delivered(x: Partial<Order> = {}, c: Partial<Code> = {}, deliveredAt = 0) {
  const o: Order = { id: "101", account_id: "1", number: 7, status: "delivered", payment_method: "cash", payment_status: "pending", delivered_at: minutes(deliveredAt), email: "sara@example.com", ...x };
  db.orders.push(o);
  db.codes.push({ account_id: "1", code: "THANKSAB23CD", coupon_id: "n1", order_number: o.number, starts: "2026-12-17", ends: "2027-01-15", used_order: null, created_at: minutes(deliveredAt), ...c });
  return o;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at(0);
  db.orders = [];
  db.codes = [];
  db.sent = new Set();
  db.coupons = [coupon()];
  sends.length = 0;
  failNext = 0;
});
afterEach(() => vi.useRealTimers());

describe("the next-order code's own email", () => {
  it("goes after delivery, within the hour, never before its wait is over", async () => {
    expect(CODE_EMAIL_AFTER_MINUTES).toBeGreaterThan(0);
    expect(CODE_EMAIL_AFTER_MINUTES).toBeLessThan(59);
    delivered();
    await sweepNextCodeEmails(q);
    expect(sends).toHaveLength(0);
    at(CODE_EMAIL_AFTER_MINUTES - 1);
    await sweepNextCodeEmails(q);
    expect(sends).toHaveLength(0);
    at(CODE_EMAIL_AFTER_MINUTES);
    expect(await sweepNextCodeEmails(q)).toBe(1);
    expect(sends[0]).toMatchObject({ to: "sara@example.com", key: "next-code:101" });
    expect(sends[0].text).toContain("THANKSAB23CD");
  });

  it("is sent once, even when two sweeps (two servers) run at the same time, and never again", async () => {
    delivered();
    at(60);
    const [a, b] = await Promise.all([sweepNextCodeEmails(q), sweepNextCodeEmails(q)]);
    expect(a + b).toBe(1);
    expect(sends).toHaveLength(1);
    at(120);
    await sweepNextCodeEmails(q);
    expect(sends).toHaveLength(1);
  });

  it("goes while the store's (and Diwan's) \"delivered\" email is off", async () => {
    expect(ORDER_NOTICES.delivered).toBe(false);
    delivered();
    at(CODE_EMAIL_AFTER_MINUTES);
    await sweepNextCodeEmails(q);
    expect(sends).toHaveLength(1);
  });

  it("does not go for an order that is no longer delivered (moved back before the wait was over)", async () => {
    delivered({ status: "shipping", delivered_at: null });
    at(60);
    await sweepNextCodeEmails(q);
    expect(sends).toHaveLength(0);
  });

  it("does not go for a card or CliQ order not paid yet, and goes once it is", async () => {
    const o = delivered({ payment_method: "card", payment_status: "pending" });
    at(60);
    await sweepNextCodeEmails(q);
    expect(sends).toHaveLength(0);
    o.payment_status = "paid";
    await sweepNextCodeEmails(q);
    expect(sends).toHaveLength(1);
  });

  it("does not go when the offer ended: past its last day, its coupon switched off or deleted, or the code used", async () => {
    delivered({ id: "101", number: 7 }, { ends: "2026-12-16" });
    delivered({ id: "102", number: 8 }, { code: "THANKSZZ23CD", coupon_id: "gone" });
    delivered({ id: "103", number: 9 }, { code: "THANKSYY23CD", used_order: 12 });
    at(60);
    await sweepNextCodeEmails(q);
    db.coupons = [coupon({ active: false })];
    delivered({ id: "104", number: 10 }, { code: "THANKSXX23CD" }, 60);
    at(120);
    await sweepNextCodeEmails(q);
    expect(sends).toHaveLength(0);
  });

  it("is given back when the email could not go, and sent on a later sweep with the same key", async () => {
    delivered();
    at(60);
    failNext = 1;
    await sweepNextCodeEmails(q);
    expect(sends).toHaveLength(0);
    expect(db.sent.has("101:next-code")).toBe(false);
    await sweepNextCodeEmails(q);
    expect(sends).toEqual([expect.objectContaining({ key: "next-code:101" })]);
  });

  it("marks an order with no customer email as done, so it is not read again", async () => {
    delivered({ email: "" });
    at(60);
    await sweepNextCodeEmails(q);
    expect(sends).toHaveLength(0);
    expect(db.sent.has("101:next-code")).toBe(true);
  });

  it("waits from the payment, not the delivery, for a code made when a card order was paid later", async () => {
    delivered({ payment_method: "card", payment_status: "paid" }, { created_at: minutes(90) }, 0);
    at(100);
    await sweepNextCodeEmails(q);
    expect(sends).toHaveLength(0);
    at(90 + CODE_EMAIL_AFTER_MINUTES);
    await sweepNextCodeEmails(q);
    expect(sends).toHaveLength(1);
  });
});
