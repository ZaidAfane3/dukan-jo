import { storeHome } from "@/components/campaignRules";
import {
  cleanNoticeText, fillNotice, NOTICE_ON_DEFAULT, NOTICE_STEPS, noticeStep, noticeTooLong, noticeWordsFor, STEP_OF_STATUS,
  type NoticeLong, type NoticeStep, type NoticeText,
} from "@/components/orderNoticeRules";
import { reserveTry } from "./auth";
import { shopOf } from "./campaigns";
import { seal } from "./crypto";
import { db } from "./db";
import { emailOn, sendEmail } from "./email";
import { nextCodeEmail, nextCodeLine, nextLaterLine, orderNo, orderNoticeFrame } from "./emailWords";
import { nextCodeComes, nextCodeOfOrder } from "./nextOrderCodes";
import { orderForEmail } from "./orderEmailData";
import { readSetting } from "./settings";

/* The emails a store's customer gets after each step of his order (the steps, their starting words and the rules of
   the merchant's texts: components/orderNoticeRules.ts). The merchant chooses them on Marketing > Customer notifications
   (GET/PUT /api/order-notices); Bastah's team turns each step on or off for every store in Diwan (platform setting
   order_notices). A step Diwan has off is not shown to the merchant, his saves of it are refused, and it is never sent.

   The «وصلنا طلبك» step ("received", owner 15 Dec 2026) is sent by orderReceivedSoon once a customer's order from the
   store's page is committed (server/storeOrders.ts placeStoreOrder), with the same rules below.
   Sending (orderNoticeSoon): called once an order's new status is committed (server/storeOrders.ts setStoreOrderStatus,
   server/shipOrders.ts markShipOrder). It never stops or slows the status change: the email goes out after, and a
   failure is only logged. It goes when:
   - the status starts a step (STEP_OF_STATUS) and Diwan has that step on;
   - the merchant has it on (or never chose and it starts on);
   - the order has the customer's email, and the store isn't suspended;
   - it is not "out for delivery" for an order that isn't delivered (pickup, or nothing to deliver);
   - the order never got this step's email (store_order_notices_sent, claimed before sending, given back on failure);
   - the store is under Diwan's daily number of these emails (perDay; «وصلنا طلبك» counts apart from the other steps
     and the invoice, which share theirs, so orders anyone can place can't use up the emails of real ones).
   It is one email in the language the customer ordered in (store_orders.lang; Arabic for orders from before), from the
   store's name, with his words (or the starting ones), the order under them (server/emailWords.ts orderNoticeFrame: the
   whole receipt on "confirmed", with a "Thank you ... for ordering from ..." heading; its number, products and total on
   the others; never the customer's phone or address), a button to the store, and the line saying why it came. In development without email set up, a line in the server's console says what would have
   been sent. Nothing is logged of the address or the text.

   Next-order codes (server/nextOrderCodes.ts; owner, 17 Dec 2026): an order placed while a next-order coupon ran gets
   its code once it is delivered. The «وصلنا طلبك» email of such an order says a code comes on delivery (while its coupon
   is still on: nextCodeComes); the "delivered" email gives the code. The code is sent ONCE per order, whatever email
   carries it: every email with the code claims "next-code" in store_order_notices_sent (the "delivered" email with it
   claims both). It goes only while it can be used (nextOrderCodes.ts usableNextCode, through nextCodeOfOrder). When no
   "delivered" email carries it (that step off, or already sent before the code was made: a card or CliQ order paid
   after delivery, or delivered again later), it goes alone, in a short email of its own (emailWords.ts nextCodeEmail)
   under the same daily number: right after the delivered mark (orderNoticeSoon), or after a code made without one
   (nextCodeSoon: confirmStoreOrderPayment, a repeat delivered mark). */

/* OWNER DECISION PENDING (17 Dec 2026): whether the next-order code still goes, in its short email of its own, when the
   store (or Diwan) has the "delivered" email off. Today it goes (true). This is the one place that decides it. */
const CODE_GOES_WITH_DELIVERED_OFF = true;

type Saved = { on: boolean; text: NoticeText | null };
export type NoticeView = { step: NoticeStep; on: boolean; text: NoticeText };

const isDev = () => process.env.NODE_ENV !== "production";
/* what the development console shows of the address: enough to tell tries apart */
const masked = (to: string) => `${to.split("@")[0]?.slice(0, 1) ?? ""}…@${to.split("@")[1] ?? ""}`;
const text = (v: unknown) => (v == null ? "" : String(v));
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
  void sendOrderNotice(String(accountId), String(orderId), step).catch((e) => console.error(`[order notices] ${step} could not be sent:`, (e as Error)?.message ?? e));
}

/** Sends the customer the «وصلنا طلبك» email of an order he just placed on the store's page (the "received" step), to
    the email he gave, if any, with the same rules as the other steps. Never throws and never waits: call it once the
    order is committed. */
export function orderReceivedSoon(accountId: string | number, orderId: string | number): void {
  void sendOrderNotice(String(accountId), String(orderId), "received").catch((e) => console.error("[order notices] received could not be sent:", (e as Error)?.message ?? e));
}

/** Sends the customer the next-order code an order just got when no new "delivered" status goes with it (a card or CliQ
    order whose payment was confirmed after delivery: server/storeOrders.ts confirmStoreOrderPayment; a repeat delivered
    mark), in the short email of its own, once per order ("next-code", shared with the "delivered" email that carries
    it). Never throws and never waits: call it once the change is committed. */
