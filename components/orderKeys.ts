import type { Lang } from "./content";
import { langOr } from "./langs";
import type { StoreLanguage } from "./storeEnglish";

/* The orders' statuses and what an invoice's settings are, apart from the dashboard's words (ordersContent.ts): the rules
   every page and the server share read only this */

export const STATUS_KEYS = ["pending", "processing", "shipping", "delivered", "cancelled", "refunded"] as const;
export type StatusKey = (typeof STATUS_KEYS)[number];

export type InvoiceSettings = {
  /* the invoice's title: empty is «فاتورة» / "Invoice" in the invoice's language */
  customTitle: string;
  /* the language he chose for it; "" while he chose none: the store's (invoiceIn) */
  invoiceLang: Lang | "";
  storeName: string;
  /* the seller's sales tax number, for stores registered for sales tax (digits only, may be empty); shown only with taxOn */
  taxOn: boolean;
  taxNumber: string;
  /* the store's logo, the thank-you note (its own words, or the default when empty) and the store's QR code */
  logo: boolean;
  thanks: boolean;
  thanksText: string;
  qr: boolean;
  image: boolean;
  description: boolean;
  zeroTax: boolean;
  summary: boolean;
  notes: boolean;
  policy: boolean;
  receiver: boolean;
  address: boolean;
  contact: boolean;
  /* the one status the invoice is sent at (processing, shipping or delivered), kept as a list of one */
  sendStatuses: StatusKey[];
  logoSize: number;
  logoPos: Pos;
  primaryBold: boolean;
  primaryColor: string;
  secondaryBold: boolean;
  secondaryColor: string;
  /* the watermark and the stamp, printed on the store's invoices while each is on: the picture (its address on Bastah's
     server, "/media/<id>", sent like every store picture, components/media.ts; picture data only while it could not be
     sent yet, or signed out), its opacity and (the stamp) its place. Diwan can switch both off for every store (platform
     setting invoice_marks). */
  watermarkOn: boolean;
  watermarkImage: string;
  watermarkOpacity: number;
  stampOn: boolean;
  stampImage: string;
  stampOpacity: number;
  stampPos: Pos;
};

/** The settings an invoice is drawn with: in the language he chose for it, else the store's one language, Arabic for a
    store in both */
export type ShownInvoice = InvoiceSettings & { invoiceLang: Lang };
export const invoiceIn = (s: InvoiceSettings, store: StoreLanguage): ShownInvoice => ({ ...s, invoiceLang: s.invoiceLang || langOr(store) });

/** Where the merchant's invoice settings are kept (synced to his account with his other store data, and read by the
    server for the invoice emails and their invoice page, server/invoiceEmails.ts) */
export const INVOICE_KEY = "seen-invoice";

export type Pos = "right" | "center" | "left";

/** The statuses an invoice can be sent at: one of these three (owner, 9 Dec: not awaiting payment or review, cancelled or refunded) */
export const INVOICE_SEND_AT = ["processing", "shipping", "delivered"] as const satisfies readonly StatusKey[];

export const defaultInvoice: InvoiceSettings = {
  customTitle: "",
  invoiceLang: "",
  storeName: "",
  taxOn: false,
  taxNumber: "",
  logo: true,
  thanks: true,
  thanksText: "",
  qr: true,
  image: true,
  description: true,
  zeroTax: false,
  summary: true,
  notes: true,
  policy: true,
  receiver: false,
  address: false,
  contact: true,
  sendStatuses: ["delivered"],
  logoSize: 30,
  logoPos: "center",
  primaryBold: true,
  primaryColor: "#000000",
  secondaryBold: false,
  secondaryColor: "#000000",
  watermarkOn: false,
  watermarkImage: "",
  watermarkOpacity: 69,
  stampOn: false,
  stampImage: "",
  stampOpacity: 30,
  stampPos: "left",
};
