/* A phone whose Jordan time is wrong prices timed discounts by the server's, once it answered */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { storeClock } from "../publicStore";
import { priceDiscounts } from "../discounts";
import { type Coupon } from "../records";
import { storeToday, storeTime, jordanWall, jordanHour } from "../jordanTime";

const at = (jordan: string) => Date.parse(`${jordan}+03:00`);
const HOUR = 3_600_000;
const sale = { id: "h", type: 0, name: "Evening", code: "", kind: "percent", value: 20, minOrder: 0, start: "2026-12-23", startT: "18:00", end: "2026-12-23", endT: "21:00", limit: 0, validDays: 0, used: 0, active: true, method: "auto", dtype: "order" } as Coupon;
const total = (today: string, now: string) => 53 - priceDiscounts({ list: [sale], lines: [{ id: 1, qty: 1, price: 50 }], delivery: true, fee: 3, customer: null, today, now }).discount;

beforeEach(() => void (vi.useFakeTimers(), vi.resetModules()));
afterEach(() => void vi.useRealTimers());

describe("the store's clock", () => {
  it("reads Jordan's date and time", () => {
    expect(new Date(jordanWall(at("2026-12-23T00:30:15"))).toISOString()).toBe("2026-12-23T00:30:15.000Z");
  });
  it.each([["2026-12-23T18:30:00", -1, 43], ["2026-12-23T21:30:00", -1, 53], ["2026-12-23T17:30:00", 1, 53], ["2026-12-24T00:10:00", -2, 53], ["2026-12-23T19:00:00", -72, 43]])("server %s, phone %s h off: after its answer the cart's total is the server's", async (time, off, right) => {
    const server = at(time);
    vi.setSystemTime(server + off * HOUR);
    const c = await import("./storeClock");
    c.heardClock(storeClock(server));
    expect(c.discountNow()).toEqual({ today: storeToday(new Date(server)), now: storeTime(new Date(server)) });
    expect(total(c.discountNow().today, c.discountNow().now)).toBe(right);
    expect(jordanHour(c.rightTime())).toBe(jordanHour(server));
    /* and it goes on ticking */
    vi.setSystemTime(server + off * HOUR + 2 * HOUR);
    expect(c.discountNow().now).toBe(storeTime(new Date(server + 2 * HOUR)));
  });
  it("a page from long ago changes nothing: it only asks for a fresh answer", async () => {
    const now = at("2026-12-23T19:00:00");
    vi.setSystemTime(now);
    const c = await import("./storeClock");
    expect(c.clockDiffers(storeClock(now - 5 * HOUR))).toBe(true);
    expect(c.discountNow().now).toBe("19:00");
    c.heardClock(storeClock(now - 300));
    expect([c.discountNow().now, c.rightTime()]).toEqual(["19:00", now]);
    expect(c.clockDiffers(storeClock(now - 20_000))).toBe(false);
  });
  it("no clock, or a broken one: the phone's own time, as before; a phone put right since: no difference left", async () => {
    const now = at("2026-12-23T19:00:00");
    vi.setSystemTime(now);
    const c = await import("./storeClock");
    for (const v of [undefined, null, "x", NaN, Infinity, -1, 0]) {
      c.heardClock(v);
      expect(c.clockDiffers(v)).toBe(false);
    }
    expect(c.rightTime()).toBe(now);
    c.heardClock(storeClock(now + HOUR));
    expect(c.discountNow().now).toBe("20:00");
    vi.setSystemTime(now + HOUR);
    c.heardClock(storeClock(now + HOUR));
    expect(c.rightTime()).toBe(now + HOUR);
  });
});
