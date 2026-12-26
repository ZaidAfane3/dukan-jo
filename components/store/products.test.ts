/* A product sent as what he changed (products.ts): its stock as differences, so what sold meanwhile stays sold, whatever
   gets lost on the way. No database and no page: the server is one product and the answers it kept. */
import { describe, expect, it } from "vitest";
import { cleanProduct, type Product } from "../records";
import { renamedSizes, stockTaken, takeStock } from "../safeOrder";
import { LISTS, readKind, type Kind, type Row } from "./kinds";
import { holdOver, OPS, readOp, runOps, type Op, type OpRule } from "./ops";
import { addOf, applyProduct, cellsOf, MANY, movedInAll, newProduct, nextProductIds, orderLines, orderStock, productDiff, productList, productOnForm, productOnTop, productOps, undoAddOf, undoOf, viewOf, type Lost, type Moved, type ProductChange, type ProductFacts } from "./products";

const wire = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const product = (x: object = {}): Product => cleanProduct({ id: 5, name: "Shirt", price: 10, images: ["/media/a"], quantity: 10, unlimited: false, created: 1_700_000_000_000, ...x }) as Product;
const sized = (sizes: Record<string, number>, x: object = {}) => product({ kind: "clothing", sizes: Object.entries(sizes).map(([name, quantity]) => ({ name, quantity })), ...x });
const colour = (id: string, stock: number | Record<string, number>, x: object = {}) => ({ id, ar: "", en: id, hex: "#112233", ...(typeof stock === "number" ? { quantity: stock } : { sizes: stock }), ...x });
const stock = (p: Product) => Object.fromEntries(cellsOf(p).map((c) => [[c.size, c.colour].filter(Boolean).join("/") || "all", c.n]));

type Done = { item: Product; moved: Moved[] };
/* the server: its product, and the answer it kept for each request */
function server(start: Product) {
  const kept = new Map<string, Done>();
  const s = {
    item: start,
    send(key: string, c: ProductChange | null): Done {
      const r = s.ask(key, c);
      if (typeof r === "string") throw new Error(r);
      return r;
    },
    ask(key: string, c: ProductChange | null): Done | string {
      if (!c) return { item: s.item, moved: [] };
      const had = kept.get(key);
      if (had) return had;
      const r = applyProduct(s.item, wire(c));
      if (typeof r === "string") return r;
      s.item = wire(r.item);
      kept.set(key, wire(r));
      return wire(r);
    },
    sell(qty: number, size?: string, col?: string) {
      const t = stockTaken([s.item], [{ id: 5, qty, size, colour: col }]).lines[0];
      s.item = cleanProduct(takeStock([s.item], [{ ...t, qty: t.took }], { online: true })[0] as Record<string, unknown>) as Product;
      return t.took;
    },
    back(qty: number, size?: string, col?: string) {
      s.item = cleanProduct(takeStock([s.item], [{ id: 5, qty: -qty, size, colour: col }], { online: true })[0] as Record<string, unknown>) as Product;
    },
  };
  return s;
}
/* what a Save sends once the one that had no answer is answered */
const rest = (lost: ProductChange, answer: Done, saw: Product, now: Product, renamed?: Record<string, string>, before?: Lost) => productOnTop({ ...lost, moved: answer.moved, before } as Lost, answer.item, saw, now, renamed) as ProductChange | null;
const diff = (saw: Product, now: Product, renamed?: Record<string, string>) => productDiff(saw, now, renamed) as ProductChange;

describe("the stock he typed", () => {
  it("is a difference: what sold since he opened the form stays sold", () => {
    const s = server(product());
    const c = diff(s.item, product({ quantity: 8 }));
    expect(c).toEqual({ was: {}, set: {}, stock: [{ was: 10, set: 8 }] });
    s.sell(3);
    expect(s.send("a", c).moved).toEqual([{ by: -2 }]);
    expect(stock(s.item)).toEqual({ all: 5 });
    s.back(3);
    expect(stock(s.item)).toEqual({ all: 8 });
  });

  it("is never below none, and the answer says what was really taken", () => {
    const s = server(product());
    s.sell(7);
    expect(s.send("a", diff(product(), product({ quantity: 0 }))).moved).toEqual([{ by: -3 }]);
    expect(stock(s.item)).toEqual({ all: 0 });
  });

  it("the same request twice moves it once, the kept answer both times", () => {
    const s = server(product());
    const c = diff(product(), product({ quantity: 8 }));
    const first = s.send("a", c);
    s.sell(1);
    expect(s.send("a", c)).toEqual(first);
    expect(stock(s.item)).toEqual({ all: 7 });
  });

  it("only the cells he changed are sent, each with what he saw in it", () => {
    const saw = sized({ S: 4, M: 5 });
    expect(diff(saw, sized({ S: 4, M: 7 })).stock).toEqual([{ size: "M", was: 5, set: 7 }]);
    expect(productDiff(saw, sized({ S: 4, M: 5 }))).toBeNull();
    const two = product({ colours: [colour("red", 1), colour("blue", 2)] });
    expect(diff(two, product({ colours: [colour("red", 3), colour("blue", 2)] }))).toEqual({ was: {}, set: {}, stock: [{ colour: "red", was: 1, set: 3 }] });
  });

  it("two devices, the same cell: both differences", () => {
    const s = server(product());
    s.send("a", diff(product(), product({ quantity: 12 })));
    s.send("b", diff(product(), product({ quantity: 7 })));
    expect(stock(s.item)).toEqual({ all: 9 });
  });

  it("a cell that is not there any more, or that he did not know of, is said, and nothing is done", () => {
    const c = diff(sized({ S: 4, M: 5 }), sized({ S: 3, M: 7 }));
    expect(applyProduct(sized({ S: 4 }), c)).toBe("changed");
    expect(applyProduct(product({ unlimited: true }), diff(product(), product({ quantity: 8 })))).toBe("changed");
    const added = diff(sized({ S: 4 }), sized({ S: 4, L: 2 }));
    expect(applyProduct(sized({ S: 4, L: 6 }), added)).toBe("changed");
    /* the very same one, made there already */
    expect(applyProduct(sized({ S: 4, L: 2 }), added)).toMatchObject({ moved: [] });
  });
});

