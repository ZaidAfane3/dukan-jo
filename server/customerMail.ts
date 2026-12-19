import { storeHome } from "@/components/campaignRules";
import { CONTACT_REPLIES_MAX, CUSTOMER_MAIL_LIMITS } from "@/components/customerMailRules";
import { cleanLine, cleanLines } from "@/components/safe";
import { reserveTry } from "./auth";
import { shopOf } from "./campaigns";
import { db } from "./db";
import { type Email, emailOn, sendEmail } from "./email";
import { customerMailFrame } from "./emailWords";
import { okKey } from "./onceKey";
import { orderForEmail } from "./orderEmailData";
import { readSetting } from "./settings";

/* A merchant writing to one of his store's customers through Bastah (owner, 19 Dec 2026). The merchant sees his
   customers' emails masked ("sa***@gmail.com": components/safeEmail.ts), so his own mail app can't reach them, and must
   not: replying from it would show him the full address. Instead Bastah's server sends his words from its own address
   (EMAIL_FROM) under the store's name, to the address it keeps; the address never reaches his browser, and the email
   has no Reply-To (server/email.ts), so the customer never gets the merchant's address either.

   Two ways in, both from his dashboard:
   - «راسل العميل» / "Message customer" on one of his store orders (POST /api/orders/<id>/email): a subject and a
     message, to the email the customer gave at checkout. The email shows the order's number.
   - «رد» / "Reply" on a message a visitor sent from his store's contact form, in the bell (POST
     /api/notifications/<id>/reply): a message, to the address the visitor wrote in the form (kept sealed with the
     message: server/storeContact.ts), in the language the visitor wrote in. At most CONTACT_REPLIES_MAX replies per
     message (counted on the message: `replied`).

   Only his own order or message (any other id answers "none", as one that does not exist), only while his store isn't
   suspended, and within the store's daily number of these emails: Diwan's daily number of order emails
   (order_notices.perDay), counted apart from the automatic order emails so writing to customers never uses those up.
   An email that could not be sent gives its place back.
   Sent once: the page makes a key for each message it writes (kept while he presses Send again for the same words) and
   sends it; the route answers a repeat of that key with the first answer (server/onceKey.ts), and the email goes to
   Resend under it as its Idempotency-Key, so a try whose answer was lost (Resend's 10 s wait ran out, so the page was
   told "failed" and the place was given back, though Resend may have sent it) and is sent again is never delivered
   twice: Resend answers the same key with its first answer, or 409 while it is still on it, and both count as sent. In development without email set up, the console says what
   would have been sent (never the address or the words) and it counts as sent, so the pages can be tried. Nothing is
   logged of the address or the words. */

export type CustomerMailResult =
  | { status: 200; body: { result: "ok"; replied?: number } }
  | { status: 400; body: { result: "invalid"; fields: string[] } }
  | { status: 404; body: { result: "none" } }
  | { status: 409; body: { result: "no-email" | "replied-enough" } }
  | { status: 423; body: { result: "suspended" } }
  | { status: 429; body: { result: "daily-limit" } }
  | { status: 503; body: { result: "no-sender" | "failed" } };

const isDev = () => process.env.NODE_ENV !== "production";
const ID = /^\d{1,18}$/;

/** The merchant's words, cleaned and checked: a subject when `subject` is asked for, and the message */
export function readCustomerMail(body: Record<string, unknown>, o: { subject: boolean }): { subject: string; message: string } | { fields: string[] } {
  const subject = o.subject ? cleanLine(body.subject, CUSTOMER_MAIL_LIMITS.subject) : "";
  const message = cleanLines(body.message, CUSTOMER_MAIL_LIMITS.message);
  const fields = [...(o.subject && !subject ? ["subject"] : []), ...(!message ? ["message"] : [])];
  return fields.length ? { fields } : { subject, message };
}

/* the store's share of these emails today: taken before sending, given back when it could not be sent */
async function takeDaily(accountId: string): Promise<(() => void) | null> {
  const { perDay } = await readSetting("order_notices");
  return reserveTry(`customer-mail-shop:${accountId}`, perDay, 24 * 60);
}

/* Resend's Idempotency-Key for one message: the page's key (server/onceKey.ts okKey) with the account and what it is
   about, so the same key can never stand for another store's or another order's email; none without a key */
const mailKey = (accountId: string, about: string, key: unknown) => (okKey(key) ? `customer-mail:${accountId}:${about}:${key}` : undefined);

/* sends it, or in development without email says so in the console; false when Resend refused it. `key`: Resend's
   Idempotency-Key; Resend's 409 for it (the same key sent before, still being answered) means it went already. */
async function deliver(e: Email, what: string, key?: string): Promise<boolean> {
  if (!emailOn()) {
    console.info(`[dev] ${what} in ${e.lang} (email is off, nothing was sent)`);
    return true;
  }
  try {
    await sendEmail(e, key ? { key } : {});
    return true;
  } catch (err) {
    const why = String((err as Error)?.message ?? err);
    if (key && /\(409\)/.test(why)) return true;
    console.error(`[customer mail] ${what} could not be sent:`, why);
    return false;
  }
}

