/* Edge cases of the store's checkout (components/safeOrder.ts): the checkout form (empty, Arabic, script-like, wrong
   choices), the cart priced again from the catalog (made-up products, odd quantities and ids, sizes, sold out, many
   lines) and customers' emails. */
import { describe, expect, it } from "vitest";
import { cartQty, checkCheckout, inboxKey, lineMost, priceCart, salePrice, stock, unitPrice, visitorEmail, type Sellable } from "./safeOrder";

describe("checkCheckout", () => {
  it("a delivered order with an Arabic name and Arabic digits in the phone", () => {
    const r = checkCheckout({ name: "سارة", phone: "٠٧٩١٢٣٤٥٦٧", city: "Amman", address: "شارع ١", pay: "cash" });
    expect(r).toEqual({ ok: true, value: { customer: "سارة", phone: "+962791234567", email: "", fulfil: "delivery", city: "Amman", address: "شارع ١", note: "", deliveryNote: "", pay: "cash" } });
  });

  it("an empty form names every missing field", () => {
    expect(checkCheckout({})).toEqual({ ok: false, errors: ["name", "phone", "city", "address", "pay"] });
  });

  it("wrong values are refused, never quietly changed", () => {
    const r = checkCheckout({ name: "<", phone: "123", email: "x", city: "Gaza", address: "  ", pay: "bitcoin" });
    expect(r).toEqual({ ok: false, errors: ["name", "phone", "email", "city", "address", "pay"] });
  });

  it("values of the wrong type (numbers, objects, arrays) are refused, not crashed on", () => {
    const r = checkCheckout({ name: 12345, phone: 791234567, email: ["a@b.co"], city: { en: "Amman" }, address: null, pay: ["cash"] });
    expect(r.ok).toBe(false);
  });

  it("script-like input is cleaned: no angle brackets reach the order", () => {
    const r = checkCheckout({ name: "<b>Sara</b>", phone: "0791234567", city: "عمّان", address: "<img src=x onerror=alert(1)> street", note: "<script>x</script>", pay: "cliq" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.customer).toBe("bSara/b");
      expect(r.value.address).not.toMatch(/[<>]/);
      expect(r.value.note).not.toMatch(/[<>]/);
    }
  });

  it("very long notes and addresses are cut to their limits", () => {
    const r = checkCheckout({ name: "Sara", phone: "0791234567", city: "Amman", address: "a".repeat(5000), note: "n".repeat(5000), deliveryNote: "d".repeat(5000), pay: "cash" });
    expect(r.ok && r.value.address.length).toBe(200);
    expect(r.ok && r.value.note.length).toBe(300);
    expect(r.ok && r.value.deliveryNote.length).toBe(200);
  });

  it("pickup the store no longer offers is refused (never turned into a delivery)", () => {
    expect(checkCheckout({ name: "Sara", phone: "0791234567", fulfil: "pickup", pay: "cash" }, { pickup: false })).toEqual({ ok: false, errors: ["fulfil"] });
    expect(checkCheckout({ name: "Sara", phone: "0791234567", fulfil: "pickup", pay: "cash" }, { pickup: true }).ok).toBe(true);
  });

  it("a way to pay the store does not take now is refused", () => {
    expect(checkCheckout({ name: "Sara", phone: "0791234567", city: "Amman", address: "street 1", pay: "card" }, { pays: ["cash"] })).toEqual({ ok: false, errors: ["pay"] });
  });

  it("email-only checkout: one of phone or email needed when nothing is delivered", () => {
    expect(checkCheckout({ name: "Sara", email: "S@X.co", pay: "cash", contact: "email" }, { ships: false, emailOnly: true })).toMatchObject({ ok: true, value: { email: "s@x.co", phone: "" } });
    expect(checkCheckout({ name: "Sara", pay: "cash", contact: "email" }, { ships: false, emailOnly: true })).toEqual({ ok: false, errors: ["email"] });
    /* anything delivered always needs the mobile */
    expect(checkCheckout({ name: "Sara", email: "s@x.co", city: "Amman", address: "street 1", pay: "cash" }, { emailOnly: true })).toEqual({ ok: false, errors: ["phone"] });
  });

  it("no delivery choice yet: a delivered order is refused", () => {
    expect(checkCheckout({ name: "Sara", phone: "0791234567", city: "Amman", address: "street 1", pay: "cash" }, { delivery: false })).toEqual({ ok: false, errors: ["fulfil"] });
  });

  it("a name of only invisible characters is no name", () => {
    expect(checkCheckout({ name: "​​​", phone: "0791234567", city: "Amman", address: "street 1", pay: "cash" })).toEqual({ ok: false, errors: ["name"] });
  });
});

