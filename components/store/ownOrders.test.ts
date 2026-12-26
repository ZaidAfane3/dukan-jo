/* A change of an order he keeps himself: its status, its stock, its discounts' uses, its history and its refund go
   together, once, from the stage it was seen at. The history and the refunds are written by the server's own writer
   (server/reportData.ts), into tables kept here. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoSeed } from "../demoData";
import { STATUS_KEYS, type StatusKey } from "../ordersContent";
import type { Order } from "../records";
import { stockMoves } from "../reportFacts";
import type { Outcome } from "./backend";
import type { Row } from "./kinds";
import { cleanOwnOrder, countUses, holdsStock, nextNumber, notMoved, orderBooks, ownArchive, ownDelete, ownMove, ownUndelete, type OrderFacts, type OwnOrder } from "./ownOrders";
import { ask, clear, discounts, move, NOW, order, orders, product, products, saved } from "./ownOrdersKit";

vi.mock("@/server/db", () => ({ db: async () => ({}) }));
const { noteStatusMove } = await import("@/server/reportData");

const HOUR = 3_600_000;
const ON: OrderFacts = { archive: { on: true, hours: 48 } };
const added: OwnOrder = { id: 1001, customer: "Ali", phone: "0791234567", total: 20, status: "pending", channel: 0, items: [{ id: 1, name: "P1", qty: 2, price: 10 }], pay: "cash", created: NOW - HOUR };
const preview: OwnOrder = { ...added, id: 1002, channel: 1, held: false, discounts: ["c1"] };

/* the server's tables, and a request with what it writes in them (server/store/change.ts `kept`) */
let history: { no: number; from: string | null; to: string }[];
let refunds: { no: number; amount: number; undone: boolean }[];
let deleted: Map<number, string>;
let stock: { size: string; change: number; after: number | null }[];
const client = {
  query: async (sql: string, v: unknown[]) => {
    if (/INSERT INTO order_status_history/.test(sql)) history.push({ no: v[1] as number, from: v[5] as string | null, to: v[6] as string });
    if (/INSERT INTO order_refunds/.test(sql)) refunds.push({ no: v[1] as number, amount: v[4] as number, undone: false });
    if (/UPDATE order_refunds SET undone_at/.test(sql)) for (const r of refunds) if (r.no === v[1]) r.undone = true;
    return { rows: [] };
  },
};
async function done(f: () => ReturnType<typeof ask>) {
  const [had, stockHad] = [orders(), products()];
  const r = await f();
  for (const o of orders()) {
    const { step, record } = orderBooks(had.find((x) => x.id === o.id) ?? null, o);
    if (step) await noteStatusMove(client as never, { accountId: 7, orderNo: o.id, actor: "merchant", ...step });
    if (record) deleted.set(o.id, record);
    else if (record === null) deleted.delete(o.id);
  }
  stock.push(...stockMoves(stockHad, products()).map((m) => ({ size: m.size, change: m.change, after: m.after })));
  return r;
}
const pieces = () => products()[0].quantity;
const uses = () => discounts()[0].used;
const write = (list: object[]) => (saved["seen-orders"] = JSON.stringify(list));

beforeEach(() => {
  clear();
  write([preview, added]);
  saved["seen-products"] = JSON.stringify([product(1), product(2)]);
  saved["seen-coupons"] = JSON.stringify([{ id: "c1", code: "SAVE10", used: 5 }, { id: "c2", code: "OTHER", used: 1 }]);
  [history, refunds, deleted, stock] = [[], [], new Map(), []];
});

