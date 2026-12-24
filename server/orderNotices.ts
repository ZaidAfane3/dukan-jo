import { storeHome } from "@/components/campaignRules";
import {
  cleanNoticeText, fillNotice, NOTICE_ON_DEFAULT, NOTICE_STEPS, noticeStep, noticeTooLong, noticeWay, noticeWordsFor, STEP_OF_STATUS,
  type NoticeLong, type NoticeStep, type NoticeText,
} from "@/components/orderNoticeRules";
import { reserveTry } from "./auth";
import { shopOf } from "./campaigns";
import { emailKey, seal } from "./crypto";
import { db } from "./db";
import { isDev } from "./devMail";
import { emailOn, type Email } from "./email";
import { firstName, nextLaterLine, orderNo, orderNoticeFrame } from "./emailWords";
import { nextCodeComes } from "./nextOrderCodes";
import { orderForEmail } from "./orderEmailData";
import { orderMailLine } from "./orderMail";
import { returnLinkFor } from "./returns";
import { text } from "./rowValues";
import { readSetting } from "./settings";
import { langOr } from "@/components/langs";
import { inboxKey } from "@/components/safeOrder";

/* The emails a store's customer gets after each step of his order (the steps, their starting words and the rules of
   the merchant's texts: components/orderNoticeRules.ts). The merchant chooses them on Marketing > Customer notifications
   (GET/PUT /api/order-notices); Bastah's team turns each step on or off for every store in Diwan (platform setting
   order_notices). A step Diwan has off is not shown to the merchant, his saves of it are refused, and it is never sent.

   The «وصلنا طلبك» step ("received", owner 15 Dec 2026) is sent by orderReceivedSoon once a customer's order from the
   store's page is committed (server/storeOrders.ts placeStoreOrder), with the same rules below.
   Sending (orderNoticeSoon): called once an order's new status is committed (server/storeOrders.ts setStoreOrderStatus,
   server/shipOrders.ts markShipOrder). It never stops or slows the status change: the email waits its turn in a line of
   its own and is tried again when it is refused for now (server/orderMail.ts); «وصلنا طلبك» goes at once, then the same
   way. It goes when:
   - the status starts a step (STEP_OF_STATUS) and Diwan has that step on;
   - the merchant has it on (or never chose and it starts on);
   - the order has the customer's email, and the store isn't suspended;
   - it is not "out for delivery" for an order that isn't delivered (pickup, or nothing to deliver);
   - the order never got this step's email (store_order_notices_sent, claimed before sending, given back when it can never go);
   - the store is under Diwan's daily number of these emails (perDay; «وصلنا طلبك» counts apart from the other steps
     and the invoice, which share theirs, so orders anyone can place can't use up the emails of real ones);
   - for «وصلنا طلبك», its inbox got fewer than RECEIVED_INBOX_DAY of them in a day from all stores together. The order
     itself is in either way.
   It is one email in the language the customer ordered in (store_orders.lang; Arabic for orders from before), from the
   store's name, with his words (or the starting ones), the order under them (server/emailWords.ts orderNoticeFrame: the
   whole receipt on "confirmed", with a "Thank you ... for ordering from ..." heading; its number, products and total on
   the others; never the customer's phone or address), a button to the store, and the line saying why it came. In development without email set up, a line in the server's console says what would have
   been sent. Nothing is logged of the address or the text.

   Next-order codes (server/nextOrderCodes.ts; owner, 17 Dec 2026): an order placed while a next-order coupon ran gets
   its code once it is delivered. The «وصلنا طلبك» email of such an order says a code comes on delivery (while its coupon
   is still on: nextCodeComes). The code itself is never in these emails: it goes in an email of its own, within the
   hour after delivery, whether the "delivered" email is on or off (owner, 17 Dec 2026: server/nextCodeEmails.ts). */

type Saved = { on: boolean; text: NoticeText | null };
export type NoticeView = { step: NoticeStep; on: boolean; text: NoticeText };

const sealed = (s: string) => (s ? seal(s) : null);

/* the steps Diwan has on now */
async function allowedSteps(): Promise<{ steps: NoticeStep[]; perDay: number }> {
  const s = await readSetting("order_notices");
  return { steps: NOTICE_STEPS.filter((k) => s[k]), perDay: s.perDay };
}

