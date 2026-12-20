import { beforeEach, describe, expect, it, vi } from "vitest";

/* the server's answers the files read (abandoned carts, the commission statement, the store's rate), faked */
const calls: string[] = [];
let answers: Record<string, unknown> = {};
vi.mock("./merchantApi", () => ({
  onServer: () => true,
  merchantCall: async (path: string) => {
    calls.push(path);
    const key = Object.keys(answers).find((k) => path.startsWith(k));
    return key ? { status: 200, data: answers[key] } : { status: 500, data: {} };
  },
}));

import { buildStatement, toFils, type StatementOrder, type StatementPayment } from "./commissionStatement";
import { commissionOf } from "./commission";
import type { Product } from "./records";
import {
  addDays,
  buildFile,
  columnsOf,
  defaultColumns,
  FILES,
  jordanMidnight,
  legacyColumns,
  orderMoney,
  pickedColumns,
  reportPeriod,
  salesSplit,
  tourStatement,
  TYPE_ORDER,
  type FileInput,
  type ReportOrder,
} from "./reportColumns";
import { readReports, reportCsv, reportTable, writeReports, REPORTS_KEY, type ReportInputs, type SavedReport } from "./reportFiles";
import { paymentsReport, RANGE_PERIODS } from "./storeNumbers";

/* ---------- a sample store ---------- */

/* Jordan is UTC+3: 19 Dec 2026, noon in Amman */
const NOW = new Date("2026-12-19T12:00:00+03:00");
const at = (day: string, hm: string) => new Date(`2026-12-${day}T${hm}:00+03:00`).getTime();

const product = (p: Partial<Product> & Pick<Product, "id" | "name">): Product =>
  ({ price: null, sale: null, cost: null, categories: [], category: "", brand: "", description: "", quantity: 0, hidden: false, featured: false, shipping: true, lowAt: 2, restockMin: 0, restockPct: 0, created: 1, ...p }) as Product;

const PRODUCTS: Product[] = [
  product({ id: 1, name: "Shirt", price: 20, sale: 18, cost: 8, quantity: 5, sizes: [{ name: "S", quantity: 2 }, { name: "M", quantity: 3 }], categories: ["Tops"], category: "Tops", brand: "Acme" }),
  product({ id: 2, name: "Mug", price: 5.5, cost: null, quantity: 0, unlimited: true, hidden: true }),
];

const PHONES = ["0791112233", "0789998877", "0771234567", "+962791112233"];
const EMAILS = ["al***@example.com", "alice@example.com", "bob@mail.jo"];

const ORDERS: ReportOrder[] = [
  /* 18 Dec: a store order delivered, a 4.000 discount, 3.000 delivery; the server sent its commission */
  { id: 1001, customer: "Alice", phone: PHONES[0], email: EMAILS[0], emailKey: "a1b2c3d4e5f60718", total: 39, status: "delivered", channel: 1, items: [{ id: 1, name: "Shirt", qty: 2, price: 20, size: "S", cost: 8 }], fulfil: "delivery", city: "Amman", address: "Street 1, building 2", pay: "cash", discount: 4, discountNames: ["SAVE4"], delivery: 3, shipBy: "dukkan", ship: { level: "express" }, payment: "unpaid", commissionBp: 250, commission: 0.9, commissionAt: at("18", "16:00"), created: at("18", "10:00") },
  /* 18 Dec: a CliQ store order nobody marked paid: a test order */
  { id: 1002, customer: "Test buyer", phone: PHONES[3], email: EMAILS[2], total: 7.5, status: "pending", channel: 1, items: [{ id: 2, name: "Mug", qty: 1, price: 5.5 }], pay: "cliq", delivery: 2, payment: "test", commissionBp: 250, created: at("18", "11:00") },
  /* 17 Dec: added by hand from WhatsApp with only a total, being prepared (a sale for the Orders page) */
  { id: 1003, customer: '=HYPERLINK("http://x","y")', phone: PHONES[1], total: 12.345, status: "processing", channel: 0, source: 0, pay: "cash", created: at("17", "09:00") },
  /* 19 Dec: Alice again, on its way (cash to collect), her own courier's option */
  { id: 1004, customer: "Alice", phone: PHONES[0], email: EMAILS[0], emailKey: "a1b2c3d4e5f60718", total: 23, status: "shipping", channel: 1, items: [{ id: 1, name: "Shirt", qty: 1, price: 20, size: "M", colour: { id: "c1", ar: "أحمر", en: "Red", hex: "#ff0000" } }], fulfil: "delivery", city: "Zarqa", pay: "cash", delivery: 3, shipBy: "own", speedName: { en: "Evening", ar: "مسائي" }, payment: "unpaid", commissionBp: 250, created: at("19", "09:00") },
  /* 19 Dec: Bob's order, cancelled */
  { id: 1005, customer: "Bob", phone: PHONES[2], total: 13, status: "cancelled", channel: 1, items: [{ id: 2, name: "Mug", qty: 2, price: 5.5 }], pay: "cash", delivery: 2, fulfil: "pickup", shipBy: "pickup", payment: "unpaid", commissionBp: 250, created: at("19", "10:00") },
].map((o) => (o.channel === 1 ? { ...o, store: true } : o)) as ReportOrder[];

