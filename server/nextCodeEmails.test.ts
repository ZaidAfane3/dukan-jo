/* The next-order code's own email (server/nextCodeEmails.ts; owner, 17 Dec 2026: "only after delivery, within an hour
   he receives it"). The database is a small stand-in that keeps the codes, the orders and the sent records and answers
   the sweep's few queries the way Postgres would; the clock is a fake one, moved by hand. Email is "on" and every send
   is recorded. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALL_FEATURES } from "@/components/discounts";
import type { Coupon } from "@/components/records";

/* the emails that went (Resend took them), and every request made to Resend */
const sends: { to: string; text: string; key?: string }[] = [];
const asked: { key?: string }[] = [];
/* Resend's answers to the next requests: a status it refuses with ("none": no answer came); empty: it takes them */
let answers: (number | "none")[] = [];
let turns = 0;
/* the slots of the store's daily order-email allowance taken and not given back (server/auth.ts reserveTry, counted) */
let slots = 0;
/* Diwan's order emails: the "delivered" email OFF for every store (the code's email goes all the same) */
const ORDER_NOTICES = { received: true, confirmed: true, shipping: true, delivered: false, refund: true, perDay: 200 };

vi.mock("./db", () => ({ db: async () => { throw new Error("no database in tests"); } }));
vi.mock("./settings", () => ({
  readSettings: async () => ({ discount_features: ALL_FEATURES }),
  readSetting: async () => ORDER_NOTICES,
}));
vi.mock("./auth", () => ({
  reserveTry: (_key: string, max: number) => {
    if (slots >= max) return null;
    slots++;
    let back = false;
    return () => {
      if (!back) slots--;
      back = true;
    };
  },
}));
vi.mock("./campaigns", () => ({ shopOf: async () => ({ slug: "shop", store: "Shop", status: "active", logo: "" }) }));
/* the store's plan paused its new orders */
let paused = false;
vi.mock("./plans", () => ({ planOf: async () => ({}), ordersPaused: () => paused }));
let slowTurn: (() => void) | null = null;
vi.mock("./resendPace", () => ({ resendTurn: async () => (turns++, slowTurn?.()) }));
vi.mock("./email", () => ({
  emailOn: () => true,
  sendEmail: async (e: { to: string; text: string }, o: { key?: string } = {}) => {
    await new Promise((r) => setTimeout(r, 0));
    asked.push({ key: o.key });
    const a = answers.shift();
    if (a === "none") throw new Error("fetch failed");
    if (a) throw new Error(`Resend refused the email (${a})`);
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

const { CODE_EMAIL_AFTER_MINUTES, codeEnds } = await import("./nextOrderCodes");
const { REST_MINUTES, RETRY_MINUTES, sweepNextCodeEmails } = await import("./nextCodeEmails");

type Order = { id: string; account_id: string; number: number; status: string; payment_method: string; payment_status: string; delivered_at: Date | null; email: string };
type Code = {
  account_id: string; code: string; coupon_id: string; order_number: number; starts: string; ends: string; used_order: number | null; created_at: Date;
  email_state: "sending" | "done" | null; email_at: Date | null; email_key_at: Date | null;
};
const db = { orders: [] as Order[], codes: [] as Code[], coupons: [] as Coupon[], claims: 0 };

const coupon = (x: Partial<Coupon> = {}): Coupon => ({
  id: "n1", type: 3, name: "", code: "THANKS", kind: "percent", value: 15, minOrder: 0, start: "", end: "", limit: 0, validDays: 30, used: 0, active: true, ...x,
});
const live = (o: Order) => o.status === "delivered" && (o.payment_method === "cash" || o.payment_status === "paid");
const orderOf = (c: Code) => db.orders.find((o) => o.account_id === c.account_id && o.number === c.order_number);
const codeOf = (accountId: unknown, code: unknown) => db.codes.find((c) => c.account_id === accountId && c.code === code);
/* dueSql: not sent and not resting, or claimed and left with no outcome long enough */
const due = (c: Code, now: Date, stale: Date) =>
  (c.email_state === null && (c.email_at === null || c.email_at <= now)) || (c.email_state === "sending" && c.email_at !== null && c.email_at <= stale);
const since = (c: Code, o: Order) => Math.max(c.created_at.getTime(), (o.delivered_at ?? c.created_at).getTime());

/** The stand-in database: the sweep's queries, as Postgres would answer them */
const q = {
  query: async (sql: string, values: unknown[]) => {
    await Promise.resolve();
    if (sql.includes("JOIN shops sh")) {
      const [today, after, now, stale] = values as [string, Date, Date, Date];
      const rows = db.codes
        .flatMap((c) => {
          const o = orderOf(c);
          if (!o || c.used_order !== null || c.ends < today || !live(o) || since(c, o) > after.getTime() || !due(c, now, stale)) return [];
          return [{ c, o }];
        })
        .sort((x, y) => since(x.c, x.o) - since(y.c, y.o) || (x.c.code < y.c.code ? -1 : 1))
        .slice(0, 200)
        .map(({ c, o }) => ({ account_id: c.account_id, code: c.code, order_id: o.id, order_number: c.order_number }));
      return { rows };
    }
    if (sql.includes("SET email_state = 'done' WHERE used_order IS NULL AND email_state IS NULL")) {
      const gone = db.codes.filter((c) => c.used_order === null && c.email_state === null && c.ends < (values[0] as string));
      for (const c of gone) c.email_state = "done";
      return { rows: gone.map((c) => ({ order_number: c.order_number })) };
    }
    if (sql.startsWith("UPDATE store_next_codes n SET email_state = 'sending'")) {
      const [accountId, code, now, stale] = values as [string, string, Date, Date];
      const c = codeOf(accountId, code);
      if (!c || !due(c, now, stale)) return { rows: [] };
      db.claims++;
      c.email_state = "sending";
      c.email_at = now;
      return { rows: [{ email_key_at: c.email_key_at }] };
    }
    if (sql.startsWith("UPDATE store_next_codes SET email_state = $3")) {
      const c = codeOf(values[0], values[1]);
      if (c) Object.assign(c, { email_state: values[2], email_at: values[3], email_key_at: values[4] });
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
  db.codes.push({
    account_id: "1", code: "THANKSAB23CD", coupon_id: "n1", order_number: o.number, starts: "2026-12-17", ends: "2027-01-15", used_order: null, created_at: minutes(deliveredAt),
    email_state: null, email_at: null, email_key_at: null, ...c,
  });
  return o;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at(0);
  db.orders = [];
  db.codes = [];
  db.coupons = [coupon()];
  db.claims = 0;
  sends.length = 0;
  asked.length = 0;
  answers = [];
  turns = 0;
  slowTurn = null;
  slots = 0;
  paused = false;
  /* a slot a code still holds from an earlier test (its try left with no outcome) is forgotten, as by a restart */
  (globalThis as { dukkanNextCodeSlots?: Map<string, unknown> }).dukkanNextCodeSlots?.clear();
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

  it("marks an order with no customer email as done, so it is not read again", async () => {
    delivered({ email: "" });
    at(60);
    await sweepNextCodeEmails(q);
    expect(sends).toHaveLength(0);
    expect(db.codes[0].email_state).toBe("done");
  });

  it("is sent again with the same key after a restart in the middle of its send, and only then", async () => {
    /* what a server stopped mid-send leaves: claimed, its first try made under the key, no outcome */
    delivered({}, { email_state: "sending", email_at: minutes(40), email_key_at: minutes(40) });
    at(40 + RETRY_MINUTES - 1);
    await sweepNextCodeEmails(q);
    expect(asked).toHaveLength(0);
    at(40 + RETRY_MINUTES);
    expect(await sweepNextCodeEmails(q)).toBe(1);
    expect(sends).toEqual([expect.objectContaining({ key: "next-code:101" })]);
    expect(db.codes[0].email_state).toBe("done");
    await sweepNextCodeEmails(q);
    expect(asked).toHaveLength(1);
  });

  it("is sent again with the same key when no answer came (or Resend had trouble), never under another", async () => {
    delivered();
    at(60);
    answers = ["none"];
    await sweepNextCodeEmails(q);
    expect(db.codes[0].email_state).toBe("sending");
    at(60 + RETRY_MINUTES - 1);
    answers = [];
    await sweepNextCodeEmails(q);
    expect(asked).toHaveLength(1);
    at(60 + RETRY_MINUTES);
    answers = [500];
    await sweepNextCodeEmails(q);
    at(60 + 2 * RETRY_MINUTES);
    await sweepNextCodeEmails(q);
    expect(asked).toEqual([{ key: "next-code:101" }, { key: "next-code:101" }, { key: "next-code:101" }]);
    expect(sends).toHaveLength(1);
    expect(db.codes[0].email_state).toBe("done");
  });

  it("waits while the store's plan pauses new orders, taking no slot, and goes once they open again", async () => {
    delivered();
    paused = true;
    at(60);
    await sweepNextCodeEmails(q);
    expect(asked).toHaveLength(0);
    expect(slots).toBe(0);
    expect(db.codes[0]).toMatchObject({ email_state: null, email_key_at: null });
    paused = false;
    at(60 + REST_MINUTES);
    expect(await sweepNextCodeEmails(q)).toBe(1);
  });

  it("finishes one that may have gone already, under its key, while new orders are paused", async () => {
    delivered({}, { email_state: "sending", email_at: minutes(40), email_key_at: minutes(40) });
    paused = true;
    at(40 + RETRY_MINUTES);
    expect(await sweepNextCodeEmails(q)).toBe(1);
    expect(sends).toEqual([expect.objectContaining({ key: "next-code:101" })]);
  });

  it("is taken as sent, never sent under a new key, once Resend no longer keeps the key of a try that may have gone", async () => {
    delivered({}, { email_state: "sending", email_at: minutes(40), email_key_at: minutes(40) });
    at(40 + 24 * 60);
    await sweepNextCodeEmails(q);
    expect(asked).toHaveLength(0);
    expect(db.codes[0].email_state).toBe("done");
  });

  it("is taken as sent when Resend says its key was already used (409)", async () => {
    delivered();
    at(60);
    answers = [409];
    expect(await sweepNextCodeEmails(q)).toBe(1);
    expect(db.codes[0].email_state).toBe("done");
  });

  it("is not tried again, sweep after sweep, once Resend refuses it for good (422)", async () => {
    delivered();
    at(60);
    answers = [422];
    await sweepNextCodeEmails(q);
    expect(db.codes[0].email_state).toBe("done");
    at(600);
    await sweepNextCodeEmails(q);
    expect(asked).toHaveLength(1);
    expect(sends).toHaveLength(0);
  });

  it("stops the sweep when Resend says too many for now (429), and sends them all on a later sweep", async () => {
    delivered({ id: "101", number: 7 });
    delivered({ id: "102", number: 8 }, { code: "THANKSZZ23CD" });
    delivered({ id: "103", number: 9 }, { code: "THANKSYY23CD" });
    at(60);
    answers = [429];
    expect(await sweepNextCodeEmails(q)).toBe(0);
    expect(asked).toHaveLength(1);
    expect(db.codes.map((c) => c.email_state)).toEqual([null, null, null]);
    expect(await sweepNextCodeEmails(q)).toBe(3);
    expect(sends.map((x) => x.key).sort()).toEqual(["next-code:101", "next-code:102", "next-code:103"]);
  });

  it("takes ONE slot of the store's daily order emails however many tries a Resend outage takes", async () => {
    delivered();
    at(60);
    /* 23 hours of no answer and Resend's own trouble: tried again every RETRY_MINUTES under the same key */
    let t = 60;
    for (let i = 0; i < 100; i++) {
      answers = [i % 2 ? 500 : "none"];
      await sweepNextCodeEmails(q);
      t += RETRY_MINUTES;
      at(t);
    }
    expect(asked).toHaveLength(100);
    expect(slots).toBe(1);
    /* a "too many for now" in between keeps it (an earlier try may have gone) */
    answers = [429];
    await sweepNextCodeEmails(q);
    expect(slots).toBe(1);
    at(t + RETRY_MINUTES);
    answers = [];
    expect(await sweepNextCodeEmails(q)).toBe(1);
    expect(slots).toBe(1);
    expect(new Set(asked.map((a) => a.key))).toEqual(new Set(["next-code:101"]));
  });

  it("still sends a code whose first try is uncertain when the store's day is full: the retry uses the slot it holds", async () => {
    delivered();
    at(60);
    answers = ["none"];
    await sweepNextCodeEmails(q);
    slots = ORDER_NOTICES.perDay - 1;
    at(60 + RETRY_MINUTES);
    expect(await sweepNextCodeEmails(q)).toBe(1);
    expect(slots).toBe(ORDER_NOTICES.perDay - 1);
  });

  it("gives its slot back when nothing went: too many on the first try, or refused for good after uncertain tries", async () => {
    delivered({ id: "101", number: 7 });
    at(60);
    answers = [429];
    await sweepNextCodeEmails(q);
    expect(slots).toBe(0);
    answers = ["none"];
    await sweepNextCodeEmails(q);
    expect(slots).toBe(1);
    at(60 + RETRY_MINUTES);
    answers = [422];
    await sweepNextCodeEmails(q);
    expect(db.codes[0].email_state).toBe("done");
    expect(slots).toBe(0);
  });

  it("keeps the slot of a try that may have gone once it is taken as sent (Resend no longer keeps the key)", async () => {
    delivered();
    at(60);
    answers = ["none"];
    await sweepNextCodeEmails(q);
    at(60 + 24 * 60);
    await sweepNextCodeEmails(q);
    expect(db.codes[0].email_state).toBe("done");
    expect(asked).toHaveLength(1);
    expect(slots).toBe(1);
  });

  it("takes its turn on Bastah's bulk clock before every email", async () => {
    delivered({ id: "101", number: 7 });
    delivered({ id: "102", number: 8 }, { code: "THANKSZZ23CD" });
    at(60);
    await sweepNextCodeEmails(q);
    expect(sends).toHaveLength(2);
    expect(turns).toBe(2);
  });

  it("is never held up by codes that can't go: they step aside, and the due one goes in the same sweep", async () => {
    /* 250 older codes whose offer ended (their coupon deleted), then one that can go */
    for (let i = 0; i < 250; i++) delivered({ id: `d${i}`, number: 1000 + i }, { code: `DEAD${String(i).padStart(4, "0")}`, coupon_id: "gone" }, -i - 1);
    delivered({ id: "101", number: 7 });
    at(60);
    expect(await sweepNextCodeEmails(q)).toBe(1);
    expect(sends).toEqual([expect.objectContaining({ key: "next-code:101" })]);
    /* they are not read again every minute, only once their rest is over */
    const claims = db.claims;
    at(61);
    await sweepNextCodeEmails(q);
    expect(db.claims).toBe(claims);
    at(60 + REST_MINUTES);
    await sweepNextCodeEmails(q);
    expect(db.claims).toBe(claims + 250);
    expect(sends).toHaveLength(1);
  });

  it("a 1-day code of an order delivered at 23:45 is emailed after midnight, still working", async () => {
    vi.setSystemTime(new Date("2026-12-17T20:45:00Z"));
    delivered({ delivered_at: new Date() }, { created_at: new Date(), ends: codeEnds(1) });
    vi.setSystemTime(new Date("2026-12-17T21:15:00Z"));
    expect(await sweepNextCodeEmails(q)).toBe(1);
    expect(sends[0].text).toContain("THANKSAB23CD");
  });

  it("never emails a dead code: one held up past its last day is closed, and the console says so", async () => {
    const said = vi.spyOn(console, "warn").mockImplementation(() => {});
    paused = true;
    delivered({}, { ends: "2026-12-17" });
    at(60);
    await sweepNextCodeEmails(q);
    paused = false;
    /* 00:30 the next day in Amman */
    vi.setSystemTime(new Date("2026-12-17T21:30:00Z"));
    expect(await sweepNextCodeEmails(q)).toBe(0);
    expect(asked).toHaveLength(0);
    expect(db.codes[0].email_state).toBe("done");
    expect(said).toHaveBeenCalledTimes(1);
    await sweepNextCodeEmails(q);
    expect(said).toHaveBeenCalledTimes(1);
    said.mockRestore();
  });

  it("drops a code whose last day ends while its email waits its turn, giving its slot back", async () => {
    const said = vi.spyOn(console, "warn").mockImplementation(() => {});
    delivered({}, { ends: "2026-12-17" });
    vi.setSystemTime(new Date("2026-12-17T20:59:00Z"));
    slowTurn = () => void vi.setSystemTime(new Date("2026-12-17T21:01:00Z"));
    expect(await sweepNextCodeEmails(q)).toBe(0);
    expect(asked).toHaveLength(0);
    expect(slots).toBe(0);
    expect(db.codes[0]).toMatchObject({ email_state: "done", email_key_at: null });
    expect(said).toHaveBeenCalledTimes(1);
    said.mockRestore();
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