/* the store's saved choices, per step (none: the starting choice and words) */
async function savedOf(accountId: string): Promise<Map<NoticeStep, Saved>> {
  const { rows } = await (await db()).query(`SELECT step, enabled, subject_ar, body_ar, subject_en, body_en FROM store_order_notices WHERE account_id = $1`, [accountId]);
  const out = new Map<NoticeStep, Saved>();
  for (const r of rows) {
    const step = noticeStep(r.step);
    if (!step) continue;
    /* cleaned again on the way out, as everything shown or sent is */
    const t = cleanNoticeText({ ar: { subject: text(r.subject_ar), body: text(r.body_ar) }, en: { subject: text(r.subject_en), body: text(r.body_en) } });
    const any = t.ar.subject || t.ar.body || t.en.subject || t.en.body;
    out.set(step, { on: r.enabled === true, text: any ? t : null });
  }
  return out;
}

const EMPTY: NoticeText = { ar: { subject: "", body: "" }, en: { subject: "", body: "" } };

/** The merchant's view: each step Diwan has on, whether it is on for his store, and his own words ("" = the starting
    words, which his page shows from components/orderNoticeRules.ts) */
export async function orderNoticesOf(accountId: string): Promise<NoticeView[]> {
  const [{ steps }, saved] = await Promise.all([allowedSteps(), savedOf(accountId)]);
  return steps.map((step) => {
    const s = saved.get(step);
    return { step, on: s ? s.on : NOTICE_ON_DEFAULT[step], text: s?.text ?? EMPTY };
  });
}

export type SaveNoticeResult =
  | { status: 200; body: { result: "ok"; notice: NoticeView } }
  | { status: 400; body: { result: "invalid" } | { result: "long"; long: NoticeLong[] } }
  /* Diwan has this step off: nothing is saved */
  | { status: 403; body: { result: "off" } };

/** Saves one step from { step, on?, text? }: `on` switches it, `text` ({ ar: { subject, body }, en: {...} }, plain text,
    cleaned; an empty box brings back the starting words) replaces his words. A text over its limit is refused, never
    cut ("long" with the boxes that are). */
export async function saveOrderNotice(accountId: string, body: Record<string, unknown>): Promise<SaveNoticeResult> {
  const step = noticeStep(body.step);
  const on = body.on;
  const hasText = body.text !== undefined;
  if (!step || (on !== undefined && typeof on !== "boolean") || (on === undefined && !hasText)) return { status: 400, body: { result: "invalid" } };
  if (!(await allowedSteps()).steps.includes(step)) return { status: 403, body: { result: "off" } };
  const t = hasText ? cleanNoticeText(body.text) : null;
  if (t) {
    const long = noticeTooLong(t);
    if (long.length) return { status: 400, body: { result: "long", long } };
  }
  /* a switch alone keeps his words; words alone keep the switch (a first save takes the step's starting choice) */
  const { rows } = await (await db()).query(
    `INSERT INTO store_order_notices (account_id, step, enabled, subject_ar, body_ar, subject_en, body_en)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (account_id, step) DO UPDATE SET
       enabled = CASE WHEN $8 THEN EXCLUDED.enabled ELSE store_order_notices.enabled END,
       subject_ar = CASE WHEN $9 THEN EXCLUDED.subject_ar ELSE store_order_notices.subject_ar END,
       body_ar = CASE WHEN $9 THEN EXCLUDED.body_ar ELSE store_order_notices.body_ar END,
       subject_en = CASE WHEN $9 THEN EXCLUDED.subject_en ELSE store_order_notices.subject_en END,
       body_en = CASE WHEN $9 THEN EXCLUDED.body_en ELSE store_order_notices.body_en END,
       updated_at = now()
     RETURNING enabled`,
    [
      accountId, step, typeof on === "boolean" ? on : NOTICE_ON_DEFAULT[step],
      sealed(t?.ar.subject ?? ""), sealed(t?.ar.body ?? ""), sealed(t?.en.subject ?? ""), sealed(t?.en.body ?? ""),
      typeof on === "boolean", !!t,
    ],
  );
  const saved = (await savedOf(accountId)).get(step);
  return { status: 200, body: { result: "ok", notice: { step, on: rows[0]?.enabled === true, text: saved?.text ?? EMPTY } } };
}