const VISITS = {
  lastHour: { visitors: 0, visits: 0, views: 0 },
  today: { visitors: 0, visits: 0, views: 0 },
  yesterday: { visitors: 0, visits: 0, views: 0 },
  week: { visitors: 0, visits: 0, views: 0 },
  days30: { visitors: 0, visits: 0, views: 0 },
  month: { visitors: 0, visits: 0, views: 0 },
  minutes: [],
  hours: [],
  days: [{ day: "2026-12-18", visitors: 10, visits: 12, views: 30 }],
  sources: [],
  products: [],
};

const STATEMENT_ORDERS: StatementOrder[] = [
  { n: 900, placed: at("01", "10:00"), delivered: at("02", "10:00"), base: 100, bp: 250, fee: 2.5, dueAt: at("05", "10:00"), state: "paid", covered: 2.5, left: 0, objection: null },
  { n: 1001, placed: at("18", "10:00"), delivered: at("18", "16:00"), base: 36, bp: 250, fee: 0.9, dueAt: at("21", "16:00"), state: "due", covered: 0, left: 0.9, objection: null },
  { n: 950, placed: at("14", "10:00"), delivered: at("15", "10:00"), base: 50, bp: null, fee: 0, dueAt: at("18", "10:00"), state: "waived", covered: 0, left: 0, objection: { n: 7, reason: "returned", decision: "waive", corrected: null } },
];
const STATEMENT_PAYMENTS: StatementPayment[] = [
  { day: "2026-12-03", amount: 1, method: "cliq", reference: "TX-1" },
  { day: "2026-12-16", amount: 1.5, method: "bank", reference: "TX-2" },
];

const input = (extra: Partial<FileInput> = {}): FileInput => ({
  lang: "en",
  orders: ORDERS,
  products: PRODUCTS,
  visits: VISITS,
  carts: [{ name: "", lines: [{ name: "Shirt", qty: 1, size: "M" }], total: 20, updatedAt: at("18", "20:00"), reminders: 1, remindedAt: at("19", "08:00"), recovered: true, order: 1004, recoveredAt: at("19", "09:00") }],
  statement: buildStatement(STATEMENT_ORDERS, STATEMENT_PAYMENTS, "2026-12-13", "2026-12-19"),
  rateBp: 250,
  now: NOW,
  ...extra,
});

/* a file with every column it offers, as a table of objects by column name */
function file(section: number, extra: Partial<FileInput> = {}) {
  const ids = columnsOf(section).map((c) => c.id);
  const b = buildFile(section, ids, RANGE_PERIODS[0], input(extra));
  const [head, ...rows] = b.rows;
  return { b, head, rows: rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]]))) };
}

/* ---------- the period ---------- */