describe("each move, with its stock, its use, its refund and its history", () => {
  const live = (s: StatusKey) => s !== "cancelled" && s !== "refunded";
  const confirmed = (s: StatusKey) => s === "processing" || s === "shipping" || s === "delivered";
  const pairs = STATUS_KEYS.flatMap((from) => STATUS_KEYS.filter((to) => to !== from).map((to) => [from, to] as const));

  it.each(pairs)("a preview order from %s to %s", async (from, to) => {
    /* (a use is counted when it is placed: 5 with this one's) */
    if (from !== "pending") await done(() => move(1002, "pending", from));
    const [stockBefore, historyBefore] = [pieces(), history.length];
    expect(stockBefore).toBe(confirmed(from) ? 8 : 10);
    stock = [];
    expect(await done(() => move(1002, from, to))).toEqual({ data: {} });
    const o = order(1002);
    expect(o).toMatchObject({ status: to, held: confirmed(to), total: 20 });
    expect(o.doneAt).toBe(to === "delivered" ? NOW : undefined);
    expect(pieces()).toBe(confirmed(to) ? 8 : 10);
    expect(uses()).toBe(live(to) ? 5 : 4);
    expect(discounts()[1].used).toBe(1);
    const change = (confirmed(to) ? 8 : 10) - Number(stockBefore);
    expect(stock).toEqual(change ? [{ size: "", change, after: pieces() }] : []);
    expect(history.slice(historyBefore)).toEqual([{ no: 1002, from, to }]);
    expect(refunds.filter((r) => !r.undone)).toEqual(to === "refunded" ? [{ no: 1002, amount: 20, undone: false }] : []);
    expect(refunds.length).toBe(from === "refunded" || to === "refunded" ? 1 : 0);
    /* the order he added is as it was */
    expect(order(1001)).toEqual(added);
  });

  it.each(pairs)("one he added from %s to %s: never stock or a use", async (from, to) => {
    if (from !== "pending") await done(() => move(1001, "pending", from));
    expect(await done(() => move(1001, from, to))).toEqual({ data: {} });
    expect(order(1001)).toMatchObject({ status: to });
    expect(order(1001)).not.toHaveProperty("held");
    expect([pieces(), uses(), stock]).toEqual([10, 5, []]);
    expect(history.at(-1)).toEqual({ no: 1001, from, to });
    expect(refunds.filter((r) => !r.undone)).toHaveLength(to === "refunded" ? 1 : 0);
  });

  it("a card or CliQ order takes nothing when moved, and an older one gives back what it took", async () => {
    const { held: _, ...older } = { ...preview, id: 1003 };
    write([{ ...preview, pay: "cliq" }, { ...older, pay: "cliq", status: "processing", items: [{ id: 1, name: "P1", qty: 2, price: 10, took: 1 }] }]);
    await done(() => move(1002, "pending", "processing"));
    expect([pieces(), order(1002).held]).toEqual([10, false]);
    await done(() => move(1003, "processing", "delivered"));
    expect([pieces(), order(1003).held]).toEqual([10, true]);
    await done(() => move(1003, "delivered", "refunded"));
    expect([pieces(), order(1003).held]).toEqual([11, false]);
  });

  it("each line keeps what it took, by colour too, and gives back exactly that", async () => {
    const colour = (id: string, quantity: number) => ({ id, ar: id, en: id, hex: "#000000", quantity });
    saved["seen-products"] = JSON.stringify([product(1, { colours: [colour("a", 1), colour("b", 5)], quantity: 6 } as never), product(2, { unlimited: true })]);
    write([{ ...preview, items: [{ id: 1, name: "P1", qty: 2, price: 10 }, { id: 2, name: "P2", qty: 3, price: 1 }, { name: "Sample", qty: 1, price: 1 }] }]);
    await done(() => move(1002, "pending", "processing"));
    expect(order(1002).items).toMatchObject([{ took: 2, tookColours: { a: 1, b: 1 } }, { took: 0 }, { name: "Sample" }]);
    expect(order(1002).items?.[2]).not.toHaveProperty("took");
    await done(() => move(1002, "processing", "cancelled"));
    expect((products()[0].colours as { quantity: number }[]).map((c) => c.quantity)).toEqual([1, 5]);
    /* Diwan has colours off: a product in colours is left alone */
    await done(() => move(1002, "cancelled", "processing", { coloursOff: true }));
    expect(order(1002).items?.[0].took).toBe(0);
    expect(products()[0].quantity).toBe(6);
  });

  it("an older order's coupon is counted by its code", () => {
    const rows: Row[] = [{ id: "c1", code: "SAVE10", used: 2 }, { id: "c2", code: "B", used: 0 }];
    const coupon = { code: "SAVE10", discount: 1 };
    expect(countUses(rows, { coupon }, -1)[0].used).toBe(1);
    expect(countUses(rows, { coupon, discounts: ["c2"] }, 1).map((x) => x.used)).toEqual([2, 1]);
    expect(countUses(rows, {}, 1)).toBe(rows);
  });
});

