/* An order he adds by hand: what the form asks, the order it makes, and one form is one order */
import { beforeEach, describe, expect, it } from "vitest";
import { SALES_TAX_DEFAULTS } from "../diwan/platformSettings";
import { ORDER_NUMBER_KEY } from "../orderNumbers";
import type { Product } from "../records";
import { ORDER_LIMITS } from "../safeOrder";
import { manualFeeOk, manualTotal, manualWrong, type ManualForm } from "./manualOrder";
import { ask, clear, NOW, order, orders, product, saved } from "./ownOrdersKit";

const FORM = "nabcdefgh1";
const form: ManualForm = { customer: " Ali Ahmad ", phone: "0791234567", way: "own", city: "Amman", address: " Gardens street ", fee: "2.125", pay: "cash", note: " call first ", lines: [{ id: 1, qty: 3 }, { id: 2, qty: 1, size: "M" }] };
const products = [
  product(1, { price: 10.1, cost: 4, sku: "AB-1", vatBp: 400, images: ["/demo/1.jpg", "/demo/2.jpg"], quantity: 1 }),
  product(2, { price: 20, sale: 15, kind: "clothing", sizes: [{ name: "M", quantity: 0 }], hidden: true }),
  product(3, { price: null as never }),
  product(4, { deletedAt: NOW }),
];
const add = (value: Partial<ManualForm> = {}, expect = 47.425, id = FORM, facts = {}) => ask("add", id, { value: { ...form, ...value }, expect }, { tax: SALES_TAX_DEFAULTS, ...facts });

beforeEach(() => {
  clear();
  saved["seen-products"] = JSON.stringify(products);
  saved["seen-setup"] = JSON.stringify({ shipping: { mode: "own", cities: ["Amman", "Irbid"] } });
  saved["seen-invoice"] = JSON.stringify({ taxOn: true, taxNumber: "12345678" });
});

describe("the order it makes", () => {
  it("is the one the form made: prices, cost, tax rate and SKU as they are now, no stock taken", async () => {
    const before = saved["seen-products"];
    expect(await add()).toEqual({ data: { number: 1001 } });
    expect(order(1001)).toEqual({
      id: 1001, customer: "Ali Ahmad", phone: "0791234567", total: 47.425, status: "pending", channel: 0, created: NOW, form: FORM,
      fulfil: "delivery", shipBy: "own", city: "Amman", address: "Gardens street", delivery: 2.125, pay: "cash", note: "call first", taxNumber: "12345678",
      items: [
        { id: 1, name: "P1", qty: 3, price: 10.1, image: "/demo/1.jpg", cost: 4, vatBp: 400, sku: "AB-1" },
        { id: 2, name: "P2", qty: 1, price: 15, size: "M", vatBp: SALES_TAX_DEFAULTS.standard },
      ],
    });
    expect(saved["seen-products"]).toBe(before);
    expect(saved[ORDER_NUMBER_KEY]).toBe("1001");
  });

  it("a store not registered for sales tax keeps no rate and no number", async () => {
    saved["seen-invoice"] = JSON.stringify({ taxOn: false, taxNumber: "12345678" });
    await add();
    expect(order(1001).items?.[0]).not.toHaveProperty("vatBp");
    expect(order(1001).taxNumber ?? "").toBe("");
  });

  it("a pickup has no city, address or fee; a city not in his list is left out", async () => {
    await add({ way: "pickup", fee: "9", note: "" }, 45.3);
    expect(order(1001)).toMatchObject({ fulfil: "pickup", shipBy: "pickup", total: 45.3 });
    for (const f of ["city", "address", "note"]) expect(order(1001)).not.toHaveProperty(f);
    expect(order(1001).delivery ?? 0).toBe(0);
    await add({ city: "Aqaba" }, 47.425, "nabcdefgh2");
    expect(order(1002)).not.toHaveProperty("city");
  });

  it("goes first, with a number after every one ever given", async () => {
    saved["seen-orders"] = JSON.stringify([{ id: 1004, customer: "Sara", phone: "", total: 1, status: "pending", channel: 0, created: 1 }]);
    await add({}, 47.425, FORM, { storeNumber: 1009 });
    expect(orders().map((o) => o.id)).toEqual([1010, 1004]);
  });
});

