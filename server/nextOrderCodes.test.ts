/* Next-order codes (server/nextOrderCodes.ts; made on delivery, owner decision): the ONE rule for whether a code works,
   how a typed code is looked up (never put into the SQL text), and the code made once an order is delivered. The
   database is a small stand-in that records each query; Diwan's switches are all on. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALL_FEATURES, discountAllowed, priceDiscounts, runningNextCoupon } from "@/components/discounts";
import { checkCoupon, type Coupon } from "@/components/records";
import type { DiscountFeatures } from "@/components/diwan/platformSettings";

/* Diwan's switches as the server reads them (all on unless a test turns some off) */
const diwan = vi.hoisted(() => ({ features: null as DiscountFeatures | null }));
vi.mock("./db", () => ({ db: async () => { throw new Error("no database in tests"); } }));
vi.mock("./settings", () => ({ readSettings: async () => ({ discount_features: diwan.features ?? ALL_FEATURES }) }));

const { findNextCode, giveNextCode, nextCodeComes, nextCodeFor, nextCodesFollowOrder, usableNextCode } = await import("./nextOrderCodes");
type NextCode = Parameters<typeof usableNextCode>[0];

const TODAY = "2026-12-17";
const parent = (x: Partial<Coupon> = {}): Coupon => ({
  id: "n1", type: 3, name: "", code: "THANKS", kind: "percent", value: 15, minOrder: 0, start: "", end: "", limit: 0, validDays: 30, used: 0, active: true, ...x,
});
const row = (x: Partial<NextCode> = {}): NextCode => ({
  code: "THANKSAB23CD", couponId: "n1", orderNumber: 7, phoneHash: "ph", emailHash: null, starts: "2026-12-10", ends: "2027-01-08", usedOrder: null, live: true, ...x,
});

/** A stand-in database: answers each query with the next given rows, and keeps what was asked */
function fakeDb(answers: Record<string, unknown>[][]) {
  const asked: { sql: string; values: unknown[] }[] = [];
  return {
    asked,
    query: async (sql: string, values: unknown[]) => {
      asked.push({ sql, values });
      return { rows: answers.shift() ?? [] };
    },
  };
}

describe("usableNextCode (whether a code works now)", () => {
  it("works: read as an ordinary code with its coupon's terms and its own days", () => {
    const r = usableNextCode(row(), [parent({ who: "new", startT: "10:00" })], ALL_FEATURES, TODAY);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.coupon).toMatchObject({ id: "n1", type: 0, code: "THANKSAB23CD", start: "2026-12-10", end: "2027-01-08", value: 15, validDays: 0 });
      expect(r.coupon).not.toHaveProperty("who");
      expect(r.coupon).not.toHaveProperty("startT");
    }
  });

  it("used once already", () => {
    expect(usableNextCode(row({ usedOrder: 9 }), [parent()], ALL_FEATURES, TODAY)).toEqual({ ok: false, why: "used" });
  });

  it("its offer ended: past its last day, coupon deleted, switched off, used up or not allowed by Bastah", () => {
    const ended = { ok: false, why: "offerEnded" };
    expect(usableNextCode(row({ ends: "2026-12-16" }), [parent()], ALL_FEATURES, TODAY)).toEqual(ended);
    expect(usableNextCode(row(), [], ALL_FEATURES, TODAY)).toEqual(ended);
    expect(usableNextCode(row(), [parent({ active: false })], ALL_FEATURES, TODAY)).toEqual(ended);
    expect(usableNextCode(row(), [parent({ limit: 2, used: 2 })], ALL_FEATURES, TODAY)).toEqual(ended);
    expect(usableNextCode(row(), [parent()], { ...ALL_FEATURES, order: false }, TODAY)).toEqual(ended);
    /* its last day still counts */
    expect(usableNextCode(row({ ends: TODAY }), [parent()], ALL_FEATURES, TODAY).ok).toBe(true);
  });

  it("the order it came with is no longer delivered (or not paid): refused as 'origin'", () => {
    expect(usableNextCode(row({ live: false }), [parent()], ALL_FEATURES, TODAY)).toEqual({ ok: false, why: "origin" });
  });

  it("nextCodeFor: only the customer it was made for; a missing mobile or email never matches another missing one", () => {
    expect(nextCodeFor(row(), "ph", null)).toBe(true);
    expect(nextCodeFor(row(), "other", null)).toBe(false);
    expect(nextCodeFor(row({ phoneHash: null, emailHash: null }), null, null)).toBe(false);
    expect(nextCodeFor(row({ phoneHash: null, emailHash: "em" }), null, "em")).toBe(true);
  });
});

