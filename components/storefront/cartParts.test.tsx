/* The cart page's own parts (cartParts.tsx): a line in another size or colour, the reward steps, the note, and what each
   of them shows in the cart */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { cartRewards, getsAt } from "../discounts";
import type { Coupon } from "../records";
import { movedLine } from "./basketKeys";
import { CartPanel } from "./Cart";
import { canPick, LinePicks, RewardSteps, sampleOffers } from "./cartParts";
import type { ThemeFx } from "./config";
import type { StoreProduct } from "./useStoreData";

const product = (x: Partial<StoreProduct> = {}): StoreProduct => ({ id: 1, name: "Abaya", price: 50, sale: null, image: "", quantity: 9, category: "", ...x }) as StoreProduct;
const sized = product({ sizes: [{ name: "52", quantity: 5 }, { name: "54", quantity: 2 }, { name: "56", quantity: 0 }] });
const both = product({ id: 2, sizes: [{ name: "S", quantity: 3 }, { name: "M", quantity: 3 }], colours: [{ id: "red", ar: "أحمر", en: "Red", hex: "#ff0000", quantity: 3, sizes: { S: 3, M: 0 } }, { id: "blue", ar: "أزرق", en: "Blue", hex: "#0000ff", quantity: 3, sizes: { S: 0, M: 3 } }] } as Partial<StoreProduct>);
const offer = (x: Partial<Coupon>): Coupon => ({ id: "o", type: 0, name: "Sale", code: "", kind: "percent", value: 10, minOrder: 60, start: "", end: "", limit: 0, validDays: 0, used: 0, active: true, method: "auto", dtype: "order", comb: { prod: true, order: true, ship: true }, ...x }) as Coupon;
const ship = (x: Partial<Coupon> = {}) => offer({ id: "f", type: 1, kind: "shipping", dtype: "ship", value: 0, minOrder: 200, ...x });

describe("a line of the cart in another size or colour", () => {
  it("keeps its place and its count", () => {
    expect(Object.entries(movedLine({ "9": 1, "1|52": 2, "8|x": 1 }, sized, { size: "52" }, { size: "54" }))).toEqual([["9", 1], ["1|54", 2], ["8|x", 1]]);
  });
  it("joins the line that already has the new size, and never takes more than there is", () => {
    expect(movedLine({ "1|52": 2, "1|54": 1 }, sized, { size: "52" }, { size: "54" })).toEqual({ "1|54": 2 });
  });
  it("a size with none left, the same size, or a line that is not there: nothing moves", () => {
    const m = { "1|52": 2 };
    expect(movedLine(m, sized, { size: "52" }, { size: "56" })).toBe(m);
    expect(movedLine(m, sized, { size: "52" }, { size: "52" })).toBe(m);
    expect(movedLine(m, sized, { size: "54" }, { size: "52" })).toBe(m);
  });
  it("a colour keeps the size", () => {
    expect(movedLine({ "2~red|S": 1 }, { ...both, colours: (both.colours ?? []).map((c) => ({ ...c, sizes: { S: 2, M: 2 } })) }, { size: "S", colour: "red" }, { size: "S", colour: "blue" })).toEqual({ "2~blue|S": 1 });
  });
  it("a colour without this size left comes in the size it has", () => {
    const p = product({ sizes: [{ name: "S", quantity: 1 }, { name: "M", quantity: 1 }], colours: [{ id: "red", ar: "أحمر", en: "Red", hex: "#f00", quantity: 1, sizes: { S: 1 } }, { id: "blue", ar: "أزرق", en: "Blue", hex: "#00f", quantity: 1, sizes: { M: 1 } }] } as never);
    const html = renderToStaticMarkup(<LinePicks p={p} size="S" colour="red" lang="en" onPick={() => {}} />);
    const button = (k: string) => html.match(new RegExp(`<button[^>]*data-pick="\\d+:${k}"[^>]*>`))?.[0] ?? "";
    expect(button("colour:blue")).not.toContain("disabled");
    expect(button("size:M")).toContain("disabled");
  });
  it("one size alone has nothing to change", () => {
    expect([canPick(product()), canPick(product({ sizes: [{ name: "One", quantity: 3 }] })), canPick(sized)]).toEqual([false, false, true]);
  });
});

