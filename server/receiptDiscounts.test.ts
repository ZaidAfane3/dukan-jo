/* An order's emails name each discount beside what it gave: a free delivery code on the delivery row, the others on the
   discount's row (review round 5, B1) */
import { describe, expect, it } from "vitest";
import { orderForEmail } from "./orderEmailData";
import { orderNoticeFrame, orderPlacedEmail } from "./emailWords";

const ship = { id: "s", code: "SHIPIT", name: "D4", dtype: "ship", amount: 3 };
const auto = { id: "a", code: "", name: "عشرة بالمئة", dtype: "order", amount: 1.269 };
const bags = { id: "b", code: "BAGS50", name: "D3", dtype: "prod", amount: 5.35 };
const row = { number: 7, created_at: new Date(0), items: [{ id: 1, name: "Bag", qty: 1, price: 12.685 }], subtotal: "12.685", discount: "1.269", delivery_fee: "0.000", total: "11.416", coupon: "SHIPIT", discounts: [ship, auto], fulfil: "delivery", ship_by: "dukkan", fee_open: false, city: "Amman", payment_method: "cash", customer_name: "S", customer_email: "", lang: "en" };
/* the two rows' notes without the marks that keep each name's direction, in the customer's email and the merchant's */
const notes = async (lang: "ar" | "en", more: object) => {
  const o = await orderForEmail({ query: async () => ({ rows: [{ ...row, ...more }] }) } as never, "1", { number: 7 }, "S");
  const of = (r?: { sums: { label: string; note?: string }[] }) => r?.sums.slice(1).map((x) => x.note?.replace(/[⁦-⁩]/g, "") ?? null);
  const customer = of(orderNoticeFrame(lang, "received", o!).receipt);
  expect(of(orderPlacedEmail(lang, { number: 7, total: 1, count: 1, order: o! }).receipt)).toEqual(customer);
  return customer;
};

describe("the receipt's discounts", () => {
  it("a delivery code is on the delivery, the automatic discount on the discount", async () => {
    expect(await notes("en", {})).toEqual(["Code: SHIPIT", "عشرة بالمئة"]);
    expect(await notes("ar", {})).toEqual(["الكود: SHIPIT", "عشرة بالمئة"]);
  });
  it("a delivery code alone: no discount row", async () => {
    expect(await notes("en", { discount: "0", discounts: [ship] })).toEqual(["Code: SHIPIT"]);
  });
  it("a code and an automatic one share the row, both named", async () => {
    const more = { discount: "8.087", delivery_fee: "3", coupon: "BAGS50", discounts: [bags, auto] };
    expect(await notes("en", more)).toEqual([null, "Code: BAGS50, عشرة بالمئة"]);
    expect(await notes("ar", more)).toEqual([null, "الكود: BAGS50، عشرة بالمئة"]);
  });
  it("an older order kept only its code: beside the discount, or the free delivery when there is none", async () => {
    expect(await notes("en", { discounts: null })).toEqual([null, "Code: SHIPIT"]);
    expect(await notes("en", { discounts: null, discount: "0" })).toEqual(["Code: SHIPIT"]);
  });
  it("long names are cut and many are counted", async () => {
    const many = Array.from({ length: 5 }, (_, i) => ({ ...auto, id: `a${i}`, name: "x".repeat(80) }));
    const note = (await notes("en", { discounts: many }))![1]!;
    expect(note.length).toBeLessThan(140);
    expect(note).toMatch(/\+2$/);
  });
});
