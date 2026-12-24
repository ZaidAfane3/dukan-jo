/* An order he places in his own store preview: what the checkout offers, what it costs, and the order that is kept */
import { beforeEach, describe, expect, it } from "vitest";
import { SETTING_DEFAULTS } from "../diwan/platformSettings";
import { deliveryWaived } from "../orderFacts";
import { cleanOrder } from "../records";
import type { SavedSetup } from "../setup";
import { wayOf } from "../storeNumbers";
import type { Row } from "./kinds";
import type { OrderFacts } from "./ownOrders";
import { ask, clear, discounts, move, NOW, order, orders, product, products, saved } from "./ownOrdersKit";
import { previewCustomer, previewTerms, type PlacedPreview, type PreviewForm, type PreviewSettings } from "./previewOrder";

const FORM = "nabcdefgh1";
const SHIP = SETTING_DEFAULTS.dukkan_ship;
const settings: PreviewSettings = {
  pays: ["cash", "cliq"],
  ship: { ...SHIP, price: 3, cities: [{ en: "Irbid", ar: "إربد" }, { en: "Amman", ar: "عمان" }], levels: { ...SHIP.levels, on: true, express: { ...SHIP.levels.express, on: true, price: 5, cities: null }, sameDay: { ...SHIP.levels.sameDay, on: false } } },
  features: SETTING_DEFAULTS.discount_features,
  emailOnly: true,
};
const form: PreviewForm = { name: "Sara Ali", phone: "0791234567", email: "", fulfil: "delivery", city: "Amman", address: "Gardens street", note: "", deliveryNote: "", pay: "cash", lines: [{ id: 1, qty: 2 }] };
const place = (part: Partial<PreviewForm>, expect: number, facts: OrderFacts = {}, id = FORM, more: object = {}) => ask("preview", id, { value: { ...form, ...part }, expect, ...more }, { preview: settings, ...facts });
const placed = (r: Awaited<ReturnType<typeof ask>>) => ("data" in r ? r.data?.placed : r) as PlacedPreview;
const setup = (shipping: object | null, more: object = {}) => (saved["seen-setup"] = JSON.stringify({ shipping, ...more }));
const coupon = (id: string, more: object): Row => ({ id, type: "discount", name: id, code: "", kind: "percent", value: 10, minOrder: 0, start: "", end: "", limit: 0, validDays: 0, used: 0, active: true, ...more });
const FREE = coupon("cfree", { dtype: "ship", kind: "shipping", method: "auto", value: 0 });

beforeEach(() => {
  clear();
  saved["seen-products"] = JSON.stringify([
    product(1, { images: ["/demo/1.jpg"], cost: 4, sku: "AB-1" }),
    product(2, { kind: "digital", price: 5 }),
    product(3, { hidden: true }),
    product(4, { categories: ["عطور"] }),
  ]);
  setup({ mode: "seen" });
});

