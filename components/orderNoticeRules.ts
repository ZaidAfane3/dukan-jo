import { cleanLine, cleanLines, noTags } from "./safe";
import { isObj } from "./isObj";

/* The emails a store's customer gets after each step of his order (Marketing > Customer notifications,
   components/CustomerEmails.tsx; sent by server/orderNotices.ts). Plain TypeScript with no browser or server APIs: the
   merchant's page and the server use the same steps, starting words, limits and cleaning.

   Five steps. The first goes the moment the customer places his order (owner, 15 Dec 2026: «وصلنا طلبك»):
   - received:  the order came in from the store's page (server/storeOrders.ts placeStoreOrder, once it is saved);
   the other four, as the mock-up names them, are each started by the order's status on the merchant's Orders page (or
   by Bastah Ship marking it delivered in Diwan):
   - confirmed: the order moves to Processing (the merchant confirmed it);
   - shipping:  it moves to Out for delivery (not sent for pickup orders, or orders with nothing to deliver);
   - delivered: it moves to Delivered (the email also asks how it went: the "+ review" of the mock-up);
   - refund:    it moves to Refunded.
   Each goes once per order: moving an order back and forth never sends a step twice.

   The merchant switches each one on or off and may write his own subject and message, in Arabic and in English. A box
   he leaves empty uses the starting words below. The customer gets the language he ordered in (an email is never in two
   languages: owner decision 2026-11-24). Bastah's team turns each step on or off for every store in Diwan > Platform
   settings (platform setting order_notices). */

export const NOTICE_STEPS = ["received", "confirmed", "shipping", "delivered", "refund"] as const;
export type NoticeStep = (typeof NOTICE_STEPS)[number];
export const noticeStep = (v: unknown): NoticeStep | null => ((NOTICE_STEPS as readonly unknown[]).includes(v) ? (v as NoticeStep) : null);

/** The order status that sends each step (components/ordersContent.ts STATUS_KEYS); "received" is sent by placing the
    order, never by a status */
export const STEP_OF_STATUS: Readonly<Record<string, NoticeStep>> = { processing: "confirmed", shipping: "shipping", delivered: "delivered", refunded: "refund" };

/** On or off for a store that never chose (the mock-up: the first three on, the refund email off) */
export const NOTICE_ON_DEFAULT: Record<NoticeStep, boolean> = { received: true, confirmed: true, shipping: true, delivered: true, refund: false };

export type NoticeWords = { subject: string; body: string };
export type NoticeText = { ar: NoticeWords; en: NoticeWords };

/** The most characters of the merchant's subject and message, per language */
export const NOTICE_MAX = { subject: 120, body: 1000 };

/* The words he can put in his texts, filled in for each order: the customer's first name, the order's number (#1046) and
   the store's name. Each has an Arabic and an English spelling, and both work in either language. */
export const NOTICE_TOKENS = {
  name: { ar: "{الاسم}", en: "{name}" },
  order: { ar: "{رقم_الطلب}", en: "{order}" },
  store: { ar: "{المتجر}", en: "{store}" },
} as const;
export type NoticeToken = keyof typeof NOTICE_TOKENS;

/** A word button pressed: the box's new text and where its cursor goes. An empty box shows the ready text, so the word
    goes at the end of that, never at the cursor of the empty box (its start: "{name}Hi {name}"). */
export function withWord(own: string, ready: string, at: number, word: string): { text: string; at: number } {
  if (!own) {
    const text = `${ready.trimEnd()} ${word}`.trimStart();
    return { text, at: text.length };
  }
  const pos = Math.min(at, own.length);
  return { text: own.slice(0, pos) + word + own.slice(pos), at: pos + word.length };
}

/** The starting words of each step, used where the merchant wrote none (and shown in his editor until he does) */
export const NOTICE_DEFAULTS: Record<NoticeStep, NoticeText> = {
  received: {
    ar: { subject: "وصلنا طلبك {رقم_الطلب}", body: "مرحبًا {الاسم}،\nوصلنا طلبك {رقم_الطلب}، وسيراجعه المتجر ويتواصل معك لتأكيده قريبًا.\nشكرًا لتسوّقك من {المتجر}." },
    en: { subject: "We received your order {order}", body: "Hi {name},\nWe've received your order {order}. The store will review it and contact you to confirm it soon.\nThank you for shopping at {store}." },
  },
  confirmed: {
    ar: { subject: "تم تأكيد طلبك {رقم_الطلب}", body: "مرحبًا {الاسم}،\nأكّدنا طلبك {رقم_الطلب} وبدأنا تجهيزه، وسنخبرك حين يخرج للتوصيل.\nشكرًا لتسوّقك من {المتجر}." },
    en: { subject: "Your order {order} is confirmed", body: "Hi {name},\nWe've confirmed your order {order} and started getting it ready. We'll tell you when it's on its way.\nThank you for shopping at {store}." },
  },
  shipping: {
    ar: { subject: "طلبك {رقم_الطلب} في الطريق إليك", body: "مرحبًا {الاسم}،\nخرج طلبك {رقم_الطلب} للتوصيل وسيصلك قريبًا.\nأبقِ هاتفك قريبًا ليتواصل معك المندوب." },
    en: { subject: "Your order {order} is on its way", body: "Hi {name},\nYour order {order} is out for delivery and will reach you soon.\nKeep your phone close so the courier can reach you." },
  },
  delivered: {
    ar: { subject: "وصل طلبك {رقم_الطلب}", body: "مرحبًا {الاسم}،\nوصلك طلبك {رقم_الطلب}، ونتمنى أن ينال إعجابك.\nيسعدنا أن نعرف رأيك فيه: زر متجرنا وأخبرنا كيف كانت تجربتك." },
    en: { subject: "Your order {order} was delivered", body: "Hi {name},\nYour order {order} has arrived. We hope you love it.\nWe'd like to know what you think: visit our store and tell us how it went." },
  },
  refund: {
    ar: { subject: "أعدنا مبلغ طلبك {رقم_الطلب}", body: "مرحبًا {الاسم}،\nأعدنا إليك مبلغ طلبك {رقم_الطلب}. قد يستغرق ظهوره بضعة أيام حسب طريقة الدفع.\nإن كان لديك أي سؤال، تواصل مع {المتجر}." },
    en: { subject: "Your order {order} was refunded", body: "Hi {name},\nWe've refunded your order {order}. It may take a few days to show, depending on how you paid.\nIf you have any question, contact {store}." },
  },
};