describe("refused", () => {
  const untouched = async (f: () => ReturnType<typeof ask>) => {
    const before = { ...saved };
    const r = await done(f);
    expect(saved).toEqual(before);
    expect([history, refunds, stock]).toEqual([[], [], []]);
    return r;
  };

  it("a move from a stage it no longer has", async () => {
    write([{ ...preview, status: "shipping", held: true }, added]);
    expect(await untouched(() => move(1002, "pending", "processing"))).toEqual({ no: "changed", id: "1002", more: {} });
    expect(await untouched(() => move(1002, "processing", "cancelled"))).toEqual({ no: "changed", id: "1002", more: {} });
    expect(await untouched(() => move(9999, "pending", "processing"))).toEqual({ no: "changed", id: "9999", more: {} });
  });

  it("the same move again does nothing more", async () => {
    await move(1002, "pending", "processing");
    expect(await untouched(() => move(1002, "pending", "processing"))).toEqual({ data: {} });
    expect(pieces()).toBe(8);
  });

  it("too little stock, with what is short", async () => {
    saved["seen-products"] = JSON.stringify([product(1, { quantity: 1 })]);
    expect(await untouched(() => move(1002, "pending", "processing"))).toEqual({ no: "no-stock", id: "1002", more: { short: { 1002: [{ name: "P1", qty: 2 }] } } });
  });

  it("a tour order whose products are on their way back", async () => {
    expect(await untouched(() => move(1002, "pending", "processing", { hold: (o, to) => (o.id === 1002 && to === "processing" ? "return-open" : null) }))).toMatchObject({ no: "return-open" });
  });

  it("what is not an op", async () => {
    const m = { id: 1002, from: "pending", to: "processing" };
    const no = { no: "not an op" };
    for (const moves of [[], [{ ...m, to: "lost" }], [{ ...m, from: undefined }], [{ ...m, held: true }], [{ ...m, id: "1002" }], [m, m], Array.from({ length: 101 }, (_, i) => ({ ...m, id: i + 1 })), "all"]) expect(await ask("move", "many", { moves })).toEqual(no);
    expect(await ask("move", 1001, { moves: [m] })).toEqual(no);
    expect(await ask("move", 1002, { moves: [m], now: 5 })).toEqual(no);
    expect(await ask("delete", 1002, { from: "pending", reason: "abc" })).toEqual(no);
    expect(await ask("delete", 1002, { from: "pending", reason: "a test", deletedFrom: {} })).toEqual(no);
    expect(await ask("archive", "many", { ids: Array.from({ length: 501 }, (_, i) => i + 1), on: true })).toEqual(no);
    expect(await ask("archive", 1002, { ids: [1002], on: 1 })).toEqual(no);
    /* an order has one address: its number as it is written */
    for (const id of ["01002", "+1002", "1002.0", " 1002", "1e3", "0", "many"]) {
      expect(await ask("delete", id, { from: "pending", reason: "a test" }), id).toEqual(no);
      expect(await ask("undelete", id, {}), id).toEqual(no);
    }
    /* no plain change of the list */
    expect(await ask("set", 1002, { was: { status: "pending" }, set: { status: "delivered" } })).toEqual(no);
    expect(await ask("remove", 1002, {})).toEqual(no);
  });
});

it("two saved orders with one number: a change of the first leaves the other as it is", async () => {
  const other = { ...added, id: 1002, customer: "Omar", total: 7 };
  write([preview, other]);
  await move(1002, "pending", "processing");
  expect(orders()).toMatchObject([{ customer: "Ali", status: "processing" }, other]);
});

