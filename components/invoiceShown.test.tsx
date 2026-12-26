/* The customer's invoice link holds only what the sheet draws with the merchant's switches (invoiceShown.ts): the page's
   source has all it was given. And the sheet is drawn exactly as from the whole order. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({ invoice: {} as Record<string, unknown>, marks: true, taxNumber: null as string | null, shipBy: "dukkan" }));
vi.mock("@/server/crypto", () => ({ blind: (s: string) => "f".repeat(64) + s.length.toString(16).padStart(4, "0") }));
vi.mock("@/server/settings", async () => {
  const { SETTING_DEFAULTS } = await import("@/components/diwan/platformSettings");
  return {
    readSettings: async () => ({ ...SETTING_DEFAULTS, invoice_emails: { ...SETTING_DEFAULTS.invoice_emails, on: true, days: 30 }, invoice_marks: { on: fake.marks } }),
    readSetting: async (k: keyof typeof SETTING_DEFAULTS) => SETTING_DEFAULTS[k],
  };
});
const setup = { name: "S", slug: "s", description: "", phone: "791112223", pays: ["cash"], pickup: true, shipping: { mode: "seen", kind: 0, name: "", phone: "", city: "Amman", address: "HOME 7", fee: 2 } };
vi.mock("@/server/db", () => ({
  db: async () => ({
    query: async (sql: string) => {
      if (/FROM shops/.test(sql)) return { rows: [{ slug: "s", name: "S", status: "active" }] };
      if (/FROM store_data/.test(sql)) return { rows: [{ key: "seen-invoice", value: JSON.stringify(fake.invoice) }, { key: "seen-setup", value: JSON.stringify(setup) }] };
      if (/FROM store_orders/.test(sql))
        return { rows: [{ number: 5, created_at: new Date(), status: "delivered", items: [{ id: 1, name: "Oud", qty: 2, price: 5, size: "SIZEXL", image: "/media/pic", vatBp: 1600 }], subtotal: 10, discount: 1, delivery_fee: 2, total: 11, fulfil: "delivery", ship_by: fake.shipBy, payment_method: "cash", customer_name: "Ali", city: "Amman", address: "STREET 9", notes: "NOTEA", delivery_note: "NOTEB", tax_number: fake.taxNumber }] };
      return { rows: [] };
    },
  }),
}));

import { invoiceForLink, invoiceToken, type InvoiceView } from "@/server/invoiceEmails";
import { InvoiceSheet, type SheetData } from "./InvoiceSheet";
import { shownInvoiceSettings, shownSheet } from "./invoiceShown";
import { invoiceIn } from "./orderKeys";
import { cleanInvoice } from "./records";

const face = { name: "S", logo: { kind: "letter", sample: "shop", image: "" } as never, color: "#000000", url: "https://bastah.co/s" };
const draw = (s: unknown, data: SheetData, marks: boolean) => renderToStaticMarkup(createElement(InvoiceSheet, { s: s as never, data, marks, store: face }));
const link = async (): Promise<InvoiceView> => {
  const v = await invoiceForLink(invoiceToken("7", "99"));
  if (!("data" in v)) throw new Error(v.why);
  return v;
};
beforeEach(() => Object.assign(fake, { invoice: {}, marks: true, taxNumber: null, shipBy: "dukkan" }));

it("each switch that is off keeps its part out of the link, and on it is there", async () => {
  const parts: [string, string[]][] = [["address", ["HOME 7", "STREET"]], ["contact", ["791112223"]], ["notes", ["NOTEA", "NOTEB"]], ["image", ["/media/pic"]], ["description", ["SIZEXL"]]];
  for (const [key, words] of parts) {
    for (const on of [false, true]) {
      fake.invoice = { [key]: on };
      const sent = JSON.stringify(await link());
      for (const w of words) expect([key, on, w, sent.includes(w)]).toEqual([key, on, w, on]);
    }
  }
});

it("by default the pickup address stays on the server", async () => {
  expect(JSON.stringify(await link())).not.toContain("HOME 7");
});

it("a mark or a thank-you line switched off, by him or by Diwan, is not sent", async () => {
  const marks = { watermarkImage: "/media/AAAAAAAAAAAAAAAAAAAAAA", stampImage: "/media/BBBBBBBBBBBBBBBBBBBBBB", thanksText: "BYE" };
  const s = cleanInvoice({ ...marks, watermarkOn: true, stampOn: true, thanks: true });
  expect(shownInvoiceSettings(s, true)).toMatchObject({ watermarkImage: s.watermarkImage, stampImage: s.stampImage, thanksText: "BYE" });
  expect(shownInvoiceSettings(s, false)).toMatchObject({ watermarkImage: "", stampImage: "" });
  expect(shownInvoiceSettings({ ...s, watermarkOn: false, stampOn: false, thanks: false }, true)).toMatchObject({ watermarkImage: "", stampImage: "", thanksText: "" });
});

it("the sheet is drawn the same from the cut facts as from the whole ones, whatever is on", () => {
  const whole: SheetData = {
    invoiceNo: "5", orderNo: "5", date: "d", customer: "Ali", customerAddress: "STREET", receiver: "R", carrier: "C", weight: "1", eta: "2", method: "Cash", pay: "cash",
    items: [{ name: "Oud", qty: 2, price: 5, image: "/media/pic", desc: "XL" }, { name: "Box", qty: 1, price: 1 }],
    subtotal: 11, delivery: 2, discount: 1, discountNames: ["SALE"], vat: [{ bp: 1600, amount: 1.5 }], total: 12, note: "N", deliveryNote: "DN", policy: "P", phone: "07", storeAddress: "HOME",
  };
  const orders: SheetData[] = [whole, { ...whole, taxNumber: "111" }, { ...whole, taxNumber: "" }, { ...whole, vat: [{ bp: 0, amount: 0 }] }, { ...whole, vat: undefined }, { ...whole, noShip: true }, { ...whole, feeOpen: true }];
  const keys = ["address", "contact", "notes", "policy", "receiver", "image", "description", "summary", "zeroTax", "thanks", "taxOn", "watermarkOn", "stampOn", "qr", "logo"];
  const settings = [{}, Object.fromEntries(keys.map((k) => [k, true])), Object.fromEntries(keys.map((k) => [k, false])), ...keys.flatMap((k) => [{ [k]: true }, { [k]: false }])];
  settings.forEach((x, i) => orders.forEach((data, j) => {
    const marks = (i + j) % 2 === 0;
    const s = cleanInvoice({ qr: false, taxNumber: "999", thanksText: "T", watermarkImage: "data:image/png;base64,AAAA", stampImage: "data:image/png;base64,BBBB", ...x, invoiceLang: j % 2 ? "en" : "ar" });
    expect(draw(shownInvoiceSettings(s, marks), shownSheet(s, data), marks)).toBe(draw(s, data, marks));
  }));
}, 30_000);

it("a name that mixes Arabic, Latin letters and numbers keeps its own order on an invoice of the other language", () => {
  const name = "متجر 5th Avenue";
  const s = invoiceIn(cleanInvoice({ invoiceLang: "en", contact: true, address: true, receiver: true, notes: true, policy: true, thanks: true, thanksText: name, customTitle: name }), "ar");
  const data: SheetData = { invoiceNo: "5", orderNo: "5", date: "d", customer: name, customerAddress: name, receiver: name, carrier: name, storeAddress: name, note: name, deliveryNote: name, policy: name, items: [{ name, qty: 1, price: 1, desc: name }], subtotal: 1, delivery: 0, total: 1 };
  const html = renderToStaticMarkup(createElement(InvoiceSheet, { s, data, marks: false, store: { ...face, name } }));
  expect(html.split(name).length - 1).toBeGreaterThanOrEqual(12);
  expect(html.replaceAll(`<bdi>${name}</bdi>`, "")).not.toContain(name);
});