/** Sends the customer the email of the step this new status starts, if any (see the top of this file). Never throws and
    never waits: call it once the status change is committed. */
export function orderNoticeSoon(accountId: string | number, orderId: string | number, status: string): void {
  const step = STEP_OF_STATUS[status];
  if (!step) return;
  void claimOrderNotice(String(accountId), String(orderId), step).then((c) => (c ? line.go() : undefined)).catch((e) => console.error(`[order notices] ${step} could not be sent:`, (e as Error)?.message ?? e));
}

/** Sends the customer the «وصلنا طلبك» email of an order he just placed on the store's page (the "received" step), to
    the email he gave, if any, with the same rules as the other steps. Never throws and never waits: call it once the
    order is committed (or corrected, its claim taken back: server/storeOrders.ts placeStoreOrder). */
export function orderReceivedSoon(accountId: string | number, orderId: string | number): void {
  void (async () => {
    const c = await claimOrderNotice(String(accountId), String(orderId), "received", true);
    /* one that can never go takes nothing of the day */
    if (c && !(await line.sendNow(c.claimed))) c.back();
  })().catch((e) => console.error("[order notices] received could not be sent:", (e as Error)?.message ?? e));
}

/* the day's allowance a step's email takes from. «وصلنا طلبك» has one of its own (the same number): it goes for every
   order a stranger can place from the store's page, so a flood of those can't use up the one the later steps and the
   invoice share. */
const dayKey = (accountId: string, step: NoticeStep) => (step === "received" ? `order-received-shop:${accountId}` : `order-notice-shop:${accountId}`);

/* The most «وصلنا طلبك» emails one inbox gets in a day from all stores together: it goes at once to an address nobody
   checked, so orders placed in many stores can't flood a stranger's mailbox (one store's own limit is in
   app/api/public/store/[slug]/orders). By the inbox it lands in, whatever "+tag" or dots were typed. */
const RECEIVED_INBOX_DAY = 10;
const inboxDay = (to: string) => reserveTry(`order-received-inbox:${emailKey(inboxKey(to))}`, RECEIVED_INBOX_DAY, 24 * 60);

/* what a step's email of this order needs, or null when it is not sent: the rules at the top of this file, but the two
   that take something (the day's allowance and the once-per-order claim). The sending and orderNoticeGoes both ask it. */
async function noticeReady(accountId: string, orderId: string, step: NoticeStep) {
  if (!emailOn() && !isDev()) return null;
  const { steps, perDay } = await allowedSteps();
  const saved = (await savedOf(accountId)).get(step);
  /* the step's own email is on (Diwan and the merchant) */
  const on = steps.includes(step) && (saved ? saved.on : NOTICE_ON_DEFAULT[step]);
  if (!on) return null;
  const pool = await db();
  const shop = await shopOf(pool, accountId);
  if (!shop || shop.status === "suspended") return null;
  const o = await orderForEmail(pool, accountId, { id: orderId }, shop.store, "customer");
  const to = o?.email ?? "";
  if (!o || !to) return null;
  /* nothing goes out for delivery when the customer picks it up, or nothing is delivered */
  const way = noticeWay(o);
  if (step === "shipping" && way !== "delivery") return null;
  return { perDay, saved, pool, shop, o, to, way };
}

/** Whether changing the order to this status emails its customer: the same rules as the sending, taking nothing (the
    confirm box on the Orders page says so before the merchant agrees) */
export async function orderNoticeGoes(accountId: string, orderId: string, status: string): Promise<boolean> {
  const step = Object.hasOwn(STEP_OF_STATUS, status) ? STEP_OF_STATUS[status] : null;
  if (!step || !/^\d{1,18}$/.test(orderId)) return false;
  const r = await noticeReady(accountId, orderId, step);
  if (!r) return false;
  if ((await r.pool.query(`SELECT 1 FROM store_order_notices_sent WHERE order_id = $1 AND step = $2`, [orderId, step])).rows.length) return false;
  const back = reserveTry(dayKey(accountId, step), r.perDay, 24 * 60);
  back?.();
  return !!back;
}

