/* The reports' history written when it happens (server/reportData.ts): every status change of a store order and of the
   merchant's own orders, the refund rows, the payment day and the stock history, each written inside the change's own
   transaction. The database is a stand-in that answers each query by what it asks and keeps every query; the emails,
   the bell and the next-order codes are left out. */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Asked = { sql: string; values: unknown[] };
const fake = vi.hoisted(() => ({
  asked: [] as { sql: string; values: unknown[] }[],
  order: null as Record<string, unknown> | null,
  products: "[]",
  /* what the order's UPDATE ... RETURNING payment_status answers */
  paidAfter: "test",
  stored: {} as Record<string, string>,
}));

const client = {
  query: async (sql: string, values: unknown[] = []) => {
    fake.asked.push({ sql, values });
    if (/FROM store_orders WHERE id = \$1 AND account_id = \$2 FOR UPDATE/.test(sql)) return { rows: fake.order ? [fake.order] : [] };
    if (/FROM store_orders WHERE id = \$1 AND ship_by = 'dukkan'/.test(sql)) return { rows: fake.order ? [fake.order] : [] };
    if (/key = 'seen-products' FOR UPDATE/.test(sql)) return { rows: [{ value: fake.products }] };
    if (/^\s*UPDATE store_orders SET/.test(sql) && /RETURNING payment_status/.test(sql)) return { rows: [{ payment_status: fake.paidAfter }], rowCount: 1 };
    if (/SELECT key, value FROM store_data WHERE account_id = \$1 AND key = ANY/.test(sql)) {
      const keys = (values[1] as string[]) ?? [];
      return { rows: keys.filter((k) => k in fake.stored).map((k) => ({ key: k, value: fake.stored[k] })) };
    }
    return { rows: [], rowCount: 0 };
  },
  release: () => {},
};
vi.mock("./db", () => ({ db: async () => ({ connect: async () => client, query: client.query }) }));
vi.mock("./settings", () => ({ readSetting: async () => ({ on: true, hours: 48 }), readSettings: async () => ({ payment_methods: {}, commission: undefined }) }));
vi.mock("./notify", () => ({ notify: async () => {}, emailNotice: () => {}, emailStockNotices: () => {} }));
vi.mock("./orderNotices", () => ({ orderNoticeSoon: () => {}, orderReceivedSoon: () => {} }));
vi.mock("./invoiceEmails", () => ({ invoiceEmailSoon: () => {} }));
vi.mock("./stockAlerts", () => ({ noteStockAlerts: async () => {}, stockCrossings: () => [] }));
vi.mock("./nextOrderCodes", async (orig) => ({ ...(await orig<object>()), giveNextCode: async () => {}, nextCodesFollowOrder: async () => {} }));
vi.mock("./commission", async (orig) => ({ ...(await orig<object>()), cliqOpenFor: async () => false, keepCliqIfOnlyWay: async () => {} }));

const { setStoreOrderStatus, confirmStoreOrderPayment } = await import("./storeOrders");
const { noteMerchantSave, noteStatusMove, storeTax } = await import("./reportData");
const { SALES_TAX_DEFAULTS } = await import("@/components/diwan/platformSettings");

const inserts = (table: string) => fake.asked.filter((q: Asked) => new RegExp(`INSERT INTO ${table}\\b`).test(q.sql));
const history = () => inserts("order_status_history").map((q) => ({ orderNo: q.values[1], store: q.values[2], source: q.values[3], field: q.values[4], from: q.values[5], to: q.values[6], actor: q.values[7] }));
const stock = () =>
  inserts("stock_history").flatMap((q) => (q.values[3] as number[]).map((p, i) => ({ product: p, size: (q.values[4] as string[])[i], change: (q.values[6] as number[])[i], after: (q.values[7] as (number | null)[])[i], reason: (q.values[8] as string[])[i], orderNo: q.values[1] })));

