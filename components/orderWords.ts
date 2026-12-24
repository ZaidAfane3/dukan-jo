import type { NoticeWay } from "./orderNoticeRules";

/* The words of an order: its status, how it is paid and how it reaches the customer. One place for the merchant's pages
   (Orders, home, Reports and their files, the Wallet), Diwan, the bell, the checkout and its thank-you page, the customer's
   account, the invoice and the emails, so everyone reads the same words everywhere (sharedRules.test.ts). */

type Words = Record<"ar" | "en", string>;
export type OrderStatus = "pending" | "processing" | "shipping" | "delivered" | "cancelled" | "refunded";

/* ---------- paying ---------- */

/** Paying in cash, by how the order reaches him */
export const CASH_WORDS: Record<NoticeWay, Words> = {
  delivery: { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
  pickup: { ar: "الدفع نقدًا عند الاستلام من المتجر", en: "Cash on pickup" },
  none: { ar: "الدفع نقدًا", en: "Cash" },
};
/** The ways to pay (cash: brought to him, the usual way) */
export const PAY_WORDS: Record<"cash" | "cliq" | "card", Words> = {
  cash: CASH_WORDS.delivery,
  cliq: { ar: "كليك", en: "CliQ" },
  card: { ar: "بطاقة", en: "Card" },
};
/** How an order is paid when nobody chose or kept a way */
export const PAY_UNKNOWN: Words = { ar: "غير مسجّلة", en: "Not recorded" };
export const payWord = (pay: keyof typeof PAY_WORDS, way: NoticeWay, lang: "ar" | "en"): string => (pay === "cash" ? CASH_WORDS[way] : PAY_WORDS[pay])[lang];

/** What comes next once an order paid by CliQ is in, while Diwan wrote no line of its own (the thank-you, his account) */
export const CLIQ_SENT: Words = { ar: "سيرسل لك المتجر اسم كليك الخاص به للدفع.", en: "The store will send you its CliQ alias to pay." };

/** How a new order is paid, inside a sentence (the bell and its email): a cash order is a real order, a card or CliQ one
    waits for the customer to pay the merchant. Never "a test order" (NOTIF-007). "" when it isn't known. */
export function howPaid(pay: string | undefined, fulfil: string | undefined, lang: "ar" | "en"): string {
  if (pay === "cash") {
    const w = CASH_WORDS[fulfil === "pickup" || fulfil === "none" ? fulfil : "delivery"];
    return lang === "ar" ? w.ar : w.en.toLowerCase();
  }
  if (pay === "cliq") return lang === "ar" ? "بانتظار الدفع عبر كليك" : "awaiting payment by CliQ";
  if (pay === "card") return lang === "ar" ? "بانتظار الدفع بالبطاقة" : "awaiting payment by card";
  return "";
}

/* ---------- reaching him ---------- */

/** How an order reaches the customer, as the merchant's reports and their files name it */
export const WAY_WORDS: Record<"dukkan" | "own" | "pickup" | "nothing" | "none", Words> = {
  dukkan: { ar: "شحن بسطة", en: "Bastah Ship" },
  own: { ar: "مندوبك الخاص", en: "Your own courier" },
  pickup: { ar: "استلام من المتجر", en: "Pickup from the store" },
  nothing: { ar: "لا شيء للتوصيل", en: "Nothing to deliver" },
  none: { ar: "لم تُختر بعد", en: "Not chosen yet" },
};
/** Bastah Ship's own delivery state, in Diwan */
export const SHIP_STATE_WORDS: Record<"waiting" | "delivered" | "failed", Words> = {
  waiting: { ar: "بانتظار التوصيل", en: "To deliver" },
  delivered: { ar: "تم التوصيل", en: "Delivered" },
  failed: { ar: "لم يُسلَّم", en: "Not delivered" },
};

/** Whether an order still shows where Bastah Ship is with it: one cancelled or refunded waits for no delivery */
export const shipShown = (status: OrderStatus, ship: keyof typeof SHIP_STATE_WORDS): boolean => ship !== "waiting" || (status !== "cancelled" && status !== "refunded");

/* ---------- its status ---------- */

const STATUS_WORDS: Record<OrderStatus, Words> = {
  pending: { ar: "بانتظار التأكيد", en: "Awaiting confirmation" },
  processing: { ar: "قيد التجهيز", en: "Preparing" },
  shipping: { ar: "خرج للتوصيل", en: "Out for delivery" },
  delivered: { ar: "تم التوصيل", en: "Delivered" },
  cancelled: { ar: "ملغى", en: "Cancelled" },
  refunded: { ar: "مسترجع", en: "Refunded" },
};
/* the steps whose usual words speak of a delivery (finished: as its email says it, orderNoticeRules.ts DONE) */
const DONE: Words = { ar: "مكتمل", en: "Complete" };
const OTHER_WAYS: Record<Exclude<NoticeWay, "delivery">, Partial<Record<OrderStatus, Words>>> = {
  pickup: { shipping: { ar: "جاهز للاستلام من المتجر", en: "Ready for pickup" }, delivered: DONE },
  none: { shipping: STATUS_WORDS.processing, delivered: DONE },
};
export const isOrderStatus = (v: unknown): v is OrderStatus => typeof v === "string" && Object.hasOwn(STATUS_WORDS, v);
/** An order's status, for its customer */
export const statusWord = (status: OrderStatus, way: NoticeWay, lang: "ar" | "en"): string => ((way !== "delivery" && OTHER_WAYS[way][status]) || STATUS_WORDS[status])[lang];
/** An order's statuses for the merchant (and Diwan): a new order is «جديد» */
export const merchantStatuses = (lang: "ar" | "en") =>
  Object.fromEntries(Object.entries({ ...STATUS_WORDS, pending: { ar: "جديد", en: "New" } }).map(([k, w]) => [k, w[lang]])) as Record<OrderStatus, string>;