describe("the reward steps", () => {
  it("only the store's own running offers for everyone that ask for an amount, the lowest first", () => {
    const list = [ship(), offer({}), offer({ id: "code", method: undefined, code: "X" }), offer({ id: "off", active: false }), offer({ id: "new", who: "new" }), offer({ id: "any", minOrder: 0 }), ship({ id: "f2", minOrder: 300 })];
    expect(cartRewards(list).map((r) => [r.id, r.gives, r.min])).toEqual([["o", "order", 60], ["f", "ship", 200]]);
    expect(cartRewards([])).toEqual([]);
  });
  it("says what is left for the next one, in both languages", () => {
    const steps = cartRewards([ship(), offer({})]).map((r) => ({ ...r, left: r.gives === "ship" ? 40 : 0 }));
    const html = (lang: "ar" | "en") => renderToStaticMarkup(<RewardSteps steps={steps} lang={lang} amount={(n) => `${n} JOD`} />);
    expect(html("ar")).toContain("وتحصل على توصيل مجاني");
    expect(html("en")).toContain("more to get free delivery");
    expect(html("en")).toContain("10% off");
    expect(renderToStaticMarkup(<RewardSteps steps={[]} lang="en" amount={String} />)).toBe("");
  });
  it("a discount another one keeps out is not promised", () => {
    const input = (list: Coupon[], price: number, code?: string) => ({ list, code, lines: [{ id: 1, qty: 1, price }], delivery: true, fee: 3, customer: null });
    const alone = { comb: { prod: false, order: false, ship: false } };
    const five = offer({ minOrder: 40, value: 5, ...alone }), free = ship({ minOrder: 25, ...alone });
    /* free delivery saves more than 5% of 40, and the two don't combine */
    expect(getsAt(input([five, free], 30), five.id, 10)).toBe(false);
    expect(getsAt(input([five], 30), five.id, 10)).toBe(true);
    const all = { comb: { prod: true, order: true, ship: true } };
    expect(getsAt(input([{ ...five, ...all }, { ...free, ...all }], 30), five.id, 10)).toBe(true);
  });
  it("the sample's offers fit its prices", () => {
    const [a, b] = sampleOffers([product({ price: 40 }), product({ id: 3, price: 60 }), product({ id: 4, price: 50 })]);
    expect([a.minOrder, b.minOrder]).toEqual([100, 200]);
    expect(sampleOffers([])).toEqual([]);
  });
});

describe("the cart page of a theme", () => {
  const cart = (fx: ThemeFx[], x: { sampleOffers?: Coupon[]; hide?: never[] } = {}, lines = [{ p: sized, qty: 2, size: "52" }, { p: product({ id: 7, name: "Bag" }), qty: 1 }]) =>
    renderToStaticMarkup(<CartPanel page look="luxe" fx={fx} moveLine={() => {}} open onClose={() => {}} lang="en" lines={lines} products={lines.map((l) => l.p)} setQty={() => {}} fd={{ on: false, min: 25 }} priceLanguage="en" onCleared={() => {}} shipMode={null} {...x} />);
  it("nothing new in a theme without the switches", () => {
    expect(cart([])).not.toMatch(/data-sf-(picks|rewards|cartnote|clear)|Shopping bag/);
    expect(cart([])).toContain("Size");
  });
  it("cartPick: every size as a button, the one with none left off", () => {
    const html = cart(["cartPick"]);
    expect(html.match(/data-pick="1:size:/g)).toHaveLength(3);
    expect(html).toMatch(/aria-pressed="false" disabled="" data-pick="1:size:56"/);
    expect(html).toMatch(/aria-pressed="true" data-pick="1:size:52"/);
  });
  it("cartNote, cartClear and the page's name", () => {
    expect(cart(["cartNote"])).toContain('data-sf-cartnote="open"');
    expect(cart(["cartNoteFold"])).toContain('data-sf-cartnote="fold"');
    const bag = cart(["cartClear"]);
    expect(bag).toContain("Clear all");
    expect(bag).toMatch(/Shopping bag<span[^>]*>: (<!-- -->)?3 items/);
  });
  it("cartRewards: the store's offers, and nothing when it has none", () => {
    expect(cart(["cartRewards"])).not.toContain("data-sf-rewards");
    const html = cart(["cartRewards"], { sampleOffers: [offer({}), ship()] });
    expect(html).toContain("data-sf-rewards");
    expect(html).toContain("You have it");
  });
});