const oud = (q: number) => ({ id: 1, name: "Oud", price: 40, cost: 12, quantity: q });
const cashOrder = (status: string, extra: Record<string, unknown> = {}) => ({
  number: 1042, status, items: [{ id: 1, name: "Oud", qty: 2, price: 40, cost: 12 }], coupon: null, discounts: null, total: "83.000",
  payment_method: "cash", payment_status: "test", stock_taken: false, ...extra,
});

beforeEach(() => {
  fake.asked.length = 0;
  fake.order = null;
  fake.products = "[]";
  fake.paidAfter = "test";
  fake.stored = {};
});

describe("store orders: every status change is kept, in its transaction", () => {
  it("a cash order confirmed: pending -> processing by the merchant, its stock taken as a sale", async () => {
    fake.order = cashOrder("pending");
    fake.products = JSON.stringify([oud(10)]);
    const r = await setStoreOrderStatus("7", "55", "processing", "pending");
    expect(r).toMatchObject({ result: "ok", moved: true });
    expect(history()).toEqual([{ orderNo: 1042, store: "55", source: "store", field: "status", from: "pending", to: "processing", actor: "merchant" }]);
    expect(stock()).toEqual([{ product: 1, size: "", change: -2, after: 8, reason: "sale", orderNo: 1042 }]);
    /* inside the change's transaction: after BEGIN, before COMMIT */
    const at = fake.asked.findIndex((q) => /INSERT INTO order_status_history/.test(q.sql));
    expect(fake.asked.findIndex((q) => q.sql === "BEGIN")).toBeLessThan(at);
    expect(fake.asked.findIndex((q) => q.sql === "COMMIT")).toBeGreaterThan(at);
  });

  it("delivered: a cash order's payment comes with it (test -> paid), kept as a payment change", async () => {
    fake.order = cashOrder("shipping", { stock_taken: true });
    fake.paidAfter = "paid";
    await setStoreOrderStatus("7", "55", "delivered");
    expect(history()).toEqual([
      { orderNo: 1042, store: "55", source: "store", field: "status", from: "shipping", to: "delivered", actor: "merchant" },
      { orderNo: 1042, store: "55", source: "store", field: "payment", from: "test", to: "paid", actor: "merchant" },
    ]);
  });

  it("refunded: one refund row of its whole total, its stock given back as a refund", async () => {
    fake.order = cashOrder("delivered", { stock_taken: true, payment_status: "paid", items: [{ id: 1, name: "Oud", qty: 2, price: 40, took: 2 }] });
    fake.products = JSON.stringify([oud(8)]);
    fake.paidAfter = "test";
    await setStoreOrderStatus("7", "55", "refunded");
    const refunds = inserts("order_refunds");
    expect(refunds).toHaveLength(1);
    expect(refunds[0].values).toEqual(["7", 1042, "55", "store", 83, "merchant"]);
    expect(stock()).toEqual([{ product: 1, size: "", change: 2, after: 10, reason: "refund", orderNo: 1042 }]);
    expect(history().map((h) => `${h.field}:${h.from}->${h.to}`)).toEqual(["status:delivered->refunded", "payment:paid->test"]);
  });

  it("taken back out of refunded: its refund is marked undone, never deleted", async () => {
    fake.order = cashOrder("refunded", { stock_taken: false });
    fake.products = JSON.stringify([oud(10)]);
    await setStoreOrderStatus("7", "55", "processing");
    expect(fake.asked.some((q) => /UPDATE order_refunds SET undone_at = now\(\)/.test(q.sql) && q.values[1] === 1042 && q.values[2] === "store")).toBe(true);
    expect(fake.asked.some((q) => /DELETE FROM order_refunds/.test(q.sql))).toBe(false);
  });

  it("cancelled: its stock comes back as a cancel", async () => {
    fake.order = cashOrder("processing", { stock_taken: true, items: [{ id: 1, name: "Oud", qty: 2, price: 40, took: 2 }] });
    fake.products = JSON.stringify([oud(8)]);
    await setStoreOrderStatus("7", "55", "cancelled");
    expect(stock()).toEqual([{ product: 1, size: "", change: 2, after: 10, reason: "cancel", orderNo: 1042 }]);
    expect(inserts("order_refunds")).toHaveLength(0);
  });

  it("nothing is written when the change is refused (the order changed meanwhile)", async () => {
    fake.order = cashOrder("pending");
    expect(await setStoreOrderStatus("7", "55", "processing", "review")).toEqual({ result: "changed" });
    expect(history()).toEqual([]);
  });

  it("a CliQ order's payment received: its payment day is kept (test -> paid)", async () => {
    fake.order = { ...cashOrder("processing"), payment_method: "cliq" };
    fake.products = JSON.stringify([oud(10)]);
    await confirmStoreOrderPayment("7", "55");
    expect(history()).toEqual([{ orderNo: 1042, store: "55", source: "store", field: "payment", from: "test", to: "paid", actor: "merchant" }]);
    expect(stock()[0]).toMatchObject({ reason: "sale", change: -2 });
  });
});

