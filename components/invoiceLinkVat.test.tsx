/* R25: every invoice prints the same sales tax as the reports (storeNumbers.ts orderVatByRate, through sheetVat.ts) and
   its date in Jordan time (jordanTime.ts JORDAN_TZ): the merchant's A4 invoice (InvoiceSheet.tsx orderSheet) and the
   one his customer opens from the invoice email (server/invoiceEmails.ts invoiceForLink) print the same tax lines and
   the same date for the same order, whatever time zone the browser or the server is in. */
process.env.TZ = "America/Los_Angeles";

import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/* an order of a taxed store: two rates, a product discount kept on one line, an order discount, and delivery.
   Placed at 22:30 UTC on 31 Dec 2026: 01:30 on 1 Jan 2027 in Jordan. */
const CREATED = new Date(Date.UTC(2026, 11, 31, 22, 30));
const LINES = [
  { id: 1, name: "Oud", qty: 1, price: 11.6, vatBp: 1600, off: 1.2 },
  { id: 2, name: "Box", qty: 2, price: 4, vatBp: 400 },
];
const ROW = {
  number: 1046,
  created_at: CREATED,
  status: "delivered",
  items: LINES,
  subtotal: 19.6,
  discount: 2.2,
  delivery_fee: 3,
  total: 20.4,
  fulfil: "delivery",
  ship_by: "dukkan",
  payment_method: "cash",
  customer_name: "Ali",
  city: "Amman",
  address: "Street 1",
  notes: "",
  delivery_note: "",
};
const INVOICE = { taxOn: true, taxNumber: "123456789", zeroTax: true, invoiceLang: "en", summary: true };
/* what the mocked database answers (a test may change them, then puts them back) */
const fake = { invoice: INVOICE as Record<string, unknown>, row: ROW as Record<string, unknown>, since: null as Date | null, returns: null as Record<string, unknown> | null };

vi.mock("@/server/crypto", () => ({ blind: (s: string) => "f".repeat(64) + s.length.toString(16).padStart(4, "0") }));
vi.mock("@/server/settings", async () => {
  const { SETTING_DEFAULTS } = await import("@/components/diwan/platformSettings");
  return {
    readSettings: async () => ({ ...SETTING_DEFAULTS, invoice_emails: { ...SETTING_DEFAULTS.invoice_emails, on: true, days: 30 } }),
    readSetting: async (k: keyof typeof SETTING_DEFAULTS) => (k === "store_legal_templates" || k === "order_returns" || k === "store_english" ? SETTING_DEFAULTS[k] : null),
  };
});
vi.mock("@/server/db", () => ({
  db: async () => ({
    query: async (sql: string) => {
      if (/FROM shops/.test(sql)) return { rows: [{ slug: "s", name: "S", status: "active", since: fake.since }] };
      if (/FROM store_data/.test(sql)) return { rows: [{ key: "seen-invoice", value: JSON.stringify(fake.invoice) }] };
      if (/FROM store_orders/.test(sql)) return { rows: [fake.row] };
      if (/FROM store_returns/.test(sql)) return { rows: fake.returns ? [fake.returns] : [] };
      return { rows: [] };
    },
  }),
}));

import { invoiceForLink, invoiceToken, type InvoiceView } from "@/server/invoiceEmails";
import { InvoiceSheet, orderSheet } from "./InvoiceSheet";
import { invoiceWords } from "./ordersContent";
import { orderVatByRate, type CountedOrder } from "./storeNumbers";

