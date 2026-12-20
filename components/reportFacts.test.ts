/* The facts kept for the reports (components/reportFacts.ts): each order line's cost, VAT rate and SKU from when it was
   sold, the waived delivery fee, the stock moves between two copies of the products and his own orders' status changes. */
import { describe, expect, it } from "vitest";
import { cleanOrder, cleanProduct } from "./records";
import { STATUS_KEYS } from "./ordersContent";
import { SALES_TAX_DEFAULTS } from "./diwan/platformSettings";
import { cleanSku, handOrderMoves, handOrderTax, lineFacts, lineSku, productVat, stockLeaves, stockMoves, taxNumberAtSale, taxRegistered, typedSku, waivedFee } from "./reportFacts";

const tax = SALES_TAX_DEFAULTS;

describe("lineFacts (what a line keeps of its product when it is sold)", () => {
  const p = { id: 1, name: "Oud", price: 40, cost: 12.345, sku: "OUD-1", vatBp: 800 };

  it("copies the cost price and SKU; the VAT rate only with a tax number", () => {
    expect(lineFacts(p, {}, tax)).toEqual({ cost: 12.345, vatBp: 800, sku: "OUD-1" });
    expect(lineFacts(p, {}, null)).toEqual({ cost: 12.345, sku: "OUD-1" });
  });

  it("a product with no cost price keeps none (never a made-up 0); no product: nothing", () => {
    expect(lineFacts({ ...p, cost: null }, {}, null)).toEqual({ sku: "OUD-1" });
    expect(lineFacts(undefined, {}, tax)).toEqual({});
  });

  it("is a copy: changing the product later never changes the line", () => {
    const prod = { ...p };
    const line = lineFacts(prod, {}, tax);
    prod.cost = 99;
    prod.vatBp = 1600;
    expect(line).toEqual({ cost: 12.345, vatBp: 800, sku: "OUD-1" });
  });

  it("VAT: the chosen rate when it is one of Diwan's, else Diwan's standard rate", () => {
    expect(productVat({}, tax)).toBe(1600);
    expect(productVat({ vatBp: 400 }, tax)).toBe(400);
    expect(productVat({ vatBp: 1234 }, tax)).toBe(1600);
    expect(productVat({ vatBp: 0 }, tax)).toBe(0);
  });

  it("a store is registered for sales tax only with the switch on and a tax number typed", () => {
    expect(taxRegistered({ taxOn: true, taxNumber: "123456" })).toBe(true);
    expect(taxRegistered({ taxOn: true, taxNumber: "" })).toBe(false);
    expect(taxRegistered({ taxOn: false, taxNumber: "123456" })).toBe(false);
    expect(taxRegistered(null)).toBe(false);
  });

  it("SKU: the colour's own, else the size's own, else the product's", () => {
    const shirt = { id: 2, kind: "clothing", sizes: [{ name: "M", quantity: 3 }], sku: "SH", skus: { "s:M": "SH-M", "c:red": "SH-RED" } };
    expect(lineSku(shirt, { size: "M", colour: { id: "red" } })).toBe("SH-RED");
    expect(lineSku(shirt, { size: "M" })).toBe("SH-M");
    expect(lineSku(shirt, { size: "L" })).toBe("SH");
  });

  it("SKUs are cleaned like codes: Latin letters, digits and . - _ /, at most 40", () => {
    expect(cleanSku(" ab-12 / x ")).toBe("ab-12/x");
    expect(cleanSku("٤٥٦")).toBe("456");
    /* marks before the first letter or digit go, the code stays (r2 PR #47) */
    expect(cleanSku("-x")).toBe("x");
    expect(cleanSku(`-${"A".repeat(60)}`)).toBe("A".repeat(40));
    expect(cleanSku("عطر")).toBe("");
    expect(cleanSku("A".repeat(60))).toHaveLength(40);
  });

  it("the records keep them: a product's SKUs and rate, an order line's facts", () => {
    const prod = cleanProduct({ id: 3, name: "Cap", price: 5, kind: "clothing", sizes: [{ name: "L", quantity: 1 }], sku: "CAP", skus: { "s:L": "CAP-L", "s:XXL": "gone", "c:zz": "gone" }, vatBp: 400 });
    expect(prod).toMatchObject({ sku: "CAP", skus: { "s:L": "CAP-L" }, vatBp: 400 });
    const order = cleanOrder({ id: 1001, customer: "A", status: "pending", items: [{ id: 3, name: "Cap", qty: 1, price: 5, cost: 2.5, vatBp: 1600, sku: "CAP-L" }] });
    expect(order?.items?.[0]).toMatchObject({ cost: 2.5, vatBp: 1600, sku: "CAP-L" });
  });
});