describe("many at once", () => {
  it("those that can go go, each of the others says why", async () => {
    saved["seen-products"] = JSON.stringify([product(1, { quantity: 5 })]);
    write([1, 2, 3, 4].map((n) => ({ ...preview, id: 1000 + n, ...(n === 2 ? { status: "cancelled" } : {}) })));
    const moves = [1001, 1002, 1003, 1004].map((id) => ({ id, from: "pending", to: "processing" }));
    expect(await done(() => ask("move", "many", { moves }))).toEqual({ outcomes: { 1002: "changed", 1004: "no-stock" }, data: { short: { 1004: [{ name: "P1", qty: 2 }] } } });
    expect(orders().map((o) => o.status)).toEqual(["processing", "cancelled", "processing", "pending"]);
    expect(pieces()).toBe(1);
    expect(history.map((h) => h.no)).toEqual([1001, 1003]);
  });

  it("none can go: each says its own reason and names its own products, whichever is first", async () => {
    saved["seen-products"] = JSON.stringify([product(1, { quantity: 0 }), product(2, { quantity: 0 })]);
    const line = (id: number, qty: number) => [{ id, name: `P${id}`, qty, price: 10 }];
    write([{ ...preview, id: 1005, items: line(1, 2) }, { ...preview, id: 1006, items: line(2, 1) }, { ...preview, id: 1007, status: "cancelled" }]);
    for (const ids of [[1005, 1006], [1005, 1007, 1006], [1007, 1005, 1006]]) {
      const r = await ask("move", "many", { moves: ids.map((id) => ({ id, from: "pending", to: "processing" })) });
      if (!("no" in r)) throw new Error("done");
      /* one that was changed elsewhere speaks for them: the page has its newer stage then */
      expect([r.no, r.id]).toEqual(ids.includes(1007) ? ["changed", "1007"] : ["no-stock", "1005"]);
      const said = JSON.parse(JSON.stringify(r.more));
      const outcome: Outcome = r.no === "changed" ? { result: "changed", said } : { result: "refused", code: r.no, said };
      const whys = Object.fromEntries(ids.map((id) => [id, notMoved(outcome, id)]));
      expect(whys[1005]).toEqual({ why: "no-stock", short: [{ name: "P1", qty: 2 }] });
      expect(whys[1006]).toEqual({ why: "no-stock", short: [{ name: "P2", qty: 1 }] });
      if (ids.includes(1007)) expect(whys[1007]).toEqual({ why: "changed", short: [] });
    }
  });

  it("what the page reads of one order in an answer", () => {
    const some: Outcome = { result: "ok", outcomes: { 1002: "no-stock" }, data: { short: { 1002: [{ name: "P1", qty: 2 }] } } };
    expect([notMoved(some, 1001), notMoved(some, 1002)]).toEqual([null, { why: "no-stock", short: [{ name: "P1", qty: 2 }] }]);
    expect(notMoved({ result: "refused", code: "return-open" }, 1001)).toEqual({ why: "return-open", short: [] });
    expect(notMoved({ result: "changed" }, 1001)).toEqual({ why: "changed", short: [] });
    expect(notMoved({ result: "offline" }, 1001)).toEqual({ why: "offline", short: [] });
  });

  it("many short of many products: every order names its own, and the answer stays short", async () => {
    saved["seen-products"] = JSON.stringify(Array.from({ length: 30 }, (_, i) => product(i + 1, { quantity: 0 })));
    const items = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: `P${i + 1}`, qty: 1, price: 1 }));
    const ids = [1009, 1008, 1007, 1006, 1005];
    write(ids.map((id) => ({ ...preview, id, items })));
    const r = await ask("move", "many", { moves: ids.map((id) => ({ id, from: "pending", to: "processing" })) });
    const short = ("no" in r ? r.more?.short : null) as Record<string, object[]>;
    expect(ids.map((id) => short[id]?.length ?? 0)).toEqual([20, 20, 20, 14, 1]);
  });
});