export function nextCodeSoon(accountId: string | number, orderId: string | number): void {
  void sendOrderNotice(String(accountId), String(orderId), "delivered", true).catch((e) => console.error("[order notices] next-order code could not be sent:", (e as Error)?.message ?? e));
}

/* `codeOnly`: only the next-order code (nextCodeSoon), never the step's own email */
async function sendOrderNotice(accountId: string, orderId: string, step: NoticeStep, codeOnly = false): Promise<void> {
  if (!emailOn() && !isDev()) return;
  const { steps, perDay } = await allowedSteps();
  const saved = (await savedOf(accountId)).get(step);
  /* the step's own email is on (Diwan and the merchant) */
  const on = steps.includes(step) && (saved ? saved.on : NOTICE_ON_DEFAULT[step]);
  const stepOn = !codeOnly && on;
  /* only "delivered" carries the next-order code; alone (no "delivered" email with it) while that email is on, or by
     the owner's choice above while it is off */
  const carries = step === "delivered";
  const codeAlone = carries && (on || CODE_GOES_WITH_DELIVERED_OFF);
  if (!stepOn && !codeAlone) return;
  const pool = await db();
  const shop = await shopOf(pool, accountId);
  if (!shop || shop.status === "suspended") return;
  const o = await orderForEmail(pool, accountId, { id: orderId }, shop.store);
  const to = o?.email ?? "";
  if (!o || !to) return;
  /* the code for his next order, made as this order became delivered (server/nextOrderCodes.ts giveNextCode), only while
     it can be used (usableNextCode) */
  const next = carries ? await nextCodeOfOrder(pool, accountId, Number(o.number)) : null;
  if (!stepOn && !next) return;
  /* nothing goes out for delivery when the customer picks it up, or nothing is delivered */
  if (step === "shipping" && (o.fulfil === "pickup" || o.shipBy === "pickup" || o.shipBy === "none")) return;

  /* the day's allowance first, then the claim: two changes at once can't both send, and a refused one takes nothing.
     «وصلنا طلبك» has an allowance of its own (the same number): it goes for every order a stranger can place from the
     store's page, so a flood of those can't use up the one the later steps and the invoice share. */
  const back = reserveTry(step === "received" ? `order-received-shop:${accountId}` : `order-notice-shop:${accountId}`, perDay, 24 * 60);
  if (!back) return void console.warn(`[order notices] store ${accountId} reached its ${perDay} order emails for the day`);
  const claim = async (k: string) => (await pool.query(`INSERT INTO store_order_notices_sent (order_id, step) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1`, [orderId, k])).rows.length > 0;
  /* the step's own email, once per order */
  const tookStep = stepOn && (await claim(step));
  /* the code, once per order under "next-code" whichever email carries it: with the step's email, or alone */
  const tookCode = !!next && (tookStep || codeAlone) && (await claim("next-code"));
  if (!tookStep && !tookCode) return back();
  const claimed = [...(tookStep ? [step] : []), ...(tookCode ? ["next-code"] : [])];
  const unclaim = () => pool.query(`DELETE FROM store_order_notices_sent WHERE order_id = $1 AND step = ANY($2::text[])`, [orderId, claimed]).catch(() => {});

  const lang = o.lang === "en" ? "en" : "ar";
  /* no step email this time: only the code, in words of its own */
  const words = tookStep ? noticeWordsFor(step, saved?.text ?? null, lang) : nextCodeEmail(lang);
  const first = text(o.name).trim().split(/\s+/)[0] || (lang === "ar" ? "عميلنا" : "there");
  /* the number kept left to right, so an Arabic sentence shows "#1042" and not "1042#" */
  const fill = (s: string) => fillNotice(s, { name: first, order: orderNo(o.number), store: shop.store });
  const frame = orderNoticeFrame(lang, step, o);
  const subject = fill(words.subject);
  /* «وصلنا طلبك» of an order placed while a next-order coupon ran: a line saying its code comes once it is delivered */
  const later = step === "received" ? await nextCodeLater(pool, accountId, orderId) : false;
  const email = {
    to,
    lang,
    subject,
    heading: frame.heading ?? subject,
    text: fill(words.body) + (tookCode && next ? `\n\n${nextCodeLine(lang, next.code, next.ends)}` : later ? `\n\n${nextLaterLine(lang)}` : ""),
    receipt: frame.receipt,
    sender: shop.store,
    contact: storeHome(shop.slug),
    button: { label: frame.button, url: storeHome(shop.slug) },
    foot: { lang, text: frame.foot },
  } as const;
  if (!emailOn()) {
    /* development without email: the claim stays (as if it went), so the once-per-step rule can be tried */
    back();
    console.info(`[dev] order email "${tookStep ? step : "next-code"}" for order #${o.number} to ${masked(to)} in ${lang} (email is off, nothing was sent): ${subject}`);
    return;
  }
  try {
    await sendEmail(email);
  } catch (e) {
    back();
    await unclaim();
    throw e;
  }
}

/* whether the order was placed while a next-order coupon ran and it is still on (its code comes once it is delivered) */
async function nextCodeLater(pool: Awaited<ReturnType<typeof db>>, accountId: string, orderId: string): Promise<boolean> {
  const { rows } = await pool.query(`SELECT next_coupon FROM store_orders WHERE id = $1 AND account_id = $2`, [orderId, accountId]);
  return nextCodeComes(pool, accountId, typeof rows[0]?.next_coupon === "string" ? rows[0].next_coupon : null);
}