describe("waivedFee (the delivery fee a free delivery discount waived)", () => {
  it("the fee it would have paid, only when free delivery made it free", () => {
    expect(waivedFee({ ships: true, fulfil: "delivery", free: true, fee: 3 })).toBe(3);
    expect(waivedFee({ ships: true, fulfil: "delivery", free: false, fee: 3 })).toBeNull();
    expect(waivedFee({ ships: true, fulfil: "pickup", free: true, fee: 3 })).toBeNull();
    expect(waivedFee({ ships: false, fulfil: "delivery", free: true, fee: 3 })).toBeNull();
    /* his own courier with no fee set: nothing known to waive */
    expect(waivedFee({ ships: true, fulfil: "delivery", free: true, fee: null })).toBeNull();
    expect(waivedFee({ ships: true, fulfil: "delivery", free: true, fee: 0 })).toBeNull();
  });
});

describe("stockMoves (every change of a counted stock)", () => {
  const plain = (q: number, extra = {}) => ({ id: 1, name: "Oud", quantity: q, ...extra });
  const shirt = (m: number, l: number) => ({ id: 2, name: "Shirt", kind: "clothing", sizes: [{ name: "M", quantity: m }, { name: "L", quantity: l }] });
  const hoodie = (redM: number) => ({ id: 3, name: "Hoodie", kind: "clothing", sizes: [{ name: "M", quantity: 0 }], colours: [{ id: "red", ar: "أحمر", en: "Red", hex: "#ff0000", sizes: { M: redM } }] });

  it("a product, a size and a colour each on its own; nothing when nothing changed", () => {
    expect(stockMoves([plain(10)], [plain(7)])).toEqual([{ productId: 1, size: "", colour: "", change: -3, after: 7, added: false }]);
    expect(stockMoves([shirt(5, 2)], [shirt(5, 4)])).toEqual([{ productId: 2, size: "L", colour: "", change: 2, after: 4, added: false }]);
    expect(stockMoves([hoodie(6)], [hoodie(1)])).toEqual([{ productId: 3, size: "M", colour: "red", change: -5, after: 1, added: false }]);
    expect(stockMoves([plain(10), shirt(1, 1)], [plain(10), shirt(1, 1)])).toEqual([]);
  });

  it("a new product counts as added; one put in the bin goes to 0; unlimited keeps no count", () => {
    expect(stockMoves([], [plain(4)])).toEqual([{ productId: 1, size: "", colour: "", change: 4, after: 4, added: true }]);
    expect(stockMoves([plain(4)], [plain(4, { deletedAt: 1 })])).toEqual([{ productId: 1, size: "", colour: "", change: -4, after: 0, added: false }]);
    /* an unlimited one put in the bin: marked, its stock before was No limit, not 0 */
    expect(stockMoves([plain(0, { unlimited: true })], [plain(0, { unlimited: true, deletedAt: 1 })])).toEqual([{ productId: 1, size: "", colour: "", change: 0, after: 0, added: false, fromUnlimited: true }]);
    expect(stockMoves([plain(4)], [plain(4, { unlimited: true })])).toEqual([{ productId: 1, size: "", colour: "", change: -4, after: null, added: false }]);
  });

  it("an unlimited product with colours and no sizes is one No limit leaf, never its colours' numbers (r2 PR #47)", () => {
    const oud = (unlimited: boolean, b: number, g: number) => ({ id: 5, name: "Oud", quantity: b + g, unlimited, colours: [{ id: "blk", ar: "أسود", en: "Black", hex: "#000000", quantity: b }, { id: "gld", ar: "ذهبي", en: "Gold", hex: "#ffd700", quantity: g }] });
    expect([...stockLeaves([oud(true, 0, 0)]).values()]).toEqual([{ productId: 5, size: "", colour: "", stock: null }]);
    expect([...stockLeaves([oud(true, 4, 6)]).values()]).toEqual([{ productId: 5, size: "", colour: "", stock: null }]);
    expect([...stockLeaves([oud(false, 4, 6)]).values()].map((l) => l.stock)).toEqual([4, 6]);
    /* a sale or a colour's old number changing on an unlimited product is no stock move */
    expect(stockMoves([oud(true, 4, 6)], [oud(true, 3, 6)])).toEqual([]);
  });

  it("`only` reads just the products named", () => {
    expect(stockMoves([plain(10), shirt(1, 1)], [plain(9), shirt(0, 1)], new Set([1]))).toHaveLength(1);
    expect(stockLeaves([plain(1), shirt(1, 1)]).size).toBe(3);
  });
});