/** How an order reaches its customer, as far as its emails' starting words go: brought to him, picked up from the store,
    or with nothing to deliver (server/orderNotices.ts sends the last two no "out for delivery" email) */
export type NoticeWay = "delivery" | "pickup" | "none";
export const noticeWay = (o: { fulfil?: string | null; shipBy?: string | null }): NoticeWay =>
  /* (nothing to deliver first: older orders of only codes or services were kept as a pickup when he had picked it) */
  o.shipBy === "none" ? "none" : o.fulfil === "pickup" || o.shipBy === "pickup" ? "pickup" : "delivery";

/* the finished order's words when nothing was delivered: picked up, or nothing to deliver */
const DONE: NoticeText = {
  ar: { subject: "اكتمل طلبك {رقم_الطلب}", body: "مرحبًا {الاسم}،\nاكتمل طلبك {رقم_الطلب}، ونتمنى أن ينال إعجابك.\nيسعدنا أن نعرف رأيك فيه: زر متجرنا وأخبرنا كيف كانت تجربتك." },
  en: { subject: "Your order {order} is complete", body: "Hi {name},\nYour order {order} is complete. We hope you love it.\nWe'd like to know what you think: visit our store and tell us how it went." },
};
/** The starting words of an order nobody delivers, for the steps whose usual ones (NOTICE_DEFAULTS) speak of a delivery */
export const NOTICE_WAY_DEFAULTS: Record<Exclude<NoticeWay, "delivery">, Partial<Record<NoticeStep, NoticeText>>> = {
  pickup: {
    confirmed: {
      ar: { subject: NOTICE_DEFAULTS.confirmed.ar.subject, body: "مرحبًا {الاسم}،\nأكّدنا طلبك {رقم_الطلب} وبدأنا تجهيزه لتستلمه من المتجر.\nشكرًا لتسوّقك من {المتجر}." },
      en: { subject: NOTICE_DEFAULTS.confirmed.en.subject, body: "Hi {name},\nWe've confirmed your order {order} and started getting it ready for you to pick up from the store.\nThank you for shopping at {store}." },
    },
    delivered: DONE,
  },
  none: {
    confirmed: {
      ar: { subject: NOTICE_DEFAULTS.confirmed.ar.subject, body: "مرحبًا {الاسم}،\nأكّدنا طلبك {رقم_الطلب} وبدأنا تجهيزه.\nشكرًا لتسوّقك من {المتجر}." },
      en: { subject: NOTICE_DEFAULTS.confirmed.en.subject, body: "Hi {name},\nWe've confirmed your order {order} and started getting it ready.\nThank you for shopping at {store}." },
    },
    delivered: DONE,
  },
};

/* room for a text over the limit to be kept long enough to be refused, never quietly cut */
const ROOM = 2;

/** His texts as they are kept: plain text (the email shows it as text, never as HTML), a one-line subject and a message
    of paragraphs, cleaned like his other texts and never cut (`noticeTooLong` says what is over). "" = the starting words. */
export function cleanNoticeText(v: unknown): NoticeText {
  const o = isObj(v) ? v : {};
  /* a whole tag pasted in (<b>, <script>…</script>) goes, not just its brackets, so no "b…/b" is left in his words */
  const one = (x: unknown): NoticeWords => {
    const w = isObj(x) ? x : {};
    return { subject: cleanLine(noTags(w.subject), NOTICE_MAX.subject * ROOM), body: cleanLines(noTags(w.body), NOTICE_MAX.body * ROOM) };
  };
  return { ar: one(o.ar), en: one(o.en) };
}

export type NoticeLong = { lang: "ar" | "en"; field: "subject" | "body" };
/** The boxes over their limit */
export const noticeTooLong = (t: NoticeText): NoticeLong[] =>
  (["ar", "en"] as const).flatMap((lang) => (["subject", "body"] as const).filter((field) => t[lang][field].length > NOTICE_MAX[field]).map((field) => ({ lang, field })));

/** One language's words as they go out: his where he wrote them, else the starting ones for how the order reaches him */
export const noticeWordsFor = (step: NoticeStep, saved: NoticeText | null, lang: "ar" | "en", way: NoticeWay = "delivery"): NoticeWords => {
  const start = ((way !== "delivery" && NOTICE_WAY_DEFAULTS[way][step]) || NOTICE_DEFAULTS[step])[lang];
  return { subject: saved?.[lang].subject || start.subject, body: saved?.[lang].body || start.body };
};

/** A text with its words filled in for one order (both spellings of each word) */
export function fillNotice(s: string, v: Record<NoticeToken, string>): string {
  let out = s;
  for (const k of Object.keys(NOTICE_TOKENS) as NoticeToken[]) out = out.split(NOTICE_TOKENS[k].ar).join(v[k]).split(NOTICE_TOKENS[k].en).join(v[k]);
  return out;
}