describe("no limit, and back to a number", () => {
  it("to no limit: the last number stays for later; to a number: what he typed", () => {
    const s = server(product());
    const off = diff(s.item, product({ unlimited: true, quantity: 10 }));
    expect(off).toEqual({ was: { unlimited: false }, set: { unlimited: true } });
    expect(s.send("a", off).moved).toEqual([{ by: -10, gone: true }]);
    expect(s.item).toMatchObject({ unlimited: true, quantity: 10 });
    expect(stock(s.item)).toEqual({});
    const on = diff(s.item, product({ quantity: 0 }));
    expect(on).toEqual({ was: { unlimited: true }, set: { unlimited: false }, stock: [{ was: null, set: 0 }] });
    s.send("b", on);
    expect(s.item).toMatchObject({ unlimited: false, quantity: 0 });
  });

  it("more than 999 is no limit, one saved so before keeps its number", () => {
    const big = applyProduct(product(), diff(product(), product({ quantity: 1500 }))) as Done;
    expect(big.item).toMatchObject({ unlimited: true, quantity: 0 });
    expect(big.moved).toEqual([{ by: -10, gone: true }]);
    const old = product({ quantity: 1500 });
    expect((applyProduct(old, diff(old, product({ quantity: 1600 }))) as Done).item).toMatchObject({ unlimited: false, quantity: 1600 });
    /* a product in colours counts them together */
    const two = product({ colours: [colour("red", 1), colour("blue", 2)] });
    expect((applyProduct(two, diff(two, product({ colours: [colour("red", 600), colour("blue", 500)] }))) as Done).item).toMatchObject({ unlimited: false, quantity: 1100 });
  });
});

describe("sizes and colours", () => {
  it("a renamed size keeps its number, its old name, its code and each colour's cell, with a new number at once", () => {
    const cols = (m: string, n: number) => ({ colours: [colour("red", { S: 1, [m]: n }), colour("blue", { S: 2, [m]: 3 })] });
    const saw = sized({ S: 0, M: 0 }, { ...cols("M", 4), skus: { "s:M": "MM", "c:red": "RR" } });
    const s = server(saw);
    s.sell(1, "M", "red");
    const c = diff(saw, sized({ S: 0, Medium: 0 }, { ...cols("Medium", 6), skus: { "s:Medium": "MM", "c:red": "RR" } }), { M: "Medium" });
    expect(c.renamed).toEqual({ M: "Medium" });
    expect(c.stock).toEqual([{ size: "Medium", colour: "red", was: 4, set: 6 }]);
    expect(s.send("a", c).moved).toEqual([{ size: "Medium", colour: "red", by: 2 }]);
    expect(stock(s.item)).toEqual({ "S/red": 1, "Medium/red": 5, "S/blue": 2, "Medium/blue": 3 });
    expect(s.item.sizes).toEqual([{ name: "S", quantity: 3 }, { name: "Medium", quantity: 8, was: ["M"] }]);
    expect(s.item.quantity).toBe(11);
    expect(s.item.skus).toEqual({ "s:Medium": "MM", "c:red": "RR" });
    /* the order for the old name gives its piece back to it */
    s.back(1, "M", "red");
    expect(stock(s.item)["Medium/red"]).toBe(6);
  });

  it("a code another device gave the size meanwhile follows the new name", () => {
    const r = applyProduct(sized({ M: 4 }, { skus: { "s:M": "NEW" } }), diff(sized({ M: 4 }), sized({ Medium: 4 }), { M: "Medium" })) as Done;
    expect(r.item.skus).toEqual({ "s:Medium": "NEW" });
  });

  it("two names swapped, each with its own number, also when the row of names reads the same", () => {
    const saw = sized({ L: 3, M: 5 });
    const c = diff(saw, sized({ L: 5, M: 3 }), { M: "L", L: "M" });
    expect(c.stock).toBeUndefined();
    expect(stock((applyProduct(saw, wire(c)) as Done).item)).toEqual({ L: 5, M: 3 });
  });

  it("renamed to a name he deleted in the same Save; deleted and added again under its old name", () => {
    const saw = sized({ M: 5, L: 3 });
    const r = applyProduct(saw, diff(saw, sized({ L: 5 }), { M: "L" })) as Done;
    expect(stock(r.item)).toEqual({ L: 5 });
    expect(r.moved).toEqual([{ size: "L", by: -3, gone: true }]);
    const again = applyProduct(saw, diff(saw, sized({ Medium: 5, M: 2, L: 3 }), { M: "Medium" })) as Done;
    expect(stock(again.item)).toEqual({ Medium: 5, M: 2, L: 3 });
    expect(again.moved).toEqual([{ size: "M", by: 2 }]);
  });

  it("a new size or colour gets what he typed, one taken away goes with its pieces", () => {
    const saw = sized({ S: 4, M: 5 });
    const s = server(saw);
    s.sell(1, "M");
    expect(s.send("a", diff(saw, sized({ S: 4, L: 7 }))).moved).toEqual([{ size: "L", by: 7 }, { size: "M", by: -4, gone: true }]);
    expect(stock(s.item)).toEqual({ S: 4, L: 7 });
    const plain = product();
    const colours = applyProduct(plain, diff(plain, product({ colours: [colour("red", 6), colour("blue", 0)] }))) as Done;
    expect(colours.item.quantity).toBe(6);
    expect(colours.moved).toEqual([{ colour: "red", by: 6 }, { colour: "blue", by: 0 }, { by: -10, gone: true }]);
    const back = applyProduct(colours.item, diff(colours.item, product({ quantity: 9 }))) as Done;
    expect(back.item).toMatchObject({ quantity: 9 });
    expect(back.item.colours).toBeUndefined();
  });

  it("put in colours or sizes, or out of them, while some sold: told, never back in stock; saved again on what is there", () => {
    const plain = product();
    const sizes = sized({ S: 5, M: 5 });
    const cases: [Product, Product, string?][] = [
      [plain, product({ colours: [colour("red", 5), colour("blue", 5)] })],
      [plain, sized({ S: 5, M: 5 })],
      [sizes, plain, "S"],
      [sizes, sized({ S: 0, M: 0 }, { colours: [colour("red", { S: 5, M: 5 })] }), "M"],
    ];
    for (const [saw, now, size] of cases) {
      const s = server(saw);
      const c = diff(saw, now);
      expect(c.stockWas).toEqual(cellsOf(saw).map((x) => ({ ...(x.size ? { size: x.size } : {}), was: x.n })));
      s.sell(2, size);
      expect(s.ask("a", c)).toBe("changed");
      s.back(2, size);
      expect(s.ask("a", c)).toMatchObject({ item: { quantity: 10 } });
      /* the same on the newer product he was shown */
      const t = server(saw);
      t.sell(2, size);
      expect(t.ask("b", diff(t.item, productOnForm(saw, now, t.item).item))).toMatchObject({ item: { quantity: 10 } });
    }
    /* no limit any more, or a size only taken away: nothing is put anywhere */
    expect(diff(plain, product({ unlimited: true })).stockWas).toBeUndefined();
    expect(diff(sizes, sized({ S: 5 })).stockWas).toBeUndefined();
  });

  it("a size another device renamed: his number still finds it, his own rename is told", () => {
    const there = product({ kind: "clothing", sizes: [{ name: "Mid", quantity: 5, was: ["M"] }] });
    const saw = sized({ M: 5 });
    expect(stock((applyProduct(there, diff(saw, sized({ M: 7 }))) as Done).item)).toEqual({ Mid: 7 });
    expect(applyProduct(there, diff(saw, sized({ Medium: 5 }), { M: "Medium" }))).toBe("changed");
  });

  it("the same size twice is refused, one saved so before may stay", () => {
    const saw = sized({ M: 5 });
    const twice = { was: viewOfShape(saw), set: { ...viewOfShape(saw), sizes: ["M", "m"] } };
    expect(applyProduct(saw, twice)).toBe("size-twice");
    const old = sized({ "X L": 2, XL: 3 });
    expect(applyProduct(old, diff(old, sized({ "X L": 2, XL: 3 }, { name: "Shirts" })))).toMatchObject({ item: { name: "Shirts" } });
    expect(stock((applyProduct(old, diff(old, sized({ "X L": 2, XL: 9 }))) as Done).item)).toEqual({ "X L": 2, XL: 9 });
  });
});
const viewOfShape = (p: Product) => {
  const v = viewOf(p);
  return { kind: v.kind ?? null, sizes: v.sizes ?? null, colours: v.colours ?? null, colourPics: v.colourPics ?? null };
};

