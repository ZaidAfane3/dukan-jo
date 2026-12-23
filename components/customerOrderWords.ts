import type { NoticeWay } from "./orderNoticeRules";

/* What a customer reads about his order's status and its cash payment, by how it reaches him: brought to him, picked up
   from the store, or with nothing to deliver (codes, services). One place for the checkout, its thank-you page, his
   account, the invoice and the emailed receipt, so he reads the same words everywhere. */

type Words = Record<"ar" | "en", string>;
export type CustomerStatus = "pending" | "processing" | "shipping" | "delivered" | "cancelled" | "refunded";

/** Paying in cash */
export const CASH_WORDS: Record<NoticeWay, Words> = {
  delivery: { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
  pickup: { ar: "الدفع نقدًا عند الاستلام من المتجر", en: "Cash on pickup" },
  none: { ar: "الدفع نقدًا", en: "Cash" },
};

const STATUS_WORDS: Record<CustomerStatus, Words> = {
  pending: { ar: "بانتظار التأكيد", en: "Awaiting confirmation" },
  processing: { ar: "قيد التجهيز", en: "Preparing" },
  shipping: { ar: "خرج للتوصيل", en: "Out for delivery" },
  delivered: { ar: "تم التوصيل", en: "Delivered" },
  cancelled: { ar: "ملغي", en: "Cancelled" },
  refunded: { ar: "مسترجع", en: "Refunded" },
};
/* the steps whose usual words speak of a delivery (finished: as its email says it, orderNoticeRules.ts DONE) */
const DONE: Words = { ar: "مكتمل", en: "Complete" };
const OTHER_WAYS: Record<Exclude<NoticeWay, "delivery">, Partial<Record<CustomerStatus, Words>>> = {
  pickup: { shipping: { ar: "جاهز للاستلام من المتجر", en: "Ready for pickup" }, delivered: DONE },
  none: { shipping: STATUS_WORDS.processing, delivered: DONE },
};
export const isCustomerStatus = (v: unknown): v is CustomerStatus => typeof v === "string" && Object.hasOwn(STATUS_WORDS, v);
/** An order's status, for its customer */
export const statusWord = (status: CustomerStatus, way: NoticeWay, lang: "ar" | "en"): string => ((way !== "delivery" && OTHER_WAYS[way][status]) || STATUS_WORDS[status])[lang];