/* this step's email of this order claimed, or null when it is not sent. `now`: it doesn't wait in line. */
async function claimOrderNotice(accountId: string, orderId: string, step: NoticeStep, now = false) {
  const ready = await noticeReady(accountId, orderId, step);
  if (!ready) return null;
  const { perDay, to } = ready;
  /* the day's allowance first, then the claim: two changes at once can't both send, and a refused one takes nothing */
  const backShop = reserveTry(dayKey(accountId, step), perDay, 24 * 60);
  if (!backShop) return (console.warn(`[order notices] store ${accountId} reached its ${perDay} order emails for the day`), null);
  const backInbox = step === "received" ? inboxDay(to) : () => {};
  if (!backInbox) {
    backShop();
    console.warn(`[order notices] an inbox reached its ${RECEIVED_INBOX_DAY} "received" emails for the day (store ${accountId})`);
    return null;
  }
  const back = () => (backShop(), backInbox());
  /* the step's own email, once per order */
  const claimed = await line.claim(accountId, orderId, step, now);
  if (!claimed) return (back(), null);
  return { claimed, back };
}

/* the step's email as the order and the merchant's words are now, or null when it is not to go any more */
async function noticeEmail(accountId: string, orderId: string, step: NoticeStep): Promise<Email | null> {
  const ready = await noticeReady(accountId, orderId, step);
  if (!ready) return null;
  const { saved, pool, shop, o, to, way } = ready;
  const lang = langOr(o.lang);
  const words = noticeWordsFor(step, saved?.text ?? null, lang, way);
  const first = firstName(o.name) || (lang === "ar" ? "عميلنا" : "there");
  /* the number kept left to right, so an Arabic sentence shows "#1042" and not "1042#" */
  const fill = (s: string) => fillNotice(s, { name: first, order: orderNo(o.number), store: shop.store });
  const frame = orderNoticeFrame(lang, step, o);
  const subject = fill(words.subject);
  /* «وصلنا طلبك» of an order placed while a next-order coupon ran: a line saying its code comes once it is delivered */
  const later = step === "received" ? await nextCodeLater(pool, accountId, orderId) : false;
  /* the "delivered" email: the private link to this order's return page, while the store takes requests (a failure only
     leaves the link out: the store's page opens it with a code too) */
  const ret = step === "delivered" && emailOn() ? await returnLinkFor(accountId, orderId, shop.slug).catch(() => null) : null;
  return {
    to,
    lang,
    subject,
    heading: frame.heading ?? subject,
    text: fill(words.body) + (later ? `\n\n${nextLaterLine(lang)}` : ""),
    receipt: frame.receipt,
    sender: shop.store,
    contact: storeHome(shop.slug),
    button: { label: frame.button, url: storeHome(shop.slug) },
    foot: { lang, text: frame.foot, ...(ret ? { link: { label: lang === "ar" ? "تريد إرجاع منتج؟ اطلب الإرجاع من هنا" : "Want to return a product? Ask from here", url: ret.url } } : {}) },
  };
}

/* the status that starts a step («وصلنا طلبك»: the order as it was placed) */
const STATUS_OF_STEP: Record<string, string> = { received: "pending", ...Object.fromEntries(Object.entries(STEP_OF_STATUS).map(([status, step]) => [step, status])) };
const line = orderMailLine({ table: "store_order_notices_sent", what: "step", log: "order notices", stage: (s) => STATUS_OF_STEP[s] ?? "", email: async (a, o, s) => ((step) => (step ? noticeEmail(a, o, step) : null))(noticeStep(s)) });
/** Sends the steps' emails that wait in line (every minute: instrumentation.ts) */
export const sweepOrderNotices = line.sweep;

/* whether the order was placed while a next-order coupon ran and it is still on (its code comes once it is delivered) */
async function nextCodeLater(pool: Awaited<ReturnType<typeof db>>, accountId: string, orderId: string): Promise<boolean> {
  const { rows } = await pool.query(`SELECT next_coupon FROM store_orders WHERE id = $1 AND account_id = $2`, [orderId, accountId]);
  return nextCodeComes(pool, accountId, typeof rows[0]?.next_coupon === "string" ? rows[0].next_coupon : null);
}