describe("priceCart (the server prices the cart again from its catalog)", () => {
  const catalog: Sellable[] = [
    { id: 1, name: "Bag", price: 10, sale: 8, quantity: 3 },
    { id: 2, name: "Unlimited", price: 1.005, sale: null, quantity: 1_000_000 },
    { id: 3, name: "No price", price: null, sale: null, quantity: 5 },
    { id: 4, name: "Shirt", price: 5, sale: null, quantity: 4, sizes: [{ name: "M", quantity: 2 }, { name: "L", quantity: 2 }] },
    { id: 5, name: "Sold out", price: 5, sale: null, quantity: 0 },
  ];

  it("the catalog's price, the stock as the most, unknown and unsellable lines left out", () => {
    const r = priceCart([{ id: 1, qty: 5 }, { id: 3, qty: 1 }, { id: 99, qty: 1 }, { id: 5, qty: 1 }], catalog);
    expect(r.items).toEqual([{ id: 1, name: "Bag", qty: 3, price: 8 }]);
    expect(r.subtotal).toBe(24);
    expect(r.changed).toBe(true);
  });

  it("the same product sent twice (one id as text) is one line, still capped at its stock", () => {
    const r = priceCart([{ id: 1, qty: 2 }, { id: "1", qty: 2 }], catalog);
    expect(r.items).toEqual([{ id: 1, name: "Bag", qty: 3, price: 8 }]);
  });

  it("zero, negative, decimal, huge and not-a-number quantities", () => {
    expect(priceCart([{ id: 1, qty: 0 }, { id: 1, qty: -2 }, { id: 1, qty: NaN }, { id: 1, qty: "2" }], catalog).items).toEqual([]);
    expect(priceCart([{ id: 1, qty: 1.9 }], catalog).items[0].qty).toBe(1);
    /* an unlimited product: at most 999 in one order */
    expect(priceCart([{ id: 2, qty: 1e12 }], catalog).items[0].qty).toBe(999);
    expect(priceCart([{ id: 2, qty: 999 }], catalog).subtotal).toBe(1003.995);
  });

  it("odd ids are refused: decimals, words, objects", () => {
    for (const id of [1.5, "abc", {}, null, undefined, "1; DROP TABLE orders"]) expect(priceCart([{ id, qty: 1 }], catalog).items, String(id)).toEqual([]);
  });

  it("a product in sizes needs a size it has", () => {
    const r = priceCart([{ id: 4, qty: 3, size: "M" }, { id: 4, qty: 1, size: "XL" }, { id: 4, qty: 1 }], catalog);
    expect(r.items).toEqual([{ id: 4, name: "Shirt", qty: 2, price: 5, size: "M" }]);
  });

  it("not a list, junk lines, an empty catalog: an empty cart, never a crash", () => {
    expect(priceCart(null as never, catalog).items).toEqual([]);
    expect(priceCart([null, 5, "x"] as never, catalog).items).toEqual([]);
    expect(priceCart([], [])).toEqual({ items: [], subtotal: 0, changed: false });
  });

  it("at most 50 different lines in one order", () => {
    const many = Array.from({ length: 200 }, (_, i) => ({ id: i + 1, name: "p", price: 1, sale: null, quantity: 1 }));
    const r = priceCart(many.map((p) => ({ id: p.id, qty: 1 })), many);
    expect(r.items).toHaveLength(50);
    expect(r.changed).toBe(true);
  });

  it("prices, sale prices and stock read safely", () => {
    expect(unitPrice({ price: 10, sale: 10 })).toBe(10);
    expect(unitPrice({ price: -1 })).toBeNull();
    expect(unitPrice({ price: 1_000_000 })).toBe(1_000_000);
    expect(unitPrice({ price: 1_000_000.001 })).toBeNull();
    expect(salePrice(10, "5")).toBeNull();
    expect(stock("12")).toBe(12);
    expect(stock(-3)).toBe(0);
    expect(stock(1e12)).toBe(1_000_000);
    expect(lineMost(0)).toBe(0);
    expect(cartQty(5, "x")).toBe(0);
  });
});

describe("customers' emails", () => {
  it("visitorEmail: exactly as typed (only case and outer spaces change), or refused", () => {
    expect(visitorEmail(" A@B.co ")).toBe("a@b.co");
    expect(visitorEmail("a+tag@gmail.com")).toBe("a+tag@gmail.com");
    for (const bad of ["a..b@c.co", ".a@b.co", "a.@b.co", "a@-b.co", "a@b-.co", "a@b.c", "<a>@b.co", "أحمد@مثال.com", `${"x".repeat(116)}@b.co`, "", 5]) expect(visitorEmail(bad), String(bad)).toBe("");
  });
  it("inboxKey: one inbox written many ways counts as one", () => {
    expect(inboxKey("N.ame+x@GMAIL.com")).toBe("name@gmail.com");
    expect(inboxKey("name@googlemail.com")).toBe("name@gmail.com");
    expect(inboxKey("noat")).toBe("noat");
    expect(inboxKey(null)).toBe("");
  });
});