describe("the merchant's own orders and products (his saves)", () => {
  it("a new hand order, a status change and a refund, each by the merchant", async () => {
    fake.stored["seen-orders"] = JSON.stringify([{ id: 2001, status: "pending", total: 20 }, { id: 2002, status: "delivered", total: 15.5 }]);
    const set = [["seen-orders", JSON.stringify([{ id: 2001, status: "processing", total: 20 }, { id: 2002, status: "refunded", total: 15.5 }, { id: 2003, status: "pending", total: 9 }])]] as const;
    await noteMerchantSave(client as never, "7", set);
    expect(history()).toEqual([
      { orderNo: 2001, store: null, source: "hand", field: "status", from: "pending", to: "processing", actor: "merchant" },
      { orderNo: 2002, store: null, source: "hand", field: "status", from: "delivered", to: "refunded", actor: "merchant" },
      { orderNo: 2003, store: null, source: "hand", field: "status", from: null, to: "pending", actor: "merchant" },
    ]);
    expect(inserts("order_refunds").map((q) => q.values)).toEqual([["7", 2002, null, "hand", 15.5, "merchant"]]);
  });

  it("his product edits: each changed stock, a new product as new", async () => {
    fake.stored["seen-products"] = JSON.stringify([oud(10)]);
    await noteMerchantSave(client as never, "7", [["seen-products", JSON.stringify([oud(14), { id: 2, name: "Musk", price: 9, quantity: 3 }])]]);
    expect(stock()).toEqual([
      { product: 1, size: "", change: 4, after: 14, reason: "edit", orderNo: null },
      { product: 2, size: "", change: 3, after: 3, reason: "new", orderNo: null },
    ]);
  });

  it("a save without orders or products reads and writes nothing", async () => {
    await noteMerchantSave(client as never, "7", [["seen-setup", "{}"]]);
    expect(fake.asked).toEqual([]);
  });

  it("no status change: no row", async () => {
    await noteStatusMove(client as never, { accountId: "7", orderNo: 1, from: "pending", to: "pending", actor: "merchant", total: 1 });
    expect(fake.asked).toEqual([]);
  });
});

describe("storeTax (a store's VAT rates for its lines)", () => {
  it("only a store registered for sales tax keeps rates", () => {
    expect(storeTax(JSON.stringify({ taxOn: true, taxNumber: "123456789" }), SALES_TAX_DEFAULTS)).toEqual(SALES_TAX_DEFAULTS);
    expect(storeTax(JSON.stringify({ taxOn: false, taxNumber: "123456789" }), SALES_TAX_DEFAULTS)).toBeNull();
    expect(storeTax(JSON.stringify({ taxOn: true, taxNumber: "" }), SALES_TAX_DEFAULTS)).toBeNull();
    expect(storeTax(undefined, SALES_TAX_DEFAULTS)).toBeNull();
  });
});