describe("deleted, undone, put back", () => {
  const remove = (id: number, from: string) => done(() => ask("delete", id, { from, reason: "  a test order  " }));
  const undo = (id: number) => done(() => ask("undelete", id, {}));

  it.each(["pending", "processing", "shipping", "cancelled", "refunded"] as const)("a preview order that is %s, and its Undo", async (from) => {
    if (from !== "pending") await done(() => move(1002, "pending", from));
    const [was, stockWas, usesWas] = [order(1002), pieces(), uses()];
    expect(await remove(1002, from)).toEqual({ data: {} });
    const off = from === "refunded" ? "refunded" : "cancelled";
    expect(order(1002)).toMatchObject({ status: off, archived: NOW, held: false, deletedWhy: "a test order" });
    expect([pieces(), uses(), [...deleted]]).toEqual([10, 4, [[1002, "a test order"]]]);
    /* pressed again, its answer lost: it is done, and nothing moves twice */
    expect(await remove(1002, from)).toEqual({});
    expect([pieces(), uses()]).toEqual([10, 4]);
    expect(await undo(1002)).toEqual({});
    expect(order(1002)).toEqual(was);
    expect([pieces(), uses(), deleted.size]).toEqual([stockWas, usesWas, 0]);
    /* not deleted any more: there is nothing to undo */
    expect(await undo(1002)).toEqual({ no: "changed", id: "1002" });
    expect([order(1002), pieces(), uses()]).toEqual([was, stockWas, usesWas]);
    expect(history.at(-1)).toEqual(off === from ? (from === "refunded" || from === "cancelled" ? { no: 1002, from: "pending", to: from } : undefined) : { no: 1002, from: off, to: from });
  });

  it("the marks it had come back with it", () => {
    const o: OwnOrder = { ...preview, status: "delivered", pay: "cliq", doneAt: 5, boardAt: 6, held: false };
    const { next } = ownDelete(o, "why it goes", NOW);
    expect(next).not.toHaveProperty("doneAt");
    expect(ownUndelete(next)?.next).toEqual(o);
    expect(ownUndelete({ ...next, deletedFrom: undefined })).toBeNull();
    /* an older one has no `held`: it took its stock when it was placed */
    const { held: _, ...older } = preview;
    const gone = ownDelete(older, "why it goes", NOW);
    expect([gone.stock, ownUndelete(gone.next)]).toEqual(["give", { next: older, stock: "take", uses: 1 }]);
  });

  it("an Undo waits for the stock", async () => {
    await move(1002, "pending", "processing");
    await remove(1002, "processing");
    saved["seen-products"] = JSON.stringify([product(1, { quantity: 1 })]);
    expect(await undo(1002)).toEqual({ no: "no-stock", id: "1002", more: { short: [{ name: "P1", qty: 2 }] } });
    expect(order(1002).status).toBe("cancelled");
  });

  it("what can't go back to stock is said", async () => {
    saved["seen-products"] = JSON.stringify([product(1, { kind: "clothing", sizes: [{ name: "M", quantity: 5 }] })]);
    write([{ ...preview, status: "processing", held: true, items: [{ id: 1, name: "P1", qty: 2, price: 10, size: "L", took: 2 }] }]);
    expect(await remove(1002, "processing")).toEqual({ data: { notBack: [{ name: "P1", qty: 2, size: "L" }] } });
  });

  it("a sale is never deleted, nor one that moved meanwhile", async () => {
    await move(1001, "pending", "delivered");
    expect(await remove(1001, "delivered")).toMatchObject({ no: "sold" });
    expect(await remove(1001, "pending")).toMatchObject({ no: "changed" });
    expect(deleted.size).toBe(0);
  });

  it("put back on the board it stays cancelled, and its record goes; moved on, it counts again", async () => {
    await remove(1002, "pending");
    expect(await done(() => ask("archive", 1002, { ids: [1002], on: false }, ON))).toEqual({ data: {} });
    expect(order(1002)).toEqual({ ...preview, status: "cancelled", boardAt: NOW });
    expect(deleted.size).toBe(0);
    /* the Undo still on another page can't bring it back to its stage, and says so */
    expect(await undo(1002)).toEqual({ no: "changed", id: "1002" });
    expect(order(1002).status).toBe("cancelled");
    await done(() => move(1002, "cancelled", "processing"));
    expect(order(1002)).toMatchObject({ status: "processing", held: true });
    expect(order(1002)).not.toHaveProperty("boardAt");
    expect([pieces(), uses()]).toEqual([8, 5]);
  });

  it("moved on without the archive, a deleted one is live again with no trace of it", async () => {
    await remove(1002, "pending");
    await done(() => move(1002, "cancelled", "pending"));
    expect(order(1002)).toEqual(preview);
    expect(deleted.size).toBe(0);
  });

  it("a product deleted for good: nothing to take, but its pieces go back to it while it can come back", async () => {
    await move(1002, "pending", "processing");
    const gone = (quantity: number) => (saved["seen-products"] = JSON.stringify([product(2), product(1, { quantity, removed: NOW })]));
    gone(8);
    await move(1002, "processing", "cancelled");
    expect(products()[1]).toMatchObject({ quantity: 10, removed: NOW });
    gone(1);
    expect(await move(1002, "cancelled", "processing")).toEqual({ data: {} });
    expect(products()).toEqual([product(2), product(1, { quantity: 1, removed: NOW })]);
    expect(order(1002).items?.[0].took).toBe(0);
  });
});