describe("handOrderMoves (his own orders' status changes, from his saves)", () => {
  const o = (id: number, status: string, total = 10) => ({ id, status, total, customer: "A" });

  it("a new order, a changed status; the same status twice is nothing", () => {
    expect(handOrderMoves([o(5, "pending")], [o(5, "processing"), o(6, "pending", 7.5)], STATUS_KEYS)).toEqual([
      { orderNo: 5, from: "pending", to: "processing", total: 10 },
      { orderNo: 6, from: null, to: "pending", total: 7.5 },
    ]);
    expect(handOrderMoves([o(5, "pending")], [o(5, "pending")], STATUS_KEYS)).toEqual([]);
  });

  it("a deleted order is no change; a status that is not one is not read", () => {
    expect(handOrderMoves([o(5, "pending")], [], STATUS_KEYS)).toEqual([]);
    expect(handOrderMoves([], [o(5, "lost")], STATUS_KEYS)).toEqual([]);
  });
});

/* R33 (finding 14 of 20 Dec 2026): a hand order's lines take their VAT rate only from Diwan's list as the server sent it
   to this page. Before it answered, the page has only the starting values or an old copy kept in this browser, which
   may give a rate Diwan does not (a product's 12% missing from an old list became 16%, kept for good). */
describe("handOrderTax: a hand order's rates only from the settings the server sent", () => {
  const live = { rates: [1600, 1200, 0], standard: 1600 };
  const stale = [SALES_TAX_DEFAULTS, { rates: [1600, 400], standard: 1000 }];
  const products = [{ id: 1, name: "Oud", vatBp: 1200 }, { id: 2, name: "Box", vatBp: 400 }, { id: 3, name: "Musk" }, { id: 4, name: "Bread", vatBp: 0 }];

  it("a hand order made before the settings answer never keeps a rate the live Diwan list would not give", () => {
    for (const copy of stale)
      for (const p of products) {
        const got = handOrderTax(true, false, copy);
        expect(got.unheard).toBe(true);
        const vat = lineFacts(p, {}, got.tax).vatBp;
        /* no rate at all, never one from the old copy */
        expect(vat === undefined || vat === productVat(p, live)).toBe(true);
        expect(vat).toBeUndefined();
      }
  });
  it("once heard, each line keeps the rate the live list gives", () => {
    const got = handOrderTax(true, true, live);
    expect(got.unheard).toBe(false);
    expect(products.map((p) => lineFacts(p, {}, got.tax).vatBp)).toEqual([1200, 1600, 1600, 0]);
  });
  it("a store not registered keeps no rate and has nothing to wait for", () => {
    expect(handOrderTax(false, false, live)).toEqual({ tax: null, unheard: false });
    expect(handOrderTax(false, true, live)).toEqual({ tax: null, unheard: false });
  });
  it("the tax number an order keeps: the store's while registered, else \"\"", () => {
    expect(taxNumberAtSale({ taxOn: true, taxNumber: "123456789" })).toBe("123456789");
    expect(taxNumberAtSale({ taxOn: false, taxNumber: "123456789" })).toBe("");
    expect(taxNumberAtSale({ taxOn: true, taxNumber: "" })).toBe("");
    expect(taxNumberAtSale(null)).toBe("");
  });
});

describe("the SKU box never shows a code that is saved empty (r1 PR #47)", () => {
  it("a code that starts with marks is saved without them, never empty", () => {
    expect(cleanSku("-0042")).toBe("0042");
    expect(cleanSku("/A12")).toBe("A12");
    expect(cleanSku("._-/x")).toBe("x");
    expect(cleanSku("-")).toBe("");
    /* marks after the first letter or digit stay */
    expect(cleanSku("A12-")).toBe("A12-");
    expect(cleanSku(" A-1 / 2 ")).toBe("A-1/2");
    /* what the box shows after he leaves it (cleanSku) is what is saved: cleaning again changes nothing */
    for (const v of ["-0042", "/A12", "-A12", "A-1/2", "٤٥٦", " _ab"]) expect(cleanSku(cleanSku(typedSku(v)))).toBe(cleanSku(typedSku(v)));
  });

  /* r2 PR #47: the box dropped a mark on every keystroke, so deleting the "A" of "A-100" lost the dash too */
  it("the box keeps what he types while he edits: a mark left first stays until he leaves it", () => {
    expect(typedSku("-100")).toBe("-100");
    expect(typedSku("B-100")).toBe("B-100");
    expect(typedSku("-0042")).toBe("-0042");
    /* spaces and characters a SKU never has still go as he types */
    expect(typedSku(" A 1#2")).toBe("A12");
    expect(typedSku("٤٥٦")).toBe("456");
  });
});
