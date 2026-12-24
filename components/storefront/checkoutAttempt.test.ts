import { beforeEach, describe, expect, it, vi } from "vitest";
import { pickedIn } from "../safeOrder";
import { withoutOrdered } from "./basketKeys";
import { attemptRefused, keepAttempt, keepNow, keptAttempt, orderAnswered, refusedChoice } from "./checkoutAttempt";

const K1 = "11111111-1111-1111-1111-111111111111";
const K2 = "22222222-2222-2222-2222-222222222222";
/* a send that got no answer */
const P1 = { key: K1, of: "" };
const now = { note: "ring twice", deliveryNote: "", fulfil: "pickup", contact: "phone", pay: "cash", speed: "standard" };

describe("the checkout remembered in the tab", () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  });

  it("refused, edited, reloaded: the order as sent is gone, his newest choices are back", () => {
    keepAttempt("shop", "basket", { key: K1, of: "", fp: "sent" });
    keepNow("shop", "basket", { ...now, note: "old" });
    attemptRefused("shop", "basket", []);
    keepNow("shop", "basket", now);
    expect(keptAttempt("shop", "basket")).toEqual({ key: "", of: "", fp: "", prev: [], now });
  });

  it("no answer, edited, sent and refused: the key that got no answer still goes with the next send", () => {
    keepAttempt("shop", "basket", { key: K1, of: "", fp: "a" });
    keepNow("shop", "basket", now);
    keepAttempt("shop", "basket", { key: K2, of: "", fp: "b" }, [P1]);
    expect(keptAttempt("shop", "basket")).toEqual({ key: K2, of: "", fp: "b", prev: [P1], now });
    attemptRefused("shop", "basket", [P1]);
    expect(keptAttempt("shop", "basket")).toMatchObject({ key: "", prev: [P1] });
  });

  it("one kept before 24 Dec 2026 (keys alone) is still the order that was sent", () => {
    sessionStorage.setItem("bastah-checkout:shop", JSON.stringify({ key: K2, fp: "a", prev: [K1, "x", 5, null] }));
    expect(keptAttempt("shop", "basket")).toMatchObject({ key: K2, of: "", fp: "a", prev: [P1] });
  });

  it("an order that is in leaves nothing, and nothing is kept before the first press", () => {
    keepNow("shop", "basket", now);
    expect(keptAttempt("shop", "basket")).toBeNull();
    keepAttempt("shop", "basket", { key: K1, of: "", fp: "a" });
    keepAttempt("shop", "basket", null);
    expect(keptAttempt("shop", "basket")).toBeNull();
    keepAttempt("shop", "quick", { key: K1, of: "", fp: "a" });
    expect(keptAttempt("shop", "basket")).toBeNull();
    attemptRefused("shop", "quick", []);
    expect(keptAttempt("shop", "quick")).toBeNull();
  });

  it("knows an answer from none", () => {
    expect(orderAnswered(200, { result: "ok" })).toBe(true);
    expect(orderAnswered(409, { result: "changed" })).toBe(true);
    expect(orderAnswered(429, null)).toBe(true);
    for (const [status, body] of [[0, {}], [200, null], [200, {}], [408, null], [502, null], [500, { result: "error" }]] as const) expect(orderAnswered(status, body)).toBe(false);
  });
});

describe("the basket once an order is in", () => {
  it("only what was ordered goes, by amount too", () => {
    expect(withoutOrdered({ "1": 3, "2": 1, "5|M": 2 }, [{ id: 1, qty: 2 }, { id: 5, qty: 2, size: "M" }])).toEqual({ "1": 1, "2": 1 });
  });
  it("a size and a colour are their own lines", () => {
    expect(withoutOrdered({ "7~red|M": 1, "7~blue|M": 1, "7~red|L": 1, "71": 1 }, [{ id: 7, qty: 1, size: "M", colour: { id: "red" } }])).toEqual({ "7~blue|M": 1, "7~red|L": 1, "71": 1 });
  });
  it("an order without the colour takes the product's own entries, no more than ordered", () => {
    expect(withoutOrdered({ "7~red": 1, "7~blue": 2, "71": 1 }, [{ id: 7, qty: 2 }])).toEqual({ "7~blue": 1, "71": 1 });
  });
  it("a line he took out meanwhile changes nothing", () => {
    const basket = { "2": 1 };
    expect(withoutOrdered(basket, [{ id: 1, qty: 1 }])).toBe(basket);
  });
});

describe("a picker shows what is sent", () => {
  const list = { en: ["Amman", "Irbid"], ar: ["عمّان", "إربد"] };
  it("in the page's language, and its prompt for a city no longer there", () => {
    expect(pickedIn("إربد", list, "en")).toBe("Irbid");
    expect(pickedIn("Irbid", list, "ar")).toBe("إربد");
    expect(pickedIn("Irbid", list, "en")).toBe("Irbid");
    expect(pickedIn("Aqaba", list, "en")).toBe("");
    expect(pickedIn("", list, "ar")).toBe("");
  });
});

it("a refused choice: only the way to pay went, the delivery did, or nothing is left to pay with", () => {
  const say = (fields: string[], pays: number) => refusedChoice(new Set(fields), pays);
  expect([say(["pay"], 1), say(["pay"], 0), say(["city"], 1), say(["city", "pay"], 1), say(["fulfil", "pay"], 0), say(["name"], 1)]).toEqual(["errPay", "noPay", "optionsChanged", "optionsChanged", "noPay", null]);
});