describe("the order that is kept", () => {
  it("has the saved prices, cost and SKU and Bastah Ship's fee, and takes no stock before he confirms it", async () => {
    const r = placed(await place({ note: " hi " }, 23));
    expect(order(1001)).toEqual({
      id: 1001, customer: "Sara Ali", phone: "+962791234567", total: 23, status: "pending", channel: 1, held: false, created: NOW, form: FORM,
      fulfil: "delivery", city: "Amman", address: "Gardens street", note: "hi", pay: "cash", delivery: 3, feeOpen: false, shipBy: "dukkan", taxNumber: "",
      items: [{ id: 1, name: "P1", qty: 2, price: 10, image: "/demo/1.jpg", cost: 4, sku: "AB-1" }],
    });
    expect(r).toEqual({ number: 1001, items: order(1001).items, subtotal: 20, discount: 0, coupon: null, names: [], delivery: 3, feeOpen: false, fulfil: "delivery", total: 23, ships: true, nextLater: false });
    expect(products()[0].quantity).toBe(10);
    await move(1001, "pending", "processing");
    expect(products()[0].quantity).toBe(8);
  });

  it("registered for sales tax: each line keeps its rate, and the order his number", async () => {
    saved["seen-invoice"] = JSON.stringify({ taxOn: true, taxNumber: "123456789" });
    await place({}, 23, { tax: SETTING_DEFAULTS.sales_tax } as OrderFacts);
    expect(order(1001)).toMatchObject({ taxNumber: "123456789", items: [{ cost: 4, vatBp: 1600 }] });
  });

  it("a code that takes nothing off is not on the order and none of its uses is counted; one that does is on its lines", async () => {
    saved["seen-coupons"] = JSON.stringify([coupon("c1", { code: "SHIP", dtype: "ship", kind: "shipping", value: 0 }), coupon("c2", { code: "TEN", dtype: "prod", picks: [1] })]);
    setup({ mode: "seen" }, { pickup: true, pickupAddress: { city: "Amman", address: "Street 1" } });
    await place({ code: "SHIP", fulfil: "pickup" }, 20);
    expect(order(1001)).not.toHaveProperty("coupon");
    expect(discounts().map((d) => d.used)).toEqual([0, 0]);
    await place({ code: "TEN" }, 21, {}, "nabcdefgh2");
    expect(order(1002).items).toMatchObject([{ off: 2 }]);
  });

  it("a size he renamed meanwhile is said with the cart as it can be ordered now", async () => {
    saved["seen-products"] = JSON.stringify([product(1, { kind: "clothing", quantity: 1, sizes: [{ name: "Medium", was: ["M"], quantity: 1 }] } as never)]);
    expect(await place({ lines: [{ id: 1, qty: 2, size: "M" }] }, 23)).toMatchObject({ no: "lines", more: { items: [{ size: "Medium", qty: 1 }], sizes: [{ id: 1, from: "M", to: "Medium" }] } });
  });

  it("a code: what it takes off, its use counted once, said again as it was placed", async () => {
    saved["seen-coupons"] = JSON.stringify([coupon("c1", { code: "SAVE10", limit: 1 }), coupon("cnext", { type: 3, code: "NEXT5", validDays: 30 })]);
    const r = await place({ code: "save10" }, 21);
    expect(placed(r)).toMatchObject({ discount: 2, coupon: "SAVE10", total: 21, nextLater: true });
    expect(order(1001)).toMatchObject({ coupon: { code: "SAVE10", discount: 2 }, discounts: ["c1"], total: 21 });
    expect(discounts().map((d) => d.used)).toEqual([1, 0]);
    const before = { ...saved };
    expect(await place({ code: "save10" }, 21)).toEqual(r);
    expect(saved).toEqual(before);
    /* another checkout: the code is used up */
    expect(await place({ code: "save10" }, 21, {}, "nabcdefgh2")).toMatchObject({ no: "coupon", more: { why: expect.any(String) } });
    expect(saved).toEqual(before);
  });

  it("a digital product: nothing to deliver, no fee, never a pickup, the email alone is enough", async () => {
    setup({ mode: "seen" }, { pickup: true });
    const r = placed(await place({ lines: [{ id: 2, qty: 1 }], fulfil: "pickup", phone: "", email: "A@b.co", city: "", address: "" }, 5));
    expect(r).toMatchObject({ ships: false, delivery: 0, total: 5, fulfil: "delivery" });
    expect(order(1001)).toMatchObject({ shipBy: "none", fulfil: "delivery", email: "a@b.co", phone: "" });
  });

  it("a pickup", async () => {
    setup({ mode: "seen" }, { pickup: true });
    await place({ fulfil: "pickup", city: "", address: "" }, 20);
    expect(order(1001)).toMatchObject({ fulfil: "pickup", total: 20 });
    expect(order(1001).delivery ?? 0).toBe(0);
  });

  it("a discount on a category named in the other language", async () => {
    saved["seen-categories"] = JSON.stringify([{ id: "n:1", ar: "عطور", en: "Perfumes" }]);
    saved["seen-coupons"] = JSON.stringify([coupon("ccat", { dtype: "prod", method: "auto", applies: "cats", cats: ["Perfumes"], value: 50 })]);
    expect(placed(await place({ lines: [{ id: 4, qty: 1 }] }, 8))).toMatchObject({ discount: 5, total: 8 });
  });
});