describe("findNextCode (a typed code)", () => {
  it("odd input is refused before the database is asked", async () => {
    for (const typed of ["", "abc", "THANKS", "🎁🎁🎁🎁🎁🎁🎁", "THANKS-AB23CD", "'; DROP TABLE store_next_codes;--", "خصمخصمخصمخصم", "A".repeat(21)]) {
      const q = fakeDb([]);
      expect(await findNextCode(q, "1", typed), typed).toBeNull();
      expect(q.asked, typed).toHaveLength(0);
    }
  });

  it("any case and spaces; the code goes as a parameter, never into the SQL text", async () => {
    const q = fakeDb([[{ code: "THANKSAB23CD", coupon_id: "n1", order_number: "7", phone_hash: "ph", email_hash: null, starts: "2026-12-10", ends: "2027-01-08", used_order: null, live: true }]]);
    const r = await findNextCode(q, "1", " thanks ab23cd ");
    expect(r).toMatchObject({ code: "THANKSAB23CD", orderNumber: 7, usedOrder: null, live: true });
    expect(q.asked[0].values).toEqual(["1", "THANKSAB23CD"]);
    expect(q.asked[0].sql).not.toContain("THANKSAB23CD");
    expect(q.asked[0].sql).not.toContain("FOR UPDATE");
  });

  it("an unknown code is null; with lock the row is locked", async () => {
    const q = fakeDb([[]]);
    expect(await findNextCode(q, "1", "THANKSZZZZZZ", true)).toBeNull();
    expect(q.asked[0].sql).toContain("FOR UPDATE OF n");
  });
});

/** The INSERT that made a code (the test fails when there is none) */
function insertOf(asked: { sql: string; values: unknown[] }[]) {
  const insert = asked.find((a) => a.sql.includes("INSERT"));
  if (!insert) throw new Error("no code was made");
  return insert;
}