describe("Undo", () => {
  const undone = (saw: Product, now: Product, renamed?: Record<string, string>, first?: (s: ReturnType<typeof server>) => void, between?: (s: ReturnType<typeof server>) => void) => {
    const s = server(saw);
    first?.(s);
    const before = s.item;
    const c = diff(saw, now, renamed);
    const a = s.send("a", c);
    between?.(s);
    s.send("b", undoOf(c, a.item, a.moved));
    return { before, after: s.item };
  };
  const lines = (p: Product) => ({ ...viewOf(p), stock: stock(p) });

  it("saw 10, typed 0, the store had 3: 3 come back, not 10", () => {
    const r = undone(product(), product({ quantity: 0 }), undefined, (s) => s.sell(7));
    expect(stock(r.after)).toEqual({ all: 3 });
  });

  it("puts fields, sizes, colours, names and numbers back as they were", () => {
    const cols = (a: number) => [colour("red", { S: 1, M: a }), colour("blue", { S: 2, M: 3 })];
    const cases: [Product, Product, Record<string, string>?][] = [
      [product(), product({ name: "Coat", price: 12, sale: 9, quantity: 4, sku: "A1" })],
      [product(), product({ unlimited: true })],
      [product({ unlimited: true }), product({ quantity: 4 })],
      [product(), product({ quantity: 1500 })],
      [product(), sized({ S: 4, M: 6 })],
      [sized({ S: 4, M: 6 }), product({ quantity: 2 })],
      [product({ quantity: 590 }), product({ colours: [colour("red", 602), colour("green", 603)] })],
      /* sold out before it had colours: sold out again */
      [product({ quantity: 0 }), product({ colours: [colour("red", 4), colour("green", 3)] })],
      [sized({ M: 5, L: 0 }), sized({ M: 2, L: 9 }, { colours: [colour("red", { M: 2, L: 9 })] })],
      [sized({ S: 0, M: 0 }, { colours: cols(5) }), sized({ S: 3, M: 0 })],
      [sized({ S: 4, M: 6, L: 1 }), sized({ S: 4, Medium: 9, XL: 3 }), { M: "Medium" }],
      [sized({ L: 3, M: 5 }), sized({ L: 5, M: 3 }), { M: "L", L: "M" }],
      [sized({ M: 5, L: 3 }), sized({ L: 6 }), { M: "L" }],
      [sized({ S: 0, M: 0 }, { colours: cols(5) }), sized({ S: 9, M: 1 })],
      [sized({ S: 0, M: 0 }, { colours: cols(5) }), sized({ S: 0, Medium: 0 }, { colours: [colour("red", { S: 1, Medium: 8 }), colour("green", { S: 1, Medium: 1 })] }), { M: "Medium" }],
    ];
    for (const [saw, now, renamed] of cases) {
      const r = undone(saw, now, renamed);
      expect(lines(r.after)).toEqual(lines(r.before));
    }
  });

  it("what sold since stays sold, and what another device changed stays", () => {
    const r = undone(product(), product({ quantity: 8, name: "Coat" }), undefined, undefined, (s) => {
      s.sell(5);
      s.send("other", diff(s.item, { ...s.item, brand: "B" }));
    });
    expect(r.after).toMatchObject({ name: "Shirt", brand: "B", quantity: 5 });
  });

  it("put in colours, then one sold: it can't be undone into the pieces there were before", () => {
    const s = server(product());
    const c = diff(s.item, product({ colours: [colour("red", 5), colour("blue", 5)] }));
    const a = s.send("a", c);
    s.sell(1, undefined, "red");
    expect(s.ask("b", undoOf(c, a.item, a.moved))).toBe("changed");
    s.back(1, undefined, "red");
    expect(s.ask("b", undoOf(c, a.item, a.moved))).toMatchObject({ item: { quantity: 10 } });
  });

  it("what the server did not take is not undone", () => {
    const c = diff(product({ lowAt: 3 }), product({ lowAt: 9 }));
    const a = applyProduct(product({ lowAt: 3 }), c, { alerts: true }) as Done;
    expect(a).toMatchObject({ item: { lowAt: 3 }, moved: [] });
    expect(undoOf(c, a.item, a.moved)).toBeNull();
  });
});