describe("the delivery", () => {
  it("a faster speed at its own price", async () => {
    expect(await place({ speed: "express" }, 23)).toMatchObject({ no: "changed" });
    expect(placed(await place({ speed: "express" }, 25))).toMatchObject({ delivery: 5, total: 25 });
  });

  it("free delivery covers the standard speed and not a faster one", async () => {
    saved["seen-coupons"] = JSON.stringify([FREE]);
    expect(placed(await place({}, 20))).toMatchObject({ delivery: 0, feeOpen: false, total: 20 });
    expect(placed(await place({ speed: "express" }, 25, {}, "nabcdefgh2"))).toMatchObject({ delivery: 5, total: 25 });
    expect(discounts()[0].used).toBe(1);
  });

  it("his own courier: his fee, his options, and a fee the store confirms", async () => {
    const options = [{ id: "ofast", name: { ar: "سريع", en: "Fast" }, price: 7, time: { ar: "", en: "" }, on: true }];
    const rules = { ...SHIP.rules, ownSpeeds: true, ownMax: 3, freeChoice: true };
    const preview = { ...settings, ship: { ...settings.ship, rules } };
    setup({ mode: "own", fee: 2, options, free: ["ofast"] });
    expect(placed(await place({}, 22, { preview }))).toMatchObject({ delivery: 2 });
    expect(placed(await place({ speed: "ofast" }, 27, { preview }, "nabcdefgh2"))).toMatchObject({ delivery: 7 });
    saved["seen-coupons"] = JSON.stringify([FREE]);
    expect(placed(await place({ speed: "ofast" }, 20, { preview }, "nabcdefgh3"))).toMatchObject({ delivery: 0 });
    setup({ mode: "own" });
    expect(placed(await place({}, 20, { preview }, "nabcdefgh4"))).toMatchObject({ delivery: 0, feeOpen: false });
    saved["seen-coupons"] = "[]";
    expect(placed(await place({}, 20, { preview }, "nabcdefgh5"))).toMatchObject({ delivery: 0, feeOpen: true });
    expect(order(1005).feeOpen).toBe(true);
    /* its proof is not in yet: no delivery */
    expect(await place({}, 20, { preview: { ...preview, courierApproved: false } }, "nabcdefgh6")).toMatchObject({ no: "invalid", more: { fields: expect.arrayContaining(["fulfil"]) } });
  });

  it("the order says who takes it, the option picked by its name, and the fee his courier is still paid; Bastah Ship never gets it, so that one is no cost", async () => {
    const options = [{ id: "ofast", name: { ar: "سريع جدًا", en: "Fast" }, price: 7, time: { ar: "", en: "" }, on: true }];
    const preview = { ...settings, ship: { ...settings.ship, rules: { ...SHIP.rules, ownSpeeds: true, ownMax: 3, freeChoice: true } } };
    const facts = async (part: Partial<PreviewForm>, expect: number) => {
      const { number } = placed(await place(part, expect, { preview }, `nabcdefg${String(orders().length).padStart(2, "0")}`));
      const { shipBy, speedName, waivedFee } = order(number);
      return [shipBy, speedName, waivedFee, deliveryWaived(order(number))];
    };
    setup({ mode: "own", fee: 2, options, free: ["ofast"] }, { pickup: true });
    expect(await facts({}, 22)).toEqual(["own", undefined, undefined, null]);
    saved["seen-coupons"] = JSON.stringify([FREE]);
    expect(await facts({}, 20)).toEqual(["own", undefined, 2, { fee: 2, exact: false }]);
    expect(await facts({ speed: "ofast" }, 20)).toEqual(["own", options[0].name, 7, { fee: 7, exact: false }]);
    expect(await facts({ fulfil: "pickup", city: "", address: "" }, 20)).toEqual(["pickup", undefined, undefined, null]);
    expect(await facts({ lines: [{ id: 2, qty: 1 }] }, 5)).toEqual(["none", undefined, undefined, null]);
    /* no fee of his: nothing known was waived */
    setup({ mode: "own" });
    expect(await facts({}, 20)).toEqual(["own", undefined, undefined, null]);
    setup({ mode: "seen" });
    expect(await facts({}, 20)).toEqual(["dukkan", undefined, undefined, null]);
    expect(await facts({ speed: "express" }, 25)).toEqual(["dukkan", { en: "Express", ar: "سريع" }, undefined, null]);
    /* one kept before these were on it is read as it was */
    const { shipBy: _by, speedName: _speed, waivedFee: _fee, ...old } = order(1002) as Row;
    expect(cleanOrder(old)).toMatchObject({ id: 1002, delivery: 0, total: 20 });
    expect([wayOf(cleanOrder(old) as never), deliveryWaived(cleanOrder(old) as never)]).toEqual(["none", null]);
  });

  it("shown free, or to be confirmed by the store: placed only when it still is, though the total is the same", async () => {
    setup({ mode: "own" });
    const shown = (feeOpen: unknown, id = FORM) => place({}, 20, {}, id, { feeOpen });
    const before = { ...saved };
    expect(await shown(false)).toMatchObject({ no: "delivery", more: { ask: true, fee: 0 } });
    expect(saved).toEqual(before);
    expect(await shown("no")).toEqual({ no: "not an op" });
    expect(placed(await shown(true))).toMatchObject({ feeOpen: true, total: 20 });
    saved["seen-coupons"] = JSON.stringify([FREE]);
    expect(await shown(true, "nabcdefgh2")).toMatchObject({ no: "delivery", more: { ask: false, fee: 0 } });
    expect(placed(await shown(false, "nabcdefgh2"))).toMatchObject({ feeOpen: false, delivery: 0 });
    /* another total too: that is what changed */
    expect(await place({}, 22, {}, "nabcdefgh3", { feeOpen: true })).toMatchObject({ no: "changed" });
  });

  it("what the checkout offers", () => {
    const terms = (s: object | null, asked: object = {}, more: object = {}) => previewTerms(s as SavedSetup | null, { ...settings, ...more }, { ships: true, city: "Amman", ...asked }, NOW);
    expect(terms({ shipping: { mode: "seen" } })).toMatchObject({ delivers: true, pickup: false, cities: { en: ["Amman", "Irbid"], ar: ["عمان", "إربد"] }, fulfils: ["delivery"], pays: ["cliq", "cash"], fee: 3, feeAsk: false, covered: true });
    expect(terms({ shipping: { mode: "seen" } }).speeds.map((x) => x.level)).toEqual(["standard", "express"]);
    expect(terms({ shipping: { mode: "seen" } }, { city: "Nowhere" })).toMatchObject({ speeds: [], speed: null, fee: 3 });
    expect(terms({ shipping: null, pickup: true })).toMatchObject({ delivers: false, fulfils: ["pickup"], fulfil: "pickup", speeds: [], fee: 0 });
    expect(terms(null)).toMatchObject({ delivers: false, fulfils: [], fulfil: "delivery" });
    expect(terms({ shipping: { mode: "own" } }, {}, { courierApproved: false }).delivers).toBe(false);
    expect(terms({ shipping: { mode: "seen" } }, {}, { courierApproved: false }).delivers).toBe(true);
    expect(terms({ shipping: { mode: "seen" }, pays: ["cliq"] }).pays).toEqual(["cliq"]);
  });
});