/** «راسل العميل»: the merchant's subject and message to the customer of his store order `orderId`. `key`: the page's
    key for this message (sent once under it) */
export async function emailOrderCustomer(accountId: string, orderId: string, words: { subject: string; message: string }, key?: unknown): Promise<CustomerMailResult> {
  if (!emailOn() && !isDev()) return { status: 503, body: { result: "no-sender" } };
  if (!ID.test(orderId)) return { status: 404, body: { result: "none" } };
  const pool = await db();
  const shop = await shopOf(pool, accountId);
  if (!shop) return { status: 404, body: { result: "none" } };
  /* only an order of his own store: the query is by the order's id AND his account */
  const o = await orderForEmail(pool, accountId, { id: orderId }, shop.store);
  if (!o) return { status: 404, body: { result: "none" } };
  if (shop.status === "suspended") return { status: 423, body: { result: "suspended" } };
  if (!o.email.includes("@")) return { status: 409, body: { result: "no-email" } };
  const back = await takeDaily(accountId);
  if (!back) return { status: 429, body: { result: "daily-limit" } };
  const lang = o.lang === "en" ? "en" : "ar";
  const f = customerMailFrame(lang, shop.store, { order: o.number });
  const sent = await deliver(
    {
      to: o.email,
      lang,
      subject: words.subject,
      heading: words.subject,
      text: words.message,
      ...(f.details ? { details: f.details } : {}),
      sender: shop.store,
      contact: storeHome(shop.slug),
      button: { label: f.button, url: storeHome(shop.slug) },
      foot: { lang, text: f.foot },
    },
    `the merchant's message about order #${o.number}`,
    mailKey(accountId, `order:${orderId}`, key),
  );
  if (!sent) {
    back();
    return { status: 503, body: { result: "failed" } };
  }
  return { status: 200, body: { result: "ok" } };
}

/** «رد»: the merchant's reply to the message `noticeId` a visitor sent from his store's contact form. `key`: the page's
    key for this reply (sent once under it) */
export async function replyToContact(accountId: string, noticeId: string, words: { message: string }, key?: unknown): Promise<CustomerMailResult> {
  if (!emailOn() && !isDev()) return { status: 503, body: { result: "no-sender" } };
  if (!ID.test(noticeId)) return { status: 404, body: { result: "none" } };
  const pool = await db();
  /* only a contact-form message in his own bell: by its id AND his account */
  const { rows } = await pool.query(`SELECT params FROM notifications WHERE id = $1 AND account_id = $2 AND kind = 'contactMessage'`, [noticeId, accountId]);
  if (!rows[0]) return { status: 404, body: { result: "none" } };
  const shop = await shopOf(pool, accountId);
  if (!shop) return { status: 404, body: { result: "none" } };
  if (shop.status === "suspended") return { status: 423, body: { result: "suspended" } };
  const p = (rows[0].params ?? {}) as Record<string, unknown>;
  /* a message kept before replies went through Bastah has no address to send to */
  const to = typeof p.email === "string" ? p.email : "";
  if (!to.includes("@")) return { status: 409, body: { result: "no-email" } };
  /* one more reply on the message, claimed before sending (two presses at once can't both pass the limit) */
  const claim = await pool.query(
    `UPDATE notifications SET params = params || jsonb_build_object('replied', COALESCE((params->>'replied')::int, 0) + 1)
      WHERE id = $1 AND account_id = $2 AND kind = 'contactMessage' AND COALESCE((params->>'replied')::int, 0) < $3
      RETURNING (params->>'replied')::int AS replied`,
    [noticeId, accountId, CONTACT_REPLIES_MAX],
  );
  if (!claim.rows[0]) return { status: 409, body: { result: "replied-enough" } };
  const unclaim = () =>
    pool
      .query(`UPDATE notifications SET params = params || jsonb_build_object('replied', GREATEST(COALESCE((params->>'replied')::int, 1) - 1, 0)) WHERE id = $1 AND account_id = $2`, [noticeId, accountId])
      .catch(() => {});
  const back = await takeDaily(accountId);
  if (!back) {
    await unclaim();
    return { status: 429, body: { result: "daily-limit" } };
  }
  const lang = p.lang === "en" ? "en" : "ar";
  const f = customerMailFrame(lang, shop.store);
  const sent = await deliver(
    {
      to,
      lang,
      subject: f.replySubject,
      heading: f.replySubject,
      text: words.message,
      sender: shop.store,
      contact: storeHome(shop.slug),
      button: { label: f.button, url: storeHome(shop.slug) },
      foot: { lang, text: f.foot },
    },
    "the merchant's reply to a contact-form message",
    mailKey(accountId, `reply:${noticeId}`, key),
  );
  if (!sent) {
    back();
    await unclaim();
    return { status: 503, body: { result: "failed" } };
  }
  return { status: 200, body: { result: "ok", replied: Number(claim.rows[0].replied) || 1 } };
}