describe("a Save after one that had no answer", () => {
  it("one he changed on, one he put back, one left as it was, whether the first was done or not", () => {
    for (const done of [true, false]) {
      for (const [typed, wanted] of [[6, 6], [10, 10], [8, 8]] as const) {
        const saw = product();
        const s = server(saw);
        const lost = diff(saw, product({ quantity: 8 }));
        if (done) s.send("a", lost);
        s.sell(3);
        const c = rest(lost, s.send("a", lost), saw, product({ quantity: typed }));
        if (typed === 8) expect(c).toBeNull();
        s.send("b", c);
        expect(stock(s.item)).toEqual({ all: wanted - 3 });
      }
    }
  });

  it("goes by what was really taken: saw 10, typed 0, the store had 3, then types 8: 1 left", () => {
    const saw = product();
    const s = server(saw);
    s.sell(7);
    const lost = diff(saw, product({ quantity: 0 }));
    s.send("b", rest(lost, s.send("a", lost), saw, product({ quantity: 8 })));
    expect(stock(s.item)).toEqual({ all: 1 });
  });

  it("the whole difference goes, also when the answer's own number is smaller", () => {
    const saw = product();
    const s = server(saw);
    s.sell(8);
    const lost = diff(saw, product({ quantity: 9 }));
    const a = s.send("a", lost);
    expect(stock(a.item)).toEqual({ all: 1 });
    s.back(8);
    s.send("b", rest(lost, a, saw, product({ quantity: 4 })));
    expect(stock(s.item)).toEqual({ all: 4 });
  });

  it("fields: what he changed on, what he put back, and nothing of another device's", () => {
    const saw = product({ brand: "A" });
    const s = server(saw);
    const lost = diff(saw, product({ brand: "A", name: "Coat", price: 12 }));
    const a = s.send("a", lost);
    s.send("other", diff(s.item, { ...s.item, notes: "soft" }));
    const c = rest(lost, a, saw, product({ brand: "B", price: 14 })) as ProductChange;
    expect(c).toEqual({ was: { price: 12, sale: null, name: "Coat", nameAr: null, nameEn: null, brand: "A" }, set: { price: 14, sale: null, name: "Shirt", nameAr: null, nameEn: null, brand: "B" } });
    s.send("b", c);
    expect(s.item).toMatchObject({ name: "Shirt", price: 14, brand: "B", notes: "soft" });
  });

  it("no limit, then a number again: what the store had, with his difference", () => {
    const saw = product();
    const s = server(saw);
    s.sell(4);
    const lost = diff(saw, product({ unlimited: true }));
    s.send("b", rest(lost, s.send("a", lost), saw, product({ quantity: 12 })));
    expect(s.item).toMatchObject({ unlimited: false, quantity: 8 });
    /* over 999 became no limit by itself: typed again it is nothing new, a smaller number is that one */
    const big = diff(saw, product({ quantity: 1500 }));
    const t = server(saw);
    const a = t.send("a", big);
    expect(rest(big, a, saw, product({ quantity: 1500 }))).toBeNull();
    t.send("b", rest(big, a, saw, product({ quantity: 500 })));
    expect(t.item).toMatchObject({ unlimited: false, quantity: 500 });
  });

  it("its Undo takes both back: the number, a size renamed, added, taken off", () => {
    const cases: [Product, Product, Product, Record<string, string>, Record<string, string>][] = [
      [product(), product({ quantity: 15 }), product({ quantity: 17, name: "Coat" }), {}, {}],
      [product(), product({ quantity: 4 }), product({ unlimited: true }), {}, {}],
      [product(), product({ unlimited: true }), product({ quantity: 6 }), {}, {}],
      [sized({ S: 4, M: 6 }), sized({ S: 4, Medium: 9 }), sized({ S: 5, Med: 12, L: 2 }), { M: "Medium" }, { M: "Med" }],
      [sized({ S: 4, M: 6 }), sized({ S: 7, Medium: 9 }), sized({ S: 7 }), { M: "Medium" }, {}],
      [sized({ S: 4 }), sized({ S: 4, L: 3 }), sized({ S: 4, L: 5 }), {}, {}],
      [sized({ S: 4 }), sized({ S: 4, L: 3 }), sized({ S: 1 }), {}, {}],
    ];
    for (const [saw, one, two, more, last] of cases) {
      const s = server(saw);
      const lost = diff(saw, one, more);
      const a = s.send("a", lost);
      const c = rest(lost, a, saw, two, last) as ProductChange;
      const b = s.send("b", c);
      s.send("undo", undoOf(diff(saw, two, last), b.item, movedInAll({ ...c, moved: b.moved, before: { ...lost, moved: a.moved } })));
      expect([stock(s.item), viewOf(s.item)]).toEqual([stock(saw), viewOf(saw)]);
    }
    /* one Save alone: its own answer says all */
    expect(movedInAll({ moved: [{ size: "M", by: 2 }, { size: "S", by: -4, gone: true }] })).toEqual([{ size: "M", by: 2 }, { size: "S", by: -4, gone: true }]);
  });

  it("a renamed size: renamed again, put back, or its name given to a new one", () => {
    const saw = sized({ S: 4, M: 5 });
    const lost = diff(saw, sized({ S: 4, Medium: 6 }), { M: "Medium" });
    const cases: [Product, Record<string, string> | undefined, Record<string, number>][] = [
      [sized({ S: 4, Mid: 7 }), { M: "Mid" }, { S: 4, Mid: 6 }],
      [saw, undefined, { S: 4, M: 4 }],
      [sized({ S: 4, M: 5, Medium: 2 }), undefined, { S: 4, M: 4, Medium: 2 }],
      [sized({ S: 4 }), undefined, { S: 4 }],
    ];
    for (const [now, renamed, wanted] of cases) {
      const s = server(saw);
      const a = s.send("a", lost);
      s.sell(1, "M");
      s.send("b", rest(lost, a, saw, now, renamed));
      expect(stock(s.item)).toEqual(wanted);
    }
  });

  it("a size taken away and put back has what the store had; a new one typed on is what he typed, less what sold", () => {
    const saw = sized({ S: 4, M: 5 });
    const s = server(saw);
    s.sell(2, "M");
    const lost = diff(saw, sized({ S: 4, L: 3 }));
    const a = s.send("a", lost);
    s.sell(1, "L");
    s.send("b", rest(lost, a, saw, sized({ S: 4, M: 5, L: 9 })));
    expect(stock(s.item)).toEqual({ S: 4, M: 3, L: 8 });
    /* a new one with none in it is his too */
    const t = server(saw);
    const none = diff(saw, sized({ S: 4, M: 5, L: 0 }));
    t.send("b", rest(none, t.send("a", none), saw, sized({ S: 4, M: 5, L: 2 })));
    expect(stock(t.item)).toEqual({ S: 4, M: 5, L: 2 });
  });

  it("the second had no answer either: both count, once each", () => {
    const saw = sized({ S: 4, M: 5 });
    const s = server(saw);
    s.sell(1, "M");
    const one = diff(saw, sized({ S: 4, Medium: 9 }), { M: "Medium" });
    const a = s.send("a", one);
    const two = rest(one, a, saw, sized({ S: 2, Mid: 7 }), { M: "Mid" }) as ProductChange;
    const b = s.send("b", two);
    s.sell(1, "Mid");
    s.send("c", rest(two, b, saw, sized({ S: 4, M: 6 }), undefined, { ...one, moved: a.moved }));
    expect(stock(s.item)).toEqual({ S: 4, M: 4 });
  });

  it("a new product: the answer gives it, the rest goes as a change of it", () => {
    const first = newProduct(wire(addOf(product({ quantity: 6 }))), 7, 1_700_000_000_000) as Done;
    const c = productDiff(first.item, { ...product({ quantity: 4, name: "Coat" }), id: 7 });
    expect(c).toMatchObject({ set: { name: "Coat" }, stock: [{ was: 6, set: 4 }] });
  });
});