const store = { name: "S", logo: {} as never, color: "#000", url: "" };
const text = (s: object, data: object) =>
  renderToStaticMarkup(createElement(InvoiceSheet, { s: s as never, data: data as never, marks: false, store })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
/* the sales tax lines a sheet prints */
const taxLines = (t: string) => t.match(/Sales tax[^0-9]*\(\d+%\) [0-9.]+/g) ?? [];

/* the same order as the merchant's dashboard has it (server/storeOrders.ts: delivery is the delivery fee) */
const order = { id: 1046, customer: "Ali", phone: "", status: "delivered", channel: 1, created: CREATED.getTime(), total: 20.4, delivery: 3, discount: 2.2, items: LINES } as CountedOrder;

async function linkView(): Promise<InvoiceView> {
  const v = await invoiceForLink(invoiceToken("7", "99"));
  if (!("data" in v)) throw new Error(`no invoice: ${v.why}`);
  return v;
}

describe("R25: the customer's invoice link and the A4 invoice print the same sales tax as the reports", () => {
  it("two rates and a discount: the same tax lines on both, each the reports' amount", async () => {
    const v = await linkView();
    const mine = orderSheet(order, "en");
    const want = (orderVatByRate(order) ?? []).map((x) => ({ bp: x.bp, amount: x.vat / 1000 }));
    expect(want.map((x) => x.bp)).toEqual([1600, 400]);
    expect(mine.vat).toEqual(want);
    expect(v.data.vat).toEqual(want);
    const link = taxLines(text(v.settings, v.data));
    expect(link).toHaveLength(2);
    expect(link).toEqual(taxLines(text(v.settings, mine)));
    expect(text(v.settings, v.data)).not.toMatch(/Sales tax \(0%\)/);
  });
});

describe("the courier is the order's own on both invoices, whatever the store's setting is today", () => {
  it("Bastah Ship, his own courier, nothing to deliver", async () => {
    for (const shipBy of ["dukkan", "own", "none"] as const) {
      fake.row = { ...ROW, ship_by: shipBy };
      const link = (await linkView()).data.carrier;
      fake.row = ROW;
      expect(orderSheet({ ...order, shipBy }, "en").carrier).toBe(link);
      expect(link === "Bastah Ship").toBe(shipBy === "dukkan");
    }
  });
});

describe("an order with nothing to deliver", () => {
  const paid = { ...ROW, delivery_fee: 0, total: 17.4 };
  const both = async (row: object, more: object, L: "ar" | "en") => {
    fake.row = { ...paid, ...row };
    fake.invoice = { ...INVOICE, invoiceLang: L };
    try {
      const v = await linkView();
      return [text(v.settings, v.data), text(v.settings, orderSheet({ ...order, delivery: 0, total: 17.4, ...more }, L))];
    } finally {
      fake.row = ROW;
      fake.invoice = INVOICE;
    }
  };
  it("no shipping details and no delivery fee, on his customer's invoice and his own print, in both languages", async () => {
    for (const L of ["ar", "en"] as const)
      for (const t of await both({ ship_by: "none" }, { shipBy: "none" }, L)) {
        expect(t).not.toContain(invoiceWords[L].shipping);
        expect(t).not.toContain(invoiceWords[L].ship);
        expect(t).toContain(invoiceWords[L].payment);
      }
  });
  it("a free delivery, a fee that was taken, and an older order with no way saved keep both", async () => {
    const kept = [[{}, { shipBy: "dukkan" }], [{ ship_by: null }, {}], [{ ship_by: "none", delivery_fee: 3 }, { shipBy: "none", delivery: 3 }]] as const;
    for (const [row, more] of kept)
      for (const t of await both(row, more, "en")) {
        expect(t).toContain(invoiceWords.en.shipping);
        expect(t).toContain(invoiceWords.en.ship);
      }
  });
});

describe("R25: invoice dates are Jordan time, whatever the browser's time zone", () => {
  it("an order placed at 22:30 UTC on 31 Dec 2026 is dated 1 January 2027 on the A4 invoice", () => {
    const d = orderSheet(order, "en").date;
    expect(d).toMatch(/January 1, 2027|1 January 2027/);
    expect(d).toMatch(/\b1:30\b/);
  });
  it("the customer's invoice link prints the same date as the A4 invoice", async () => {
    const v = await linkView();
    expect(v.data.date).toBe(orderSheet(order, "en").date);
  });
});

/* R33 (finding 13 of 20 Dec 2026): the customer's invoice link decides from the order too, never from today's settings */
describe("R33: the customer's invoice link prints the tax as it was when the order was placed", () => {
  const one = { ...ROW, items: [{ id: 1, name: "Oud", qty: 1, price: 11.6, vatBp: 1600 }], subtotal: 11.6, discount: 0, total: 14.6 };
  const reset = () => {
    fake.invoice = INVOICE;
    fake.row = ROW;
  };
  it("a line that kept 16% prints 1.60 with tax on and with tax off in the settings now", async () => {
    try {
      fake.row = one;
      expect(text((await linkView()).settings, (await linkView()).data)).toMatch(/Sales tax included \(16%\) 1\.60/);
      fake.invoice = { ...INVOICE, taxOn: false };
      const v = await linkView();
      expect(text(v.settings, v.data)).toMatch(/Sales tax included \(16%\) 1\.60/);
      expect(text(v.settings, v.data)).not.toMatch(/\(0%\)/);
    } finally {
      reset();
    }
  });
  it("prints the tax number kept with the order (tax_number), never the one typed later", async () => {
    try {
      fake.row = { ...one, tax_number: "111222333" };
      fake.invoice = { ...INVOICE, taxNumber: "999888777" };
      const v = await linkView();
      expect(v.data.taxNumber).toBe("111222333");
      expect(text(v.settings, v.data)).toMatch(/Tax no\.?: 111222333/);
      expect(text(v.settings, v.data)).not.toMatch(/999888777/);
    } finally {
      reset();
    }
  });
  it("an order sold before the store registered prints no 0% line and no tax number", async () => {
    try {
      fake.row = { ...one, items: [{ id: 1, name: "Oud", qty: 1, price: 11.6 }], tax_number: "" };
      const v = await linkView();
      expect(text(v.settings, v.data)).not.toMatch(/Sales tax|Tax no/);
    } finally {
      reset();
    }
  });
});

describe("a fee the store still confirms (feeOpen.ts)", () => {
  it("the customer's invoice link says so, as the merchant's sheet does", async () => {
    fake.row = { ...ROW, ship_by: "own", fee_open: true, delivery_fee: "0.000" };
    expect((await linkView()).data.feeOpen).toBe(true);
    fake.row = { ...ROW, ship_by: "own", fee_open: null, delivery_fee: "0.000" };
    expect((await linkView()).data.feeOpen).toBeUndefined();
    fake.row = ROW;
  });
});

/* a store that saved no pages has no return policy (they start empty); one live from before keeps Bastah's */
describe("the return policy on the customer's invoice when the store saved no pages", () => {
  it("none for a store of today, the template for one live before policies started empty", async () => {
    try {
      fake.since = new Date(Date.UTC(2026, 11, 20));
      expect((await linkView()).data.policy).toBeUndefined();
      fake.since = new Date(Date.UTC(2026, 10, 1));
      expect((await linkView()).data.policy).toContain("within 7 days");
      /* the store's own days, and none when its customers can't ask */
      fake.returns = { enabled: true, days: 14, except_ids: [], digital: false };
      expect((await linkView()).data.policy).toContain("within 14 days");
      fake.returns = { ...fake.returns, enabled: false };
      expect((await linkView()).data.policy).not.toMatch(/within \d+ days/);
    } finally {
      fake.since = null;
      fake.returns = null;
    }
  });
});

describe("the products on the invoice his customer opens", () => {
  it("are named in the invoice's language, their main name where they have none; the merchant's own sheet keeps the main names", async () => {
    const was = { invoice: fake.invoice, row: fake.row };
    const items = [{ id: 1, name: "هودي", nameEn: "Hoodie", qty: 1, price: 10 }, { id: 2, name: "قديم", qty: 1, price: 5 }];
    fake.row = { ...ROW, items };
    expect((await linkView()).data.items.map((x) => x.name)).toEqual(["Hoodie", "قديم"]);
    fake.invoice = { ...INVOICE, invoiceLang: "ar" };
    expect((await linkView()).data.items.map((x) => x.name)).toEqual(["هودي", "قديم"]);
    Object.assign(fake, was);
  });
});