describe("the boxes that are wrong", () => {
  const list = products as unknown as Product[];
  it.each<[Partial<ManualForm>, string[]]>([
    [{}, []],
    [{ customer: "A\u200b\u200b" }, ["name"]],
    [{ phone: "12345" }, ["phone"]],
    [{ phone: "٠٧٩١٢٣٤٥٦٧" }, []],
    [{ phone: "791234567" }, []],
    [{ address: "abc" }, ["address"]],
    [{ address: undefined, fee: undefined }, ["address", "fee"]],
    [{ way: "pickup", address: undefined, fee: undefined }, []],
    [{ fee: "2.1255" }, ["fee"]],
    [{ fee: "" }, ["fee"]],
    [{ lines: [] }, ["products"]],
    [{ lines: [{ id: 3, qty: 1 }, { id: 4, qty: 1 }] }, ["products"]],
    [{ lines: [{ id: 1, qty: Math.ceil(ORDER_LIMITS.total / 10.1) + 1 }] }, ["total"]],
  ])("%j", (part, wrong) => {
    expect(manualWrong({ ...form, ...part }, list)).toEqual(wrong);
  });

  it("the fee and the total, in whole fils", () => {
    expect(["2.125", "2", " 0.5 ", "2,5"].map(manualFeeOk)).toEqual([true, true, true, true]);
    expect(["2.1255", "1000", "", "1.", "1,250.50"].map(manualFeeOk)).toEqual([false, false, false, false, false]);
    expect(manualTotal([{ price: 10.1, qty: 3 }], 2.125)).toBe(32.425);
    expect(manualTotal([{ price: 0.1, qty: 1 }, { price: 0.2, qty: 1 }], 0)).toBe(0.3);
    expect(manualTotal([], 0)).toBe(0);
  });
});

describe("refused, and nothing is written", () => {
  const untouched = async (f: () => ReturnType<typeof ask>) => {
    const before = { ...saved };
    const r = await f();
    expect(saved).toEqual(before);
    return r;
  };

  it("a wrong box, a product gone, another price than he saw", async () => {
    expect(await untouched(() => add({ customer: "", phone: "1" }))).toMatchObject({ no: "invalid", more: { fields: ["name", "phone"] } });
    for (const id of [3, 4, 9]) expect(await untouched(() => add({ lines: [{ id: 1, qty: 3 }, { id, qty: 1 }] }))).toMatchObject({ no: "changed" });
    saved["seen-products"] = JSON.stringify([{ ...products[0], removed: NOW }, products[1]]);
    expect(await untouched(() => add())).toMatchObject({ no: "changed" });
    saved["seen-products"] = JSON.stringify([{ ...products[0], price: 11 }, products[1]]);
    expect(await untouched(() => add())).toMatchObject({ no: "changed" });
  });

  it("what is not an op", async () => {
    const no = { no: "not an op" };
    for (const part of [{ way: "dukkan" }, { pay: "card" }, { status: "delivered" }, { total: 1 }, { lines: [{ id: 1, qty: 0 }] }, { lines: [{ id: 1, qty: 1.5 }] }, { lines: [{ id: 1, qty: 1, price: 1 }] }, { customer: "x".repeat(500) }, { note: 5 }]) expect(await add(part as never)).toEqual(no);
    expect(await add({}, "47" as never)).toEqual(no);
    expect(await add({}, 47.425, "1001")).toEqual(no);
  });
});

describe("one form, one order", () => {
  it("the same words again: the same order, also once it moved on or its prices changed", async () => {
    await add();
    const before = { ...saved };
    expect(await add()).toEqual({ data: { number: 1001 } });
    expect(saved).toEqual(before);
    await ask("move", 1001, { moves: [{ id: 1001, from: "pending", to: "shipping" }] });
    saved["seen-products"] = "[]";
    expect(await add()).toEqual({ data: { number: 1001 } });
    expect(orders()).toHaveLength(1);
  });

  it("other words while it is new: the same order with the new ones", async () => {
    await add();
    expect(await add({ customer: "Omar", way: "pickup", note: undefined, lines: [{ id: 1, qty: 1 }] }, 10.1)).toEqual({ data: { number: 1001 } });
    expect(orders()).toHaveLength(1);
    expect(order(1001)).toMatchObject({ customer: "Omar", fulfil: "pickup", shipBy: "pickup", total: 10.1, status: "pending", created: NOW, form: FORM });
    expect(order(1001).items).toHaveLength(1);
    for (const f of ["city", "address", "note"]) expect(order(1001)).not.toHaveProperty(f);
  });

  it("other words once it moved on or was deleted: changed", async () => {
    await add();
    await ask("delete", 1001, { from: "pending", reason: "a test order" });
    expect(await add({ customer: "Omar" })).toEqual({ no: "changed", id: "1001" });
    expect(order(1001).customer).toBe("Ali Ahmad");
  });

  it("never the order his preview made, nor one that was a sale since", async () => {
    await add();
    const [had] = orders();
    saved["seen-orders"] = JSON.stringify([{ ...had, channel: 1, held: false, coupon: { code: "TEN", discount: 1 } }]);
    const before = { ...saved };
    expect(await add({ customer: "Omar" })).toEqual({ no: "changed", id: "1001" });
    expect(saved).toEqual(before);
    saved["seen-orders"] = JSON.stringify([had]);
    expect(await add({ customer: "Omar" }, 47.425, FORM, { formSold: true })).toEqual({ no: "changed", id: "1001" });
    expect(await add({}, 47.425, FORM, { formSold: true })).toEqual({ data: { number: 1001 } });
    expect(orders()).toEqual([had]);
  });

  it("two forms with the very same words are two orders", async () => {
    await add();
    expect(await add({}, 47.425, "nabcdefgh2")).toEqual({ data: { number: 1002 } });
    expect(orders().map((o) => o.id)).toEqual([1002, 1001]);
  });
});