describe("the form after another device's change", () => {
  it("his fields and differences stay on what is there now, and his next Save sends only them", () => {
    const saw = sized({ S: 4, M: 5 });
    const mine = sized({ S: 6, Medium: 5 }, { name: "Coat" });
    const there = product({ kind: "clothing", brand: "B", name: "Hat", sizes: [{ name: "S", quantity: 1 }, { name: "Mid", quantity: 2, was: ["M"] }] });
    const r = productOnForm(saw, mine, there, { M: "Medium" });
    expect(r.item).toMatchObject({ name: "Coat", brand: "B" });
    expect(stock(r.item)).toEqual({ S: 3, Medium: 2 });
    expect(r.renamed).toEqual({ Mid: "Medium" });
    const c = diff(there, r.item, r.renamed);
    expect(Object.keys(c.set)).toEqual(["name", "nameAr", "nameEn", "kind", "sizes", "colours", "colourPics"]);
    expect(stock((applyProduct(there, wire(c)) as Done).item)).toEqual({ S: 3, Medium: 2 });
  });
  it("both added the same size: his number shows; a size gone there whose number he changed is gone", () => {
    const saw = sized({ S: 4, M: 5 });
    const added = productOnForm(saw, sized({ S: 4, M: 5, L: 5 }), sized({ S: 4, M: 5, L: 9 }));
    expect(stock(added.item)).toEqual({ S: 4, M: 5, L: 5 });
    expect(stock(productOnForm(saw, sized({ S: 4, M: 8 }), sized({ S: 3 })).item)).toEqual({ S: 3 });
  });
});

/* ---------------- against a ledger ---------------- */

function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* A form: each size row has a mark of its own, so the ledger never goes by a name. "" is the product without sizes. */
type SizeRow = { mark: string; name: string; from?: string };
type Form = { unlimited: boolean; sizes: SizeRow[]; colours: string[]; n: Record<string, number> };
const at = (mark: string, col: string) => `${mark}|${col}`;
const cellsIn = (f: Form) => (f.unlimited ? [] : (f.sizes.length ? f.sizes.map((z) => z.mark) : [""]).flatMap((m) => (f.colours.length ? f.colours : [""]).map((c) => at(m, c))));
const productIn = (f: Form): Product => {
  const n = (m: string, c: string) => f.n[at(m, c)] ?? 0;
  const base = { unlimited: f.unlimited, ...(f.sizes.length ? { kind: "clothing" } : {}) };
  const colours = f.colours.map((c) => colour(c, f.sizes.length ? Object.fromEntries(f.sizes.map((z) => [z.name, n(z.mark, c)])) : n("", c)));
  return product({ ...base, quantity: n("", ""), sizes: renamedSizes(f.sizes.map((z) => ({ name: z.name, from: z.from, quantity: n(z.mark, "") }))), ...(colours.length ? { colours } : {}) });
};
const renamesIn = (f: Form) => Object.fromEntries(f.sizes.filter((z) => z.from && z.from !== z.name).map((z) => [z.from as string, z.name]));