describe("giveNextCode (on delivery)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    /* 22:30 UTC on 16 Dec is 17 Dec in Amman: the code's days start on Jordan's date */
    vi.setSystemTime(new Date("2026-12-16T22:30:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  const saved = (list: Partial<Coupon>[]) => [{ account_id: "1", value: JSON.stringify(list.map((c) => parent(c))) }];

  it("nothing when the order is not live, has no next-order coupon, or already has its code", async () => {
    const q = fakeDb([[]]);
    expect(await giveNextCode(q, "1", "o1")).toBe(false);
    expect(q.asked).toHaveLength(1);
  });

  it("nothing when its coupon was switched off since", async () => {
    const q = fakeDb([[{ number: 7, next_coupon: "n1", customer_phone_hash: "ph", customer_email_hash: null }], saved([{ active: false }])]);
    expect(await giveNextCode(q, "1", "o1")).toBe(false);
    expect(q.asked.some((a) => a.sql.includes("INSERT"))).toBe(false);
  });

  it("makes one code: the prefix and 6 clear letters/digits, from today (Jordan) for its days", async () => {
    const q = fakeDb([[{ number: 7, next_coupon: "n1", customer_phone_hash: "ph", customer_email_hash: "" }], saved([{ validDays: 30 }]), [{ code: "x" }]]);
    expect(await giveNextCode(q, "1", "o1")).toBe(true);
    const insert = insertOf(q.asked);
    const [account, code, couponId, number, phone, email, starts, ends] = insert.values;
    expect(account).toBe("1");
    expect(code).toMatch(/^THANKS[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
    expect([couponId, number, phone, email, starts, ends]).toEqual(["n1", 7, "ph", null, "2026-12-17", "2027-01-15"]);
  });

  it("a long prefix is cut so the code is at most 20 characters; one day of validity ends the same day", async () => {
    const q = fakeDb([[{ number: 7, next_coupon: "n1", customer_phone_hash: null, customer_email_hash: "em" }], saved([{ code: "ABCDEFGHIJKLMNOPQRST", validDays: 1 }]), [{ code: "x" }]]);
    expect(await giveNextCode(q, "1", "o1")).toBe(true);
    const insert = insertOf(q.asked);
    expect(String(insert.values[1])).toHaveLength(20);
    expect(insert.values[6]).toBe(insert.values[7]);
  });

  it("its days count from the day its email goes: made shortly before midnight, a 1-day code works through the next day", async () => {
    const make = async (at: string, validDays: number) => {
      vi.setSystemTime(new Date(at));
      const q = fakeDb([[{ number: 7, next_coupon: "n1", customer_phone_hash: "ph", customer_email_hash: null }], saved([{ validDays }]), [{ code: "x" }]]);
      await giveNextCode(q, "1", "o1");
      return insertOf(q.asked).values.slice(6);
    };
    /* 23:45, 23:24 and 00:10 in Amman (UTC+3) */
    expect(await make("2026-12-17T20:45:00Z", 1)).toEqual(["2026-12-17", "2026-12-18"]);
    expect(await make("2026-12-17T20:24:00Z", 1)).toEqual(["2026-12-17", "2026-12-17"]);
    expect(await make("2026-12-17T21:10:00Z", 1)).toEqual(["2026-12-18", "2026-12-18"]);
    expect(await make("2026-12-31T20:45:00Z", 30)).toEqual(["2026-12-31", "2027-01-30"]);
  });

  it("a code that clashes is tried again, at most 6 times", async () => {
    const q = fakeDb([[{ number: 7, next_coupon: "n1", customer_phone_hash: "ph", customer_email_hash: null }], saved([{}])]);
    expect(await giveNextCode(q, "1", "o1")).toBe(false);
    expect(q.asked.filter((a) => a.sql.includes("INSERT"))).toHaveLength(6);
  });
});

describe("nextCodesFollowOrder", () => {
  it("an order that used no code changes nothing", async () => {
    const q = fakeDb([]);
    await nextCodesFollowOrder(q, "1", 7, null, false);
    expect(q.asked).toHaveLength(0);
  });
  it("cancelled: its code is given back; brought back: taken again (upper case, as a parameter)", async () => {
    const q = fakeDb([]);
    await nextCodesFollowOrder(q, "1", 7, "thanksab23cd", false);
    await nextCodesFollowOrder(q, "1", 7, "thanksab23cd", true);
    expect(q.asked[0].sql).toContain("used_order = NULL");
    expect(q.asked[1].values).toEqual(["1", "THANKSAB23CD", 7]);
  });
});

/* "Once per customer" and "new customers only" on a next-order coupon (one saved before the Discounts page stopped
   asking them): each code is made for one customer and works once, so they are left out of its codes everywhere
   (components/discounts.ts nextCodeTerms). His second code (his first one, the same coupon, used on order 2) is
   promised, shown and taken alike. */
describe("a next-order coupon saved with once per customer or new customers only", () => {
  afterEach(() => {
    diwan.features = null;
  });
  const older = () => parent({ oneEach: true, who: "new" });
  const off: DiscountFeatures = { ...ALL_FEATURES, oneEach: false, who: false };
  const lines = [{ id: 1, qty: 1, price: 20 }];

  it("its codes work without them, also with Bastah's switches for them off", () => {
    for (const f of [ALL_FEATURES, off]) {
      const r = usableNextCode(row(), [older()], f, TODAY);
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.coupon).not.toHaveProperty("oneEach");
        expect(r.coupon).not.toHaveProperty("who");
      }
    }
  });

  it("checkout takes his second code although his first one (the same coupon) was used, as the cart's box does", () => {
    for (const f of [ALL_FEATURES, off]) {
      const r = usableNextCode(row(), [older()], f, TODAY);
      if (!r.ok) throw new Error("refused");
      /* placing the order (server/storeOrders.ts placeStoreOrder): the code joins the store's list */
      const dz = priceDiscounts({ list: [older(), r.coupon], code: "thanksab23cd", lines, delivery: false, fee: 0, customer: { orders: 1, used: ["n1"] }, features: f, placing: true, today: TODAY, now: "12:00" });
      expect(dz.refusal).toBeNull();
      expect(dz.discount).toBe(3);
      /* the cart's coupon box (checkStoreCoupon) */
      const cp = checkCoupon(r.coupon.code, [r.coupon], Number.MAX_SAFE_INTEGER, TODAY);
      expect(cp.ok && discountAllowed(cp.coupon, f)).toBe(true);
    }
  });

  it("an order placed while it runs gets its code on delivery and is told it comes, also with those switches off", async () => {
    diwan.features = off;
    expect(runningNextCoupon([older()], off)?.id).toBe("n1");
    const saved = [{ account_id: "1", value: JSON.stringify([older()]) }];
    expect(await nextCodeComes(fakeDb([saved]), "1", "n1")).toBe(true);
    const q = fakeDb([[{ number: 7, next_coupon: "n1", customer_phone_hash: "ph", customer_email_hash: null }], saved, [{ code: "x" }]]);
    expect(await giveNextCode(q, "1", "o1")).toBe(true);
  });
});

describe("nextCodeComes agrees with usableNextCode", () => {
  const saved = (c: Partial<Coupon>) => [{ account_id: "1", value: JSON.stringify([parent(c)]) }];
  it("a code is promised only while one made now could be used: on, allowed and not used up", async () => {
    expect(await nextCodeComes(fakeDb([saved({})]), "1", "n1")).toBe(true);
    expect(await nextCodeComes(fakeDb([saved({ limit: 2, used: 2 })]), "1", "n1")).toBe(false);
    expect(usableNextCode(row(), [parent({ limit: 2, used: 2 })], ALL_FEATURES, TODAY).ok).toBe(false);
    expect(await nextCodeComes(fakeDb([saved({ active: false })]), "1", "n1")).toBe(false);
    expect(await nextCodeComes(fakeDb([]), "1", null)).toBe(false);
  });
});