describe("the archive", () => {
  const archive = (ids: number[], on: boolean, facts = ON, now = NOW) => ask("archive", ids.length > 1 ? "many" : ids[0], { ids, on }, facts, now);

  it("takes a delivered order only, and gives it back", async () => {
    write([{ ...added, status: "delivered", doneAt: NOW }, { ...preview, status: "shipping", held: true }]);
    expect(await archive([1001, 1002], true)).toEqual({ outcomes: { 1002: "changed" }, data: {} });
    expect(order(1001)).toMatchObject({ status: "delivered", archived: NOW, doneAt: NOW });
    expect(await archive([1001], true, ON, NOW + 1)).toEqual({ data: {} });
    expect(order(1001).archived).toBe(NOW);
    expect(await archive([1001], false, ON, NOW + 2)).toEqual({ data: {} });
    expect(order(1001)).toEqual({ ...added, status: "delivered", doneAt: NOW, boardAt: NOW + 2 });
    expect(await archive([1001], false, ON, NOW + 3)).toMatchObject({ no: "changed" });
  });

  it("one whose time passed is in it with no mark; switched off, orders still come out of it", async () => {
    const old = { ...added, status: "delivered" as const, doneAt: NOW - 49 * HOUR };
    expect(ownArchive(old, true, { on: true, hours: 48 }, NOW)).toBe(old);
    expect(ownArchive(old, false, { on: false, hours: 48 }, NOW)).toEqual({ ...old, boardAt: NOW });
    expect(ownArchive({ ...added, status: "cancelled" }, false, { on: true, hours: 0 }, NOW)?.boardAt).toBe(NOW);
    write([old]);
    expect(await archive([1001], true, { archive: { on: false, hours: 48 } })).toMatchObject({ no: "off" });
    expect(await archive([1001], true, {})).toMatchObject({ no: "off" });
  });
});