/* One store's life. `start`: how much there is of everything: with a lot of it nothing ever runs out. */
function live(seed: number, shape: { sizes: boolean; colours: boolean }, start: number, steps: number) {
  const r = random(seed);
  const int = (n: number) => Math.floor(r() * n);
  const pick = <T,>(list: readonly T[]) => list[int(list.length)];
  let made = 0;
  const newSize = (): SizeRow => ({ mark: `m${++made}`, name: `Z${++made}` });
  const first: Form = { unlimited: false, sizes: shape.sizes ? [newSize(), newSize()] : [], colours: shape.colours ? ["red", "blue"] : [], n: {} };
  for (const c of cellsIn(first)) first.n[c] = start + int(6);
  const s = server(productIn(first));
  /* the store as it is: its sizes with the names they had (the last 5 and the one now), and the two ledgers.
     `meant`: what he meant, with what sold and came back. `told`: only what the answers and the orders said. */
  let sizes = first.sizes.map((z) => ({ mark: z.mark, names: [z.name] }));
  let { colours, unlimited } = first;
  let meant: Record<string, number> = { ...first.n };
  const told: Record<string, number> = { ...first.n };
  /* what sold (less) and came back (more) since the form opened */
  let since: Record<string, number> = {};
  const orders: { name?: string; col?: string; took: number }[] = [];
  const count = { sold: 0, back: 0, saves: 0, lost: 0, undone: 0, refused: 0 };
  const move = (cell: string, by: number) => {
    for (const l of [meant, told, since]) l[cell] = (l[cell] ?? 0) + by;
  };

  const sell = () => {
    const z = sizes.length ? pick(sizes) : null;
    const col = colours.length ? pick(colours) : undefined;
    /* an open basket may still say one of its last names */
    const name = z?.names[Math.max(0, z.names.length - 1 - int(3))];
    const qty = 1 + int(5);
    const cell = at(z?.mark ?? "", col ?? "");
    const took = s.sell(qty, name, col);
    expect(took).toBe(unlimited ? 0 : Math.min(qty, told[cell]));
    count.sold++;
    if (!took) return;
    move(cell, -took);
    orders.push({ name, col, took });
  };
  const giveBack = () => {
    if (!orders.length) return;
    const [o] = orders.splice(int(orders.length), 1);
    /* a return brings some of them, a cancel all */
    const n = r() < 0.4 ? 1 + int(o.took) : o.took;
    if (n < o.took) orders.push({ ...o, took: o.took - n });
    s.back(n, o.name, o.col);
    count.back++;
    /* the size that has its name now, else the one that had it */
    const z = sizes.find((x) => x.names.at(-1) === o.name) ?? sizes.find((x) => x.names.includes(o.name as string));
    if (unlimited || (o.name && !z)) return;
    /* the product has no colours any more: the size's own; it has some since: the first; its colour is gone: nowhere */
    const col = !colours.length ? "" : (o.col ?? colours[0]);
    if (!col || colours.includes(col)) move(at(z?.mark ?? "", col), n);
  };
  const meanwhile = () => {
    for (let k = int(4); k > 0; k--) if (r() < 0.6) sell(); else giveBack();
  };

  const opened = (): Form => ({
    unlimited,
    sizes: sizes.map((z) => ({ mark: z.mark, name: z.names.at(-1) as string, from: z.names.at(-1) })),
    colours,
    n: Object.fromEntries(cellsNow()),
  });
  const cellsNow = () => cellsOf(s.item).map((c) => [at(c.size ? (sizes.find((z) => z.names.at(-1) === c.size)?.mark ?? "?") : "", c.colour), c.n] as const);
  /* a row that was not there when the form opened has nothing to know it by but its name: another name, another size */
  const call = (g: Form, z: SizeRow, name: string) => {
    z.name = name;
    if (z.from) return;
    const was = z.mark;
    z.mark = `m${++made}`;
    for (const c of ["", "red", "blue", "green"]) if (at(was, c) in g.n) g.n[at(z.mark, c)] = g.n[at(was, c)];
  };
  /* he types on */
  const edit = (f: Form): Form => {
    const g: Form = { ...f, sizes: f.sizes.map((z) => ({ ...z })), n: { ...f.n } };
    for (let k = 1 + int(3); k > 0; k--) {
      const what = r();
      if (what < 0.5) {
        for (const c of cellsIn(g)) if (r() < 0.5) g.n[c] = Math.max(0, g.n[c] + int(9) - 4);
      } else if (what < 0.65 && g.sizes.length) call(g, pick(g.sizes), `Z${++made}`);
      else if (what < 0.7 && g.sizes.length > 1 && g.sizes[1].from) [g.sizes[0].name, g.sizes[1].name] = [g.sizes[1].name, g.sizes[0].name];
      else if (what < 0.78 && g.sizes.length && g.sizes.length < 5) g.sizes.push(newSize());
      else if (what < 0.84 && g.sizes.length > 1) g.sizes.splice(int(g.sizes.length), 1);
      else if (what < 0.9) g.colours = g.colours.length > 1 && r() < 0.7 ? g.colours.slice(1) : [];
      else if (what < 0.95 && shape.colours) g.colours = [...new Set([...g.colours, pick(["red", "blue", "green"])])];
      else if (!g.sizes.length) g.unlimited = !g.unlimited;
      for (const c of cellsIn(g)) g.n[c] ??= start + int(6);
    }
    return g;
  };
  /* a request that was done: the store is as the form `to`, and the ledger takes the answer's word for the numbers */
  const done = (a: Done, from: Form, to: Form) => {
    for (const m of [...a.moved].sort((x, y) => Number(!!y.gone) - Number(!!x.gone))) {
      const cell = at(m.size ? ((m.gone ? from : to).sizes.find((z) => z.name === m.size)?.mark ?? "?") : "", m.colour ?? "");
      told[cell] = (told[cell] ?? 0) + m.by;
      if (m.gone) {
        expect(told[cell]).toBe(0);
        Reflect.deleteProperty(told, cell);
      }
    }
    /* a name another size has now is that one's */
    const taken = to.sizes.map((z) => z.name);
    sizes = to.sizes.map((z) => ({ mark: z.mark, names: [...(sizes.find((x) => x.mark === z.mark)?.names ?? []).filter((n) => !taken.includes(n)), z.name].slice(-6) }));
    ({ colours, unlimited } = to);
  };

  /* "changed" exactly when the pieces go from cells that sold or got some back to other ones altogether */
  const refused = (a: Done | string, from: Form, to: Form, moves: Record<string, number>): a is string => {
    const recounted = !!from.sizes.length !== !!to.sizes.length || !!from.colours.length !== !!to.colours.length;
    expect(a === "changed").toBe(recounted && cellsIn(to).length > 0 && cellsIn(from).some((c) => moves[c]));
    if (a === "changed") count.refused++;
    return a === "changed";
  };

  for (let k = 0; k < steps; k++) {
    const what = r();
    if (what < 0.35) sell();
    else if (what < 0.6) giveBack();
    else {
      count.saves++;
      const start = opened();
      const saw = s.item;
      since = {};
      let last = start;
      let form = edit(start);
      let sent = productDiff(saw, productIn(form), renamesIn(form)) as ProductChange | null;
      let before: Lost | undefined;
      let key = `${k}`;
      /* no answer, up to three times: done or not. He types on, and his next Save sends that one first */
      for (let lost = r() < 0.4 ? 1 + int(3) : 0; lost > 0 && sent; lost--) {
        count.lost++;
        meanwhile();
        const first = r() < 0.5 ? s.ask(key, sent) : null;
        const arrived = first && !refused(first, last, form, since) ? (first as Done) : null;
        if (arrived) done(arrived, last, form);
        meanwhile();
        const a = s.ask(key, sent) as Done;
        if (arrived) expect(a).toEqual(arrived);
        else if (refused(a, last, form, since)) {
          /* he leaves it there: the product stays as the last one that was done left it */
          [sent, form] = [null, last];
          break;
        } else done(a, last, form);
        meanwhile();
        const next = edit(form);
        const kept: Lost = { ...sent, moved: a.moved, before };
        sent = productOnTop(kept, a.item, saw, productIn(next), renamesIn(next)) as ProductChange | null;
        [before, last, form, key] = [kept, form, next, `${key}+`];
      }
      meanwhile();
      const sold = { ...since };
      let a = s.ask(key, sent) as Done;
      if (sent && refused(a, last, form, since)) {
        [a, sent, form] = [{ item: s.item, moved: [] }, null, last];
      }
      done(a, last, form);
      if (r() < 0.3 && sent) expect(s.send(key, sent)).toEqual(a);
      meant = Object.fromEntries(cellsIn(form).map((c) => [c, form.n[c] + (since[c] ?? 0)]));
      if (r() < 0.25 && sent && !before) {
        meanwhile();
        count.undone++;
        const back = undoOf(sent, a.item, a.moved);
        const b = s.ask(`${key}-undo`, back) as Done;
        if (back && refused(b, form, start, Object.fromEntries(Object.keys(since).map((c) => [c, since[c] - (sold[c] ?? 0)])))) continue;
        done(b, form, start);
        const still = new Set(cellsIn(form));
        meant = Object.fromEntries(cellsIn(start).map((c) => [c, still.has(c) ? meant[c] - form.n[c] + start.n[c] : start.n[c] + (sold[c] ?? 0)]));
      }
    }
    const now = Object.fromEntries(cellsNow());
    expect(now).toEqual(told);
    if (start > 100) expect(now).toEqual(meant);
    expect(Object.values(now).every((n) => n >= 0)).toBe(true);
    if (!unlimited) expect(s.item.quantity).toBe(Object.values(now).reduce((n, x) => n + x, 0));
    expect(s.item).toEqual(cleanProduct({ ...s.item }));
  }
  return count;
}