describe("colours and sizes", () => {
  const colours = [{ id: "a", ar: "أحمر", en: "Red", hex: "#FF0000", quantity: 5, images: ["/demo/7.jpg"] }, { id: "b", ar: "أزرق", en: "Blue", hex: "#0000FF", quantity: 0 }];

  it("a colour is kept with its own picture; with none left it can't be ordered", async () => {
    saved["seen-products"] = JSON.stringify([product(1, { colours, colourPics: true, images: ["/demo/1.jpg"] } as never)]);
    await place({ lines: [{ id: 1, qty: 2, colour: "a" }] }, 23);
    expect(order(1001).items).toMatchObject([{ id: 1, qty: 2, image: "/demo/7.jpg", colour: { id: "a", ar: "أحمر", en: "Red" } }]);
    expect(await place({ lines: [{ id: 1, qty: 1, colour: "b" }] }, 13, {}, "nabcdefgh2")).toMatchObject({ no: "lines", more: { items: [] } });
  });

  it("with colours off in Diwan it is ordered without one", async () => {
    saved["seen-products"] = JSON.stringify([product(1, { colours, images: ["/demo/1.jpg"] } as never)]);
    await place({}, 23, { coloursOff: true });
    expect(order(1001).items?.[0]).toEqual({ id: 1, name: "P1", qty: 2, price: 10, image: "/demo/1.jpg" });
  });
});