/* The pieces in the store and those the live orders took are always all there are, whatever is pressed and however often */
it("any run of changes, each asked twice, keeps the stock and the uses right", async () => {
  let seed = 7;
  const pick = <T,>(list: readonly T[]): T => list[(seed = (seed * 48271) % 2147483647) % list.length];
  const list = [1, 2, 3, 4].map((n) => ({ ...preview, id: 1000 + n, pay: n === 4 ? "cliq" : "cash" }) as OwnOrder);
  write(list);
  saved["seen-products"] = JSON.stringify([product(1, { quantity: 5 })]);
  saved["seen-coupons"] = JSON.stringify([{ id: "c1", code: "SAVE10", used: 4 }]);
  let worked = 0;
  for (let i = 0; i < 400; i++) {
    const o = pick(orders());
    const from = pick([o.status, o.status, pick(STATUS_KEYS)]);
    const [op, parts] = pick([
      ["move", { moves: [{ id: o.id, from, to: pick(STATUS_KEYS) }] }],
      ["move", { moves: [{ id: o.id, from, to: pick(STATUS_KEYS) }] }],
      ["delete", { from, reason: "a test order" }],
      ["undelete", {}],
      ["archive", { ids: [o.id], on: pick([true, false]) }],
    ] as const);
    for (let again = 0; again < 2; again++) {
      const before = { ...saved };
      const r = await done(() => ask(op, o.id, parts, ON, NOW + i));
      if ("no" in r) expect(saved).toEqual(before);
      else if (!again) worked++;
    }
    const now = orders();
    const took = now.filter(holdsStock).reduce((n, x) => n + (x.items?.[0].took ?? 0), 0);
    expect(Number(pieces()) + took, `${i}`).toBe(5);
    expect(uses()).toBe(now.filter((x) => x.status !== "cancelled" && x.status !== "refunded").length);
    for (const x of now) {
      expect(history.filter((h) => h.no === x.id).at(-1)?.to ?? "pending").toBe(x.status);
      expect(refunds.filter((r) => r.no === x.id && !r.undone)).toHaveLength(x.status === "refunded" ? 1 : 0);
      expect(deleted.get(x.id)).toBe(x.deletedWhy);
    }
  }
  expect(worked).toBeGreaterThan(100);
});

describe("an order as it is saved", () => {
  it("keeps its form, and what an Undo puts back only while it is deleted", () => {
    const gone = ownDelete({ ...preview, form: "nabcdefgh1" }, "why it goes", NOW).next;
    expect(cleanOwnOrder(gone)).toEqual(gone);
    expect(cleanOwnOrder({ ...gone, deletedWhy: undefined })).not.toHaveProperty("deletedFrom");
    expect(cleanOwnOrder({ ...gone, status: "pending" })).not.toHaveProperty("deletedFrom");
    expect(cleanOwnOrder({ ...gone, deletedFrom: { status: "lost" }, form: "x" })).toEqual({ ...cleanOwnOrder({ ...gone, deletedFrom: null, form: undefined }) });
  });

  it("read twice is the same, whatever is in it", () => {
    const ODD: unknown[] = [null, true, false, 0, -1, 3.7, 1e12, "", "abc", "  a \u00a0 b ", "12", "x".repeat(5000), "ض ".repeat(3000), [], ["a", "a", null, 5], [{}], {}, { id: 1 }, { status: "pending", held: 1, doneAt: NOW }, "data:image/png;base64,AAAA", "/media/1"];
    const rows = [...(JSON.parse(demoSeed("ar").values["seen-orders"]) as Row[]), { ...ownDelete({ ...preview, form: "nabcdefgh1" }, "why it goes", NOW).next }];
    const fields = new Set([...rows.flatMap((r) => Object.keys(r)), "email", "city", "deletedWhy"]);
    for (const x of [...rows, ...rows.slice(-3).flatMap((r) => [...fields].flatMap((f) => ODD.map((v) => ({ ...r, [f]: v }))))]) {
      const once = cleanOwnOrder(x);
      if (once) expect(cleanOwnOrder(JSON.parse(JSON.stringify(once))), JSON.stringify(x).slice(0, 200)).toEqual(once);
    }
  });

  it("a new number is after every one ever given", () => {
    expect(nextNumber([], null)).toBe(1001);
    expect(nextNumber([{ id: 1004 }], "1002")).toBe(1005);
    expect(nextNumber([{ id: 1004 }], "1009", 1003)).toBe(1010);
    expect(nextNumber([], "1009", 1012)).toBe(1013);
  });

  it("a return that brought everything back refunds it: no stock, no use", () => {
    const o: Order = { ...added, status: "delivered", doneAt: 5, archived: 6 };
    expect(ownMove(o, "refunded", NOW)).toEqual({ next: { ...added, status: "refunded" }, stock: null, uses: 0 });
  });
});