describe("thousands of sales, returns, edits, lost answers and Undos", () => {
  const shapes = [{ sizes: false, colours: false }, { sizes: true, colours: false }, { sizes: false, colours: true }, { sizes: true, colours: true }];
  it.each([[600, "nothing runs out: what he meant, less what sold"], [2, "it runs out all the time: what the answers said, never below none"]] as const)("starting at %i: %s", (start, _why) => {
    const all = { sold: 0, back: 0, saves: 0, lost: 0, undone: 0, refused: 0 };
    for (const shape of shapes)
      for (let seed = 1; seed <= 12; seed++) {
        const c = live(seed * 7919 + start, shape, start, 70);
        for (const k of Object.keys(all) as (keyof typeof all)[]) all[k] += c[k];
      }
    expect(all.sold).toBeGreaterThan(1000);
    expect(all.saves).toBeGreaterThan(1000);
    expect(all.lost).toBeGreaterThan(500);
    expect(all.undone).toBeGreaterThan(100);
    expect(all.refused).toBeGreaterThan(50);
  }, 30_000);
});

describe("what can be done to his products", () => {
  (LISTS as Record<string, unknown>).products = productList;
  (OPS as Record<string, Readonly<Record<string, OpRule>>>).products = productOps;
  const NOW = 1_800_000_000_000;
  const [N1, N2] = ["naaaaaaaa", "nbbbbbbbb"];
  let saved: Record<string, string> = {};
  /* as the server does it: read, done whole or not at all */
  async function ask(op: string, id: string | number, parts: object = {}, facts: ProductFacts = {}) {
    const read = readOp(wire({ op, kind: "products", id: String(id), ...parts }));
    if (!read) return "not an op";
    const held = holdOver(async (key) => saved[key] ?? null, NOW);
    const r = await runOps(held, [read] as Op[], { now: NOW, facts: facts as never });
    if (!("no" in r)) for (const w of await held.written()) saved[w.key] = w.text;
    return r;
  }
  const rows = () => JSON.parse(saved["seen-products"]) as Row[];
  const row = (id: number) => rows().find((x) => x.id === id) as Row;
  const shown = () => (readKind("products" as Kind, saved["seen-products"] ?? null) as unknown as Product[]).map((p) => p.id);
  const keep = (...list: object[]) => void (saved = { "seen-products": JSON.stringify(list) });
  const old = (id: number, x: object = {}) => ({ ...product({ id }), ...x });

  it("a new one: its number is above every one there was, also of a deleted one and in his own orders", async () => {
    keep(old(3), old(7, { removed: NOW - 1 }));
    saved["seen-orders"] = JSON.stringify([{ id: 1, items: [{ id: 11, name: "x", qty: 1 }, { name: "by hand", qty: 1 }] }]);
    const mine = sized({ S: 4, M: 0 }, { name: "Coat" });
    expect(await ask("add", N1, addOf(mine))).toEqual({ data: { moved: [{ size: "S", by: 4 }, { size: "M", by: 0 }] } });
    expect(shown()).toEqual([12, 3]);
    expect(viewOf(cleanProduct(row(12)) as Product)).toEqual(viewOf(mine));
    expect(row(12)).toMatchObject({ created: NOW, quantity: 4 });
    /* the last one gone completely: its number is not given again */
    expect(await ask("remove", 12, { was: undoAddOf(cleanProduct(row(12)) as Product) })).toEqual({});
    expect(rows().map((x) => x.id)).toEqual([3, 7]);
    await ask("add", N2, { ...addOf(mine), last: true });
    expect(rows().map((x) => x.id)).toEqual([3, 7, 13]);
    expect(nextProductIds("4", [{ id: 2 }], "not json", 2)).toEqual([5, 6]);
  });

  it("the Undo of a new one takes nothing that sold or changed since", async () => {
    keep(old(5));
    const was = undoAddOf(product());
    keep(old(5, { quantity: 9 }));
    expect(await ask("remove", 5, { was })).toMatchObject({ no: "changed" });
    keep(old(5, { soldOnline: { "": 1 } }));
    expect(await ask("remove", 5, { was })).toMatchObject({ no: "changed" });
    /* one with no limit gives an order none of its pieces: the server says an order names it */
    keep(old(5));
    expect(await ask("remove", 5, { was }, { ordered: ["4", "5"] })).toMatchObject({ no: "changed" });
    expect(await ask("remove", 5, { was }, { ordered: ["4"] })).toEqual({});
    expect(await ask("remove", 5, { was })).toEqual({});
    expect(await ask("remove", 5, { was: {} })).toBe("not an op");
  });

  it("a change says by how much each cell moved, and one that is refused writes nothing", async () => {
    keep(old(5, { quantity: 7 }), old(6));
    const c = diff(product(), product({ quantity: 0, price: 12 }));
    expect(await ask("set", 5, c)).toEqual({ data: { moved: [{ by: -7 }] } });
    expect(row(5)).toMatchObject({ quantity: 0, price: 12 });
    const before = saved["seen-products"];
    expect(await ask("set", 5, diff(product(), product({ quantity: 3, price: 14 })))).toMatchObject({ no: "changed" });
    expect(await ask("set", 9, c)).toMatchObject({ no: "changed" });
    expect(await ask("set", 5, diff(sized({ S: 1 }), sized({ S: 2 })))).toMatchObject({ no: "changed" });
    expect(saved["seen-products"]).toBe(before);
  });

  it("takes only what a page may send", async () => {
    keep(old(5));
    const price = { was: { price: 10, sale: null }, set: { price: 11, sale: null } };
    expect(await ask("set", 5, price)).toEqual({ data: { moved: [] } });
    for (const bad of [
      { was: { price: 11 }, set: { price: 12 } },
      { was: { soldOnline: null }, set: { soldOnline: {} } },
      { was: { quantity: 10 }, set: { quantity: 9 } },
      { was: {}, set: {} },
      { was: {}, set: {}, stock: [] },
      { was: {}, set: {}, stock: [{ was: 10, set: -1 }] },
      { was: {}, set: {}, stock: [{ was: 10, set: 1.5 }] },
      { was: {}, set: {}, stock: [{ was: 10, set: 5, by: 3 }] },
      { ...price, renamed: { S: "M", L: "M" } },
      { ...price, more: 1 },
    ])
      expect(await ask("set", 5, bad)).toBe("not an op");
    const { value, stock: cells } = addOf(product());
    expect(await ask("add", "5", { value, stock: cells })).toBe("not an op");
    expect(await ask("add", N1, { value: { ...value, id: 5 }, stock: cells })).toBe("not an op");
    expect(await ask("add", N1, { value: { ...value, colours: [{ id: "red", ar: "", en: "red", hex: "#112233", quantity: 9 }] }, stock: [] })).toMatchObject({ no: "invalid" });
  });

  it("the bin and back, for good and back", async () => {
    keep(old(5), old(6));
    expect(await ask("remove", 5)).toMatchObject({ no: "changed" });
    expect(await ask("bin", 5)).toEqual({});
    expect(row(5).deletedAt).toBe(NOW);
    expect(await ask("bin", 5)).toEqual({ outcomes: { 5: "already" } });
    expect(await ask("unbin", 5)).toEqual({});
    expect(row(5)).toEqual(wire(old(5)));
    await ask("bin", 5);
    expect(await ask("remove", 5)).toEqual({});
    expect(row(5)).toMatchObject({ removed: NOW, deletedAt: NOW });
    expect(shown()).toEqual([6]);
    expect(await ask("remove", 5)).toEqual({ outcomes: { 5: "already" } });
    expect(await ask("unbin", 5)).toMatchObject({ no: "changed" });
    expect(await ask("restore", 5)).toEqual({});
    expect(row(5).deletedAt).toBe(NOW);
    expect(shown()).toEqual([5, 6]);
    expect(await ask("restore", 9)).toMatchObject({ no: "changed" });
  });

  it("several at once: the others are done, and each that was not says why", async () => {
    keep(old(1, { hidden: true }), old(2, { hidden: true, price: null }), old(3), old(4, { deletedAt: 5 }));
    expect(await ask("set", MANY, { ids: [1, 2, 3, 9], set: { hidden: false } })).toEqual({ outcomes: { 2: "price", 3: "already", 9: "gone" } });
    expect(rows().map((x) => x.hidden)).toEqual([false, true, false, false]);
    expect(await ask("bin", MANY, { ids: [1, 4, 9] })).toEqual({ outcomes: { 4: "already", 9: "gone" } });
    expect(await ask("remove", MANY, { ids: [1, 3, 4] })).toEqual({ outcomes: { 3: "changed" } });
    expect(shown()).toEqual([2, 3]);
    expect(await ask("restore", MANY, { ids: [1, 4] })).toEqual({});
    expect(shown()).toEqual([1, 2, 3, 4]);
    for (const bad of [{ ids: [] }, { ids: [1, 1] }, { ids: ["1"] }, {}, { ids: [1], was: {} }]) expect(await ask("remove", MANY, bad)).toBe("not an op");
    expect(await ask("set", MANY, { ids: [1], set: { price: 1 } })).toBe("not an op");
  });

  it("what Diwan has off is left out, and the rest is kept", async () => {
    keep(old(5, { colours: [colour("red", 4)], quantity: 4, lowAt: 3 }));
    const saw = cleanProduct(row(5)) as Product;
    const now = { ...saw, name: "Coat", lowAt: 9, colours: saw.colours?.map((c) => ({ ...c, quantity: 9 })) } as Product;
    expect(await ask("set", 5, diff(saw, now), { alertsOff: true, coloursOff: true })).toEqual({ data: { moved: [] } });
    expect(row(5)).toMatchObject({ name: "Coat", lowAt: 3, quantity: 4 });
    await ask("add", N1, addOf(product({ colours: [colour("red", 4)], lowAt: 9 })), { alertsOff: true, coloursOff: true });
    /* a new one typed in colours keeps all its pieces, in each size it has */
    expect(row(6)).toMatchObject({ lowAt: 3, quantity: 4 });
    expect(row(6).colours).toBeUndefined();
    await ask("add", N2, addOf(product({ kind: "clothing", sizes: [{ name: "S", quantity: 0 }, { name: "M", quantity: 0 }], colours: [colour("red", { S: 1, M: 0 }), colour("blue", { S: 2, M: 0 })] })), { coloursOff: true });
    expect(stock(cleanProduct(row(7)) as Product)).toEqual({ S: 3, M: 0 });
  });

  it("an own order takes its stock all or not at all, and gives back what it took", async () => {
    keep(old(5, { quantity: 3 }), old(6), old(7, { colours: [colour("red", 1)], quantity: 1 }));
    const lines = orderLines([{ id: 5, name: "A", qty: 2, price: 1 }, { name: "by hand", qty: 1, price: 1 }, { id: 6, name: "B", qty: 11, price: 1 }] as never);
    expect(lines.map((l) => l.at)).toEqual([0, 2]);
    const before = saved["seen-products"];
    expect(await ask("order-stock", "order-1001", { take: true, lines })).toMatchObject({ no: "short", more: { short: [{ name: "B", qty: 11 }] } });
    expect(saved["seen-products"]).toBe(before);
    const few = [lines[0], { ...lines[1], qty: 4 }];
    const took = await ask("order-stock", "order-1001", { take: true, lines: few });
    expect(took).toMatchObject({ data: { lines: [{ id: 5, took: 2 }, { id: 6, took: 4 }], notBack: [] } });
    expect([row(5).quantity, row(6).quantity]).toEqual([1, 6]);
    /* the first is deleted for good meanwhile: it gets its pieces back all the same */
    await ask("bin", 5);
    await ask("remove", 5);
    await ask("order-stock", "order-1001", { take: false, lines: (took as { data: { lines: object[] } }).data.lines });
    expect([row(5).quantity, row(6).quantity]).toEqual([3, 10]);
    expect(await ask("order-stock", "order-1001", { take: true, lines: [{ ...lines[0], qty: 1 }] })).toMatchObject({ data: { lines: [{ took: 0 }] } });
    /* colours off: a product in colours is left alone */
    expect(orderStock(rows(), [{ at: 0, id: 7, name: "C", qty: 5, took: 5 }], true, true)).toMatchObject({ ok: true, lines: [{ qty: 5, took: 0 }] });
    expect(row(7).quantity).toBe(1);
    expect(await ask("order-stock", "5", { take: true, lines: few })).toBe("not an op");
  });

  it("an own order's lines are as many and as long as an order's, no more", async () => {
    const line = { at: 0, id: 5, name: "A", qty: 1, took: 0 };
    const red = { id: "red", ar: "أحمر", en: "Red", hex: "#112233" };
    keep(old(5, { quantity: 100 }));
    const full = Array.from({ length: 50 }, (_, at) => ({ ...line, at }));
    expect(await ask("order-stock", "order-1001", { take: true, lines: [...full, line] })).toBe("not an op");
    expect(await ask("order-stock", "order-1001", { take: true, lines: full })).toMatchObject({ data: { notBack: [] } });
    expect(row(5).quantity).toBe(50);
    for (const bad of [{ name: "x".repeat(121) }, { size: 4 }, { size: "x".repeat(13) }, { colour: "red" }, { colour: { ...red, en: 5 } }, { colour: { ...red, more: "x" } }, { tookColours: [1] }, { tookColours: { red: "1" } }, { tookColours: { "": 1 } }])
      expect(await ask("order-stock", "order-1001", { take: false, lines: [{ ...line, ...bad }] }), JSON.stringify(bad)).toBe("not an op");
    expect(await ask("order-stock", "order-1001", { take: false, lines: [{ ...line, size: "M", colour: red }, { ...line, at: 1, tookColours: { red: 1, blue: 0 } }] })).toMatchObject({ data: { lines: [{ size: "M" }, { at: 1 }] } });
  });
});