describe("samples, while he has no product in his store", () => {
  const sample = { name: "Oud", price: 12.5, image: "/demo/perfume/p3.jpg" };

  it("are kept as they were shown, without a product's number", async () => {
    saved["seen-products"] = JSON.stringify([product(1, { hidden: true })]);
    const colour = { id: "a", ar: "أحمر", en: "Red", hex: "#FF0000" };
    await place({ lines: [{ id: 1, qty: 2, sample }, { id: 5, qty: 1, size: "M", colour: "a", sample: { name: "Shirt", price: 5, colour } }] }, 33);
    expect(order(1001).items).toEqual([{ name: "Oud", qty: 2, price: 12.5, image: "/demo/perfume/p3.jpg" }, expect.objectContaining({ name: "Shirt", qty: 1, price: 5, size: "M", colour: expect.objectContaining({ id: "a" }) })]);
    expect(order(1001).items?.[1]).not.toHaveProperty("id");
    /* confirmed: his hidden product with the same number is left alone */
    await move(1001, "pending", "processing");
    expect(products()[0].quantity).toBe(10);
  });

  it("are not read once he has one", async () => {
    await place({ lines: [{ id: 1, qty: 2, sample: { ...sample, price: 1 } }] }, 23);
    expect(order(1001).items?.[0]).toMatchObject({ id: 1, name: "P1", price: 10 });
    expect(await place({ lines: [{ id: 9, qty: 1, sample }] }, 15.5, {}, "nabcdefgh2")).toMatchObject({ no: "lines" });
  });

  it("a sample's categories count for the discounts on them", async () => {
    saved["seen-products"] = "[]";
    saved["seen-coupons"] = JSON.stringify([coupon("ccat", { dtype: "prod", method: "auto", applies: "cats", cats: ["Oud"], value: 50 })]);
    expect(placed(await place({ lines: [{ id: 1, qty: 1, sample: { ...sample, price: 10, cats: ["Oud"] } }] }, 8)).discount).toBe(5);
  });
});

describe("refused, and nothing is written", () => {
  const untouched = async (f: () => ReturnType<typeof ask>) => {
    const before = { ...saved };
    const r = await f();
    expect(saved).toEqual(before);
    return r;
  };

  it("a wrong form, a cart that can't be ordered, too much, another total", async () => {
    expect(await untouched(() => place({ name: "", phone: "1", city: "Nowhere", pay: "card" }, 23))).toMatchObject({ no: "invalid", more: { fields: ["name", "phone", "city", "pay"] } });
    expect(await untouched(() => place({ lines: [{ id: 1, qty: 11 }] }, 113))).toMatchObject({ no: "lines", more: { items: [{ id: 1, qty: 10 }] } });
    for (const id of [3, 9]) expect(await untouched(() => place({ lines: [{ id, qty: 1 }] }, 13))).toMatchObject({ no: "lines", more: { items: [] } });
    expect(await untouched(() => place({ code: "NOPE" }, 23))).toMatchObject({ no: "coupon", more: { why: "unknown" } });
    expect(await untouched(() => place({}, 22))).toMatchObject({ no: "changed" });
    saved["seen-products"] = JSON.stringify([product(1, { price: 90_000, unlimited: true })]);
    expect(await untouched(() => place({ lines: [{ id: 1, qty: 90 }] }, 8_100_003))).toMatchObject({ no: "too-big" });
  });

  it("what is not an op", async () => {
    const no = { no: "not an op" };
    for (const part of [{ lines: [] }, { lines: [{ id: 1, qty: 0 }] }, { lines: [{ id: 1, qty: 1, price: 1 }] }, { fee: 0 }, { total: 1 }, { name: 5 }, { lines: [{ id: 1, qty: 1, sample: { name: "x", price: -1 } }] }, { code: "x".repeat(41) }]) expect(await place(part as never, 23)).toEqual(no);
    expect(await place({}, null as never)).toEqual(no);
    expect(await place({}, 23, {}, "1001")).toEqual(no);
  });
});

const earlier = (rows: readonly Row[], phone: string, email: string) => previewCustomer(rows, phone, email) as { orders: number; used: string[] };
it("a customer's earlier orders: by mobile or email, not the cancelled ones", async () => {
  await place({ email: "a@b.co" }, 23);
  await place({}, 23, {}, "nabcdefgh2");
  await move(1002, "pending", "cancelled");
  const rows = orders() as unknown as Row[];
  expect(earlier(rows, "+962791234567", "").orders).toBe(1);
  expect(earlier(rows, "", "A@B.co ").orders).toBe(1);
  expect(earlier(rows, "0780000000", "").orders).toBe(0);
  expect(earlier([{ status: "pending", phone: "0791234567", discounts: ["c1", { id: "c2" }] }], "0791234567", "").used).toEqual(["c1", "c2"]);
});