describe("the period: Jordan days", () => {
  it("the last 7 days are 13 to 19 December, each a Jordan day starting at 00:00 Amman", () => {
    const p = reportPeriod(RANGE_PERIODS[0], NOW);
    expect([p.from, p.to, p.days.length]).toEqual(["2026-12-13", "2026-12-19", 7]);
    expect(new Date(p.span.from).toISOString()).toBe("2026-12-12T21:00:00.000Z");
    expect(jordanMidnight("2026-12-20") - jordanMidnight("2026-12-19")).toBe(86_400_000);
    expect(reportPeriod(RANGE_PERIODS[2], NOW).from).toBe("2026-12-01");
    expect(reportPeriod(RANGE_PERIODS[1], NOW).days.length).toBe(30);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("an order at 01:00 Amman counts on that Amman day whatever the browser's zone", () => {
    const late = { ...ORDERS[0], id: 2000, created: new Date("2026-12-15T22:30:00Z").getTime() } as ReportOrder; /* 16 Dec 01:30 Amman */
    const { rows } = file(0, { orders: [late] });
    const day = rows.find((r) => r["Sold orders"] === "1");
    expect(day?.Day).toBe("16 December 2026");
  });
});

/* ---------- each file type ---------- */

describe("each file type's columns and values for a sample store", () => {
  it("Sales: one row per day, the split adds up, and a Total line", () => {
    const { head, rows } = file(0);
    expect(head).toContain("Gross sales (products) (JOD)");
    const d18 = rows.find((r) => r.Day === "18 December 2026");
    expect(d18).toMatchObject({
      "Sold orders": "1",
      "Gross sales (products) (JOD)": "40.00",
      "Product discounts (JOD)": "4.00",
      "Net sales (products) (JOD)": "36.00",
      "Delivery fees (JOD)": "3.00",
      "Total charged to customers (JOD)": "39.00",
      "Cash (JOD)": "39.00",
      "Bastah commission (all orders) (JOD)": "0.90",
      "Cost of goods (JOD)": "16.00",
      "Profit (JOD)": "19.10",
    });
    const d17 = rows.find((r) => r.Day === "17 December 2026");
    /* an order added by hand with only a total has no lines: no units, its sales left out of the profit (0 profit, its
       net sales said in "Sales with unknown cost") */
    expect(d17).toMatchObject({ "Gross sales (products) (JOD)": "12.345", "Hand orders counted by total only": "1", "Units with cost unknown": "0", "Profit (JOD)": "0.00" });
    const d19 = rows.find((r) => r.Day === "19 December 2026");
    expect(d19).toMatchObject({ "Sold orders": "0", "Still on the way at the end of the period (orders)": "1", "Still on the way at the end of the period (net sales) (JOD)": "20.00" });
    const total = rows[rows.length - 1];
    expect(total).toMatchObject({ Day: "Total", "Sold orders": "2", "Gross sales (products) (JOD)": "52.345", "Net sales (products) (JOD)": "48.345", "Total charged to customers (JOD)": "51.345", "Profit (JOD)": "19.10" });
    /* the step-1 columns are offered now that the data is kept */
    expect(head.some((h) => h.startsWith("VAT"))).toBe(true);
    expect(head.some((h) => h.startsWith("Refunds"))).toBe(true);
    expect(head.some((h) => h.startsWith("Free delivery"))).toBe(true);
  });

  it("Orders: one row per day", () => {
    const { rows } = file(1);
    const d19 = rows.find((r) => r.Day === "19 December 2026");
    /* units sold: on the day the order became a sale (the order on its way is not one yet) */
    expect(d19).toMatchObject({ "Orders placed": "2", Sold: "0", "Cancelled at the end of the period": "1", "Still open at the end of the period": "1", "Store orders": "2", "Own courier": "1", Pickup: "1", "Units sold": "0", "Average sold order (JOD)": "0.00" });
    const d18 = rows.find((r) => r.Day === "18 December 2026");
    /* the test order is not counted */
    expect(d18).toMatchObject({ "Orders placed": "1", "Delivered at the end of the period": "1", "Bastah Ship": "1", "Units sold": "2", "Average sold order (JOD)": "36.00" });
    expect(rows[rows.length - 1]).toMatchObject({ Day: "Total", "Orders placed": "4", "Average sold order (JOD)": "24.173" });
  });

  it("Order lines: one row per order, test orders marked", () => {
    const { rows } = file(7);
    expect(rows.map((r) => r["Order no. (invoice no.)"])).toEqual(["#1003", "#1001", "#1002", "#1004", "#1005"]);
    const o = rows[1];
    expect(o).toMatchObject({
      "Status at the end of the period": "Delivered",
      Channel: "Store",
      "Customer name": "Alice",
      City: "Amman",
      "Products and quantities": "Shirt (S) × 2",
      "Gross sales (JOD)": "40.00",
      "Product discount (JOD)": "4.00",
      "Discount code": "SAVE4",
      "Delivery fee (JOD)": "3.00",
      "Delivery way and speed": "Bastah Ship · Express",
      "Total (JOD)": "39.00",
      "Way to pay": "Cash on delivery",
      "Paid or not at the end of the period": "Paid",
      "Commission rate": "2.5%",
      "Commission (JOD)": "0.90",
      "Cost of goods (JOD)": "16.00",
    });
    expect(o["Date delivered"]).toBe("18 Dec 2026");
    expect(rows[0]).toMatchObject({ Channel: "By hand · WhatsApp", "Gross sales (JOD)": "12.345", "Paid or not at the end of the period": "Paid", "Commission rate": "", "Cost of goods (JOD)": "Cost unknown" });
    expect(rows[2]).toMatchObject({ "Paid or not at the end of the period": "Test: nothing charged", "Commission rate": "" });
    expect(rows[3]).toMatchObject({ "Products and quantities": "Shirt (M، Red) × 1", "Delivery way and speed": "Your own courier · Evening", "Paid or not at the end of the period": "To collect", "Commission (JOD)": "", "Commission rate": "2.5%" });
    expect(rows[4]).toMatchObject({ "Status at the end of the period": "Cancelled", "Paid or not at the end of the period": "" });
    /* no Total line: cancelled and test orders are listed too */
    expect(rows.some((r) => Object.values(r).includes("Total"))).toBe(false);
    /* every order: gross − discount + delivery = total, to the fils */
    for (const o of ORDERS) {
      const m = orderMoney(o);
      expect(toFils(m.gross) - toFils(m.discount) + toFils(m.delivery)).toBe(toFils(m.charged));
    }
  });

  it("Customers: one row per customer, by phone or email, never showing either", () => {
    const { rows } = file(2);
    /* her purchases are the orders that became sales in the period (the one on its way is not one yet); the average is
       net sales ÷ sold orders, as «متوسط الطلب» everywhere */
    expect(rows[0]).toMatchObject({ Customer: "Alice", City: "Amman", Orders: "1", "Spent (JOD)": "39.00", "Average sold order (JOD)": "36.00", "First order date": "18 Dec 2026", "Last order date": "18 Dec 2026", "Cancelled / refunded at the end of the period": "0" });
    expect(rows[1]).toMatchObject({ Orders: "1", "Spent (JOD)": "12.345" });
    expect(rows.length).toBe(2);
  });

  it("Payments: one row per way to pay; Received + Still to collect = Total = the Reports payments figure", () => {
    const { rows } = file(5);
    const cash = rows.find((r) => r["Payment method"] === "Cash on delivery");
    expect(cash).toMatchObject({ Orders: "3", "Received (paid orders) (JOD)": "51.345", "Still to collect at the end of the period (JOD)": "23.00", "Total (JOD)": "74.345", "Test orders not counted at the end of the period": "0" });
    expect(rows.find((r) => r["Payment method"] === "CliQ")).toMatchObject({ Orders: "0", "Test orders not counted at the end of the period": "1" });
    expect(paymentsReport(ORDERS, reportPeriod(RANGE_PERIODS[0], NOW).span).cash.sum).toBe(74.345);
    expect(rows[rows.length - 1]).toMatchObject({ "Payment method": "Total", "Total (JOD)": "74.345" });
  });

  it("Inventory: one row per product", () => {
    const { rows } = file(6);
    expect(rows[0]).toMatchObject({ Product: "Shirt", Category: "Tops", Brand: "Acme", "Regular price (JOD)": "20.00", "Sale price (JOD)": "18.00", "Cost price (JOD)": "8.00", "In stock at the end of the period": "5", "Stock per size / colour (now)": "S: 2 · M: 3", "Status at the end of the period": "In stock", "Stock value at the end of the period (at today's cost) (JOD)": "40.00", "Units sold in period": "2", "Shown / hidden": "Shown" });
    expect(rows[1]).toMatchObject({ Product: "Mug", "In stock at the end of the period": "No limit", "Stock value at the end of the period (at today's cost) (JOD)": "", "Units sold in period": "0", "Shown / hidden": "Hidden" });
  });

  /* r2 PR #47: an unlimited product in colours (no sizes) keeps its colours' old numbers; the file says No limit */
  it("Inventory: an unlimited product in colours is No limit, its colours too", () => {
    const oud = product({ id: 3, name: "Oud", price: 30, cost: 10, quantity: 0, unlimited: true, colours: [{ id: "blk", ar: "أسود", en: "Black", hex: "#000000", quantity: 0 }, { id: "gld", ar: "ذهبي", en: "Gold", hex: "#ffd700", quantity: 4 }] });
    const { rows } = file(6, { products: [...PRODUCTS, oud] });
    expect(rows.find((r) => r.Product === "Oud")).toMatchObject({ "In stock at the end of the period": "No limit", "Status at the end of the period": "In stock", "Stock per size / colour (now)": "Black: No limit · Gold: No limit" });
  });

  it("Abandoned carts: the customer's name only, the order it became", () => {
    const { rows } = file(4);
    expect(rows[0]).toMatchObject({ Customer: "Customer with no name", Products: "Shirt (M) × 1", "Total (JOD)": "20.00", "Cart status": "Became an order", "Reminders sent": "1", "Order it became": "#1004", "Order date": "19 Dec 2026" });
    expect(Object.keys(rows[0])).not.toContain("City");
  });

  it("Visitors: one row per day with the conversion rate", () => {
    const { rows } = file(3);
    expect(rows.find((r) => r.Day === "18 December 2026")).toMatchObject({ Visitors: "10", Visits: "12", "Page views": "30", Orders: "1", "Conversion rate": "8.3%" });
    expect(file(3, { visits: null }).rows[0].Day).toBe("Not tracked yet for this store");
  });

  it("Bastah commission statement: opening at the top, closing at the bottom, payments as their own table", () => {
    const { b, rows } = file(8);
    /* the period 13-19 Dec: 950 (waived, 0) and 1001 (0.900) */
    expect(rows.map((r) => r["Order no."])).toEqual(["#950", "#1001"]);
    expect(rows[0]).toMatchObject({ "Commission (JOD)": "0.00", State: "Commission waived", "Objection no.": "#7", "Objection reason": "Order was returned", "Bastah's answer": "Commission waived", Rate: "Set by Bastah's answer" });
    expect(rows[1]).toMatchObject({ "Base (JOD)": "36.00", Rate: "2.5%", "Commission (JOD)": "0.90", State: "Due", "Paid on it (JOD)": "0.00", "Left to pay (JOD)": "0.90" });
    /* opening: 2.500 delivered 2 Dec − 1.000 paid 3 Dec = 1.500; closing: 1.500 + 0.900 − 1.500 = 0.900 */
    /* money written as a bare number, its currency in the label (a negative balance stays a number in the CSV) */
    expect(b.top[0]).toEqual(["Opening balance (JOD)", "1.50"]);
    expect(b.top[1][0]).toBe("Figures as they stood on");
    expect(b.bottom.map((l) => l[1])).toEqual(["1.50", "0.90", "1.50", "0.90"]);
    expect(b.more[0].rows).toEqual([
      ["Recorded on", "Paid on (as written)", "Entry", "Amount (JOD)", "Way", "Reference"],
      ["16 December 2026", "16 December 2026", "Payment", "1.50", "Bank transfer", "TX-2"],
    ]);
    expect(file(8, { statement: null }).rows[0]["Order no."]).toBe("Not tracked yet for this store");
  });

  it("every type: the header and every row have the picked columns, in Arabic too", () => {
    for (const section of TYPE_ORDER) {
      for (const lang of ["ar", "en"] as const) {
        const ids = columnsOf(section).map((c) => c.id);
        const b = buildFile(section, ids, RANGE_PERIODS[1], input({ lang }));
        const width = b.rows[0].length;
        expect(width).toBeGreaterThanOrEqual(ids.length);
        for (const r of b.rows) expect(r.length).toBe(width);
      }
      expect(columnsOf(section).every((c) => c.ar && c.en)).toBe(true);
      expect(defaultColumns(section).length).toBeGreaterThan(0);
      /* ids are unique within a type */
      const ids = FILES[section].columns.map((c) => c.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("only the picked columns, in the type's own order", () => {
    const b = buildFile(0, ["net", "day"], RANGE_PERIODS[0], input());
    expect(b.rows[0]).toEqual(["Day", "Net sales (products) (JOD)"]);
    expect(pickedColumns(0, ["net", "nonsense", "day", "net"])).toEqual(["day", "net"]);
  });
});

/* ---------- saved columns ---------- */

function fakeStorage() {
  const m = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    length: 0,
  } as Storage;
}

describe("the column choice is kept with the report", () => {
  beforeEach(fakeStorage);
  it("saves and reads back the columns he ticked", () => {
    const r: SavedReport = { id: 1, name: "Month", section: 7, range: 2, format: 0, columns: ["number", "total", "commission"] };
    writeReports([r]);
    expect(readReports()).toEqual([r]);
  });
  it("a report saved with the last 7 or 30 days or a custom range (no longer offered) reads as this month", () => {
    localStorage.setItem(REPORTS_KEY, JSON.stringify([
      { id: 1, name: "Week", section: 0, range: 0, format: 0 },
      { id: 2, name: "Thirty", section: 0, range: 1, format: 0 },
      { id: 3, name: "Custom", section: 0, range: 6, format: 0, period: { kind: "custom", from: "2026-11-01", to: "2026-11-09" } },
      { id: 4, name: "Nov", section: 0, range: 3, format: 0, period: { kind: "month", year: 2026, month: 11 } },
    ]));
    expect(readReports().map((r) => [r.range, r.period ?? null])).toEqual([[2, null], [2, null], [2, null], [3, { kind: "month", year: 2026, month: 11 }]]);
  });
  it("a report saved before the picker (no columns) keeps the columns its file had", () => {
    localStorage.setItem(REPORTS_KEY, JSON.stringify([{ id: 2, name: "Old sales", section: 0, range: 1, format: 1 }, { id: 3, name: "Old stock", section: 6, range: 0, format: 0 }]));
    const [a, b] = readReports();
    expect(a.columns).toBeUndefined();
    expect(pickedColumns(a.section, a.columns)).toEqual(["day", "gross", "discounts", "net"]);
    expect(pickedColumns(b.section, b.columns)).toEqual(legacyColumns(6));
    expect(legacyColumns(1)).toEqual(["day", "placed", "cancelled", "average"]);
    expect(legacyColumns(2)).toEqual(["customer", "city", "orders", "spent"]);
  });
  it("broken saved columns are cleaned, and none left falls back", () => {
    localStorage.setItem(REPORTS_KEY, JSON.stringify([{ id: 4, name: "Odd", section: 1, range: 0, format: 0, columns: ["<script>", 5, "day", "day"] }, { id: 5, name: "Odd2", section: 8, range: 0, format: 0, columns: ["zzz"] }]));
    const [a, b] = readReports();
    expect(a.columns).toEqual(["day"]);
    expect(pickedColumns(b.section, b.columns)).toEqual(defaultColumns(8));
  });
  it("the new types 7 and 8 are kept; a type past them is not", () => {
    localStorage.setItem(REPORTS_KEY, JSON.stringify([{ id: 6, name: "Lines", section: 8, range: 2, format: 0 }, { id: 7, name: "Bad", section: 9, range: 0, format: 0 }]));
    expect(readReports().map((r) => r.id)).toEqual([6]);
  });
});

/* ---------- privacy and formula-safe cells ---------- */

const reportInputs = (extra: Partial<ReportInputs> = {}): ReportInputs => ({ lang: "en", orders: ORDERS, products: PRODUCTS, visits: VISITS, signedIn: true, storeName: "My shop", now: NOW, ...extra });

describe("privacy: no phone, address or email in any file", () => {
  beforeEach(() => {
    answers = {
      "/api/abandoned-carts": {
        result: "ok",
        carts: [{ name: "Carla", contact: "+962791112233", channel: "phone", city: "Irbid", items: 1, products: ["Shirt"], lines: [{ name: "Shirt", qty: 1, image: "", size: "M" }], total: 20, updatedAt: "2026-12-18T17:00:00Z", reminders: 0, remindedAt: null, recovered: false, order: null, recoveredAt: null }, { name: "", contact: "al***@example.com", channel: "email", city: "Amman", items: 2, lines: [{ name: "Mug", qty: 2, image: "" }], total: 11, updatedAt: "2026-12-18T18:00:00Z", reminders: 2, remindedAt: "2026-12-19T06:00:00Z", recovered: false, order: null, recoveredAt: null }],
        next: null,
      },
      "/api/wallet/statement": { result: "ok", statement: buildStatement(STATEMENT_ORDERS, STATEMENT_PAYMENTS, "2026-12-13", "2026-12-19") },
      "/api/wallet": { result: "ok", wallet: { settings: { rateBp: 250 } } },
      "/api/stock-history": { result: "ok", stock: { 1: 4, 2: null } },
    };
  });
  it("every type with every column, CSV text: none of the customers' phones, emails or addresses", async () => {
    for (const section of TYPE_ORDER) {
      for (const lang of ["ar", "en"] as const) {
        const t = await reportTable({ id: NOW.getTime(), name: "All", section, range: 1, format: 0, columns: columnsOf(section).map((c) => c.id) }, reportInputs({ lang }));
        expect(t).not.toBeNull();
        const csv = reportCsv(t as NonNullable<typeof t>);
        for (const p of PHONES) expect(csv).not.toContain(p);
        expect(csv).not.toMatch(/7\d{8}/);
        for (const e of [...EMAILS, "@"]) expect(csv).not.toContain(e);
        expect(csv).not.toContain("Street 1");
        expect(csv).not.toContain("a1b2c3d4e5f60718");
        if (section === 4) {
          expect(csv).toContain("Carla");
          expect(csv).not.toContain("Irbid");
        }
      }
    }
  });
  it("cells that start like a formula are written as text", async () => {
    const t = await reportTable({ id: 1, name: "=cmd", section: 7, range: 0, format: 0, columns: ["number", "customer", "total"] }, reportInputs());
    const csv = reportCsv(t as NonNullable<typeof t>);
    expect(csv).toContain(`"'=HYPERLINK(""http://x"",""y"")"`);
    expect(csv).toContain("'=cmd");
    /* money stays a number */
    expect(csv).toMatch(/,12\.345\r?\n|,12\.345$/m);
    expect(csv).not.toContain("'-");
  });
  it("the commission statement's CSV has its balances and the payments table", async () => {
    const t = await reportTable({ id: 1, name: "Statement", section: 8, range: 0, format: 0 }, reportInputs());
    const csv = reportCsv(t as NonNullable<typeof t>);
    expect(csv).toContain("Opening balance (JOD),1.50");
    expect(csv).toContain("Closing balance (JOD),0.90");
    expect(csv).toContain("Payments to Bastah (confirmed only)");
    expect(calls.some((c) => c === "/api/wallet/statement?from=2026-12-13&to=2026-12-19")).toBe(true);
  });
  it("a statement whose numbers do not close is refused (no file)", async () => {
    const s = buildStatement(STATEMENT_ORDERS, STATEMENT_PAYMENTS, "2026-12-13", "2026-12-19");
    answers["/api/wallet/statement"] = { result: "ok", statement: { ...s, closing: s.closing + 0.001 } };
    expect(await reportTable({ id: 1, name: "Statement", section: 8, range: 0, format: 0 }, reportInputs())).toBeNull();
  });
});

/* ---------- the commission statement adds up, to the fils ---------- */

/* a repeatable random source */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

describe("commission statement: opening + commission − payments = closing, exactly", () => {
  it("for random orders and payments over random periods", () => {
    const r = rng(42);
    for (let run = 0; run < 300; run++) {
      const orders: StatementOrder[] = [];
      const n = Math.floor(r() * 40);
      for (let i = 0; i < n; i++) {
        const base = Math.round(r() * 500_000) / 1000;
        const fee = r() < 0.1 ? 0 : commissionOf(base, [250, 300, 275, 199][Math.floor(r() * 4)]);
        const delivered = jordanMidnight("2026-01-01") + Math.floor(r() * 360) * 86_400_000 + Math.floor(r() * 86_400_000);
        orders.push({ n: i, placed: delivered - 3_600_000, delivered, base, bp: 250, fee, dueAt: delivered, state: "due", covered: 0, left: fee, objection: null });
      }
      const payments: StatementPayment[] = Array.from({ length: Math.floor(r() * 15) }, () => ({ day: addDays("2026-01-01", Math.floor(r() * 360)), amount: Math.round(r() * 50_000) / 1000, method: "cliq", reference: "" }));
      const a = addDays("2026-01-01", Math.floor(r() * 300));
      const b = addDays(a, Math.floor(r() * 90));
      const s = buildStatement(orders, payments, a, b);
      expect(toFils(s.opening) + toFils(s.commission) - toFils(s.paid)).toBe(toFils(s.closing));
      expect(s.orders.reduce((f, o) => f + toFils(o.fee), 0)).toBe(toFils(s.commission));
      expect(s.payments.reduce((f, p) => f + toFils(p.amount), 0)).toBe(toFils(s.paid));
      /* the closing is everything delivered up to the end less everything paid up to the end */
      const upTo = orders.filter((o) => new Date(o.delivered + 3 * 3_600_000).toISOString().slice(0, 10) <= b).reduce((f, o) => f + toFils(o.fee), 0);
      const paidUpTo = payments.filter((p) => p.day <= b).reduce((f, p) => f + toFils(p.amount), 0);
      expect(toFils(s.closing)).toBe(upTo - paidUpTo);
      /* the next period opens on this one's closing */
      expect(buildStatement(orders, payments, addDays(b, 1), addDays(b, 10)).opening).toBe(s.closing);
      /* every amount is whole fils */
      for (const v of [s.opening, s.commission, s.paid, s.closing]) expect(Math.abs(v * 1000 - Math.round(v * 1000))).toBeLessThan(1e-6);
    }
  });
  it("the tour's statement closes too", () => {
    const delivered = ORDERS.filter((o) => o.status === "delivered");
    const s = tourStatement(ORDERS, 250, 72, "2026-12-13", "2026-12-19", NOW.getTime());
    expect(s.orders.map((o) => o.n)).toEqual(delivered.map((o) => o.id));
    expect(toFils(s.opening) + toFils(s.commission) - toFils(s.paid)).toBe(toFils(s.closing));
  });
});

/* ---------- the money split, random orders ---------- */

describe("the sales split holds to the fils for random orders", () => {
  it("gross − discounts = net; net + delivery = charged; cash + CliQ + card + not recorded = charged; Total = the sum of the days", () => {
    const r = rng(7);
    const statuses = ["pending", "review", "processing", "shipping", "delivered", "cancelled", "refunded"] as const;
    const pays = ["cash", "cliq", "card", undefined] as const;
    for (let run = 0; run < 60; run++) {
      const orders: ReportOrder[] = Array.from({ length: 30 }, (_, i) => {
        const items = r() < 0.2 ? undefined : [{ id: 1, name: "Shirt", qty: 1 + Math.floor(r() * 3), price: Math.round(r() * 40_000) / 1000 }];
        const listed = items ? items[0].qty * items[0].price : Math.round(r() * 30_000) / 1000;
        const discount = Math.round(r() * listed * 300) / 1000;
        const delivery = r() < 0.5 ? Math.round(r() * 5_000) / 1000 : undefined;
        const channel = r() < 0.6 ? 1 : 0;
        return {
          id: i + 1,
          customer: `C${i}`,
          phone: `07${String(Math.floor(r() * 1e8)).padStart(8, "0")}`,
          total: Math.round((listed - discount + (delivery ?? 0)) * 1000) / 1000,
          status: statuses[Math.floor(r() * statuses.length)],
          channel,
          items,
          pay: pays[Math.floor(r() * pays.length)],
          discount,
          delivery,
          payment: channel === 1 ? (r() < 0.5 ? "paid" : "unpaid") : undefined,
          created: jordanMidnight(addDays("2026-12-13", Math.floor(r() * 7))) + Math.floor(r() * 86_400_000),
        } as ReportOrder;
      });
      const b = buildFile(0, columnsOf(0).map((c) => c.id), RANGE_PERIODS[0], input({ orders, visits: null }));
      const [head, ...rows] = b.rows;
      const c = (name: string) => head.indexOf(name);
      const f = (s: string) => Math.round(Number(s) * 1000);
      for (const row of rows) {
        expect(f(row[c("Gross sales (products) (JOD)")]) - f(row[c("Product discounts (JOD)")])).toBe(f(row[c("Net sales (products) (JOD)")]));
        expect(f(row[c("Net sales (products) (JOD)")]) + f(row[c("Delivery fees (JOD)")])).toBe(f(row[c("Total charged to customers (JOD)")]));
        expect(["Cash (JOD)", "CliQ (JOD)", "Card (JOD)", "Way to pay not recorded (JOD)"].reduce((s, k) => s + f(row[c(k)]), 0)).toBe(f(row[c("Total charged to customers (JOD)")]));
      }
      const days = rows.slice(0, -1);
      const total = rows[rows.length - 1];
      for (const k of ["Gross sales (products) (JOD)", "Net sales (products) (JOD)", "Total charged to customers (JOD)", "Bastah commission (all orders) (JOD)"]) {
        expect(days.reduce((s, row) => s + f(row[c(k)]), 0)).toBe(f(total[c(k)]));
      }
      /* the Total line is the period's own figure */
      const p = salesSplit(orders, PRODUCTS, reportPeriod(RANGE_PERIODS[0], NOW).span);
      expect(f(total[c("Total charged to customers (JOD)")])).toBe(toFils(p.charged));
      expect(f(total[c("Net sales (products) (JOD)")])).toBe(toFils(p.net));
    }
  });
});
