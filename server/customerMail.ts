import type { NextRequest, NextResponse } from "next/server";
import { storeHome } from "@/components/campaignRules";
import { CONTACT_REPLIES_MAX, CUSTOMER_MAIL_LIMITS } from "@/components/customerMailRules";
import { cleanLine, cleanLines } from "@/components/safe";
import { answer, currentAccount, readJsonOr, reserveTry, tooManyFor, unreadable } from "./auth";
import { shopOf } from "./campaigns";
import { db } from "./db";
import { isDev } from "./devMail";
import { type Email, emailOn, sendEmail } from "./email";
import { customerMailFrame } from "./emailWords";
import { logMerchant } from "./merchantLog";
import { okKey, requestKey } from "./onceKey";
import { orderForEmail } from "./orderEmailData";
import { readSetting } from "./settings";
import { mailLangOf } from "./storeEnglish";
import type { Merchant } from "./tickets";
import { langOr } from "@/components/langs";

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
   An email Resend refused outright (a 4xx other than 409: nothing was sent) gives its place, and a reply its count on the
   message, back ("failed"). One whose fate isn't known (Resend's 10 s wait ran out, no connection, or Resend's own
   error, 5xx, after the request went: it may have been sent) keeps both taken and answers "unsure": giving them back
   would let one more go out than allowed (a 4th reply), and the page tells him it may have gone and to press Send again
   WITHOUT changing the words, so it goes under the same key and is never delivered twice (review, 19 Dec 2026).
   Sent once: the page makes a key for each message it writes (kept while he presses Send again for the same words) and
   sends it; the route answers a repeat of that key with the first answer (server/onceKey.ts), and the email goes to
   Resend under it as its Idempotency-Key, so a try whose answer was lost, or that was "unsure", and is sent again is
   never delivered twice: Resend answers the same key with its first answer, or 409 while it is still on it, and both
   count as sent. Sent again after "unsure", it uses the place and the reply already taken for that key (`held`), not
   new ones. In development without email set up, the console says what would have been sent (never the address or the
   words) and it counts as sent, so the pages can be tried. Nothing is logged of the address or the words. */

export type CustomerMailResult =
  | { status: 200; body: { result: "ok"; replied?: number } }
  | { status: 400; body: { result: "invalid"; fields: string[] } }
  | { status: 404; body: { result: "none" } }
  | { status: 409; body: { result: "no-email" | "replied-enough" } }
  | { status: 423; body: { result: "suspended" } }
  | { status: 429; body: { result: "daily-limit" } }
  /* "failed": refused, nothing sent (try again); "unsure": it may have been sent (send again with the same words) */
  | { status: 503; body: { result: "no-sender" | "failed" | "unsure" } };

const ID = /^\d{1,18}$/;

/** The merchant's words, cleaned and checked: a subject when `subject` is asked for, and the message */
function readCustomerMail(body: Record<string, unknown>, o: { subject: boolean }): { subject: string; message: string } | { fields: string[] } {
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

export type Delivery = "sent" | "refused" | "unsure";

/** What became of an email, from sendEmail's error (server/email.ts: "Resend refused the email (<status>)"), or none
    (sent). `key`: it went with an Idempotency-Key, so Resend's 409 (the same key sent before, still being answered)
    means it went already. A 4xx is a refusal (nothing was sent); a 5xx, a timeout or no connection may have been sent. */
export function deliveryOf(err: unknown, key?: string): Delivery {
  if (err === undefined) return "sent";
  const code = Number(/\((\d{3})\)/.exec(String((err as Error)?.message ?? err))?.[1] ?? 0);
  if (code === 409 && key) return "sent";
  return code >= 400 && code < 500 ? "refused" : "unsure";
}

/* sends it, or in development without email says so in the console (counts as sent) */
async function deliver(e: Email, what: string, key?: string): Promise<Delivery> {
  if (!emailOn()) {
    console.info(`[dev] ${what} in ${e.lang} (email is off, nothing was sent)`);
    return "sent";
  }
  try {
    await sendEmail(e, key ? { key } : {});
    return "sent";
  } catch (err) {
    const d = deliveryOf(err, key);
    if (d !== "sent") console.error(`[customer mail] ${what} ${d === "refused" ? "could not be sent" : "may not have been sent"}:`, String((err as Error)?.message ?? err));
    return d;
  }
}

/* The place (and a reply's count) an "unsure" email keeps, by its Resend key: Send pressed again with the same words
   uses them instead of taking new ones, and a refusal then gives them back. In memory, like the daily count itself
   (reserveTry); kept for Resend's 24 hours, at most HELD_MAX (an older one dropped keeps what it took: the safe side). */
type Held = { at: number; back: () => void; unclaim?: () => Promise<unknown>; replied?: number };
const held = new Map<string, Held>();
const HELD_MS = 24 * 60 * 60_000;
const HELD_MAX = 2_000;
function heldFor(k: string | undefined): Held | undefined {
  const now = Date.now();
  for (const [x, v] of held) if (now - v.at > HELD_MS || held.size > HELD_MAX) held.delete(x);
  return k ? held.get(k) : undefined;
}

/* what to answer after a try: sent → ok; refused → the place and the reply given back; unsure → kept (under `k`, the
   Resend key, for Send again) */
async function settle(d: Delivery, k: string | undefined, h: Held): Promise<"sent" | CustomerMailResult> {
  if (d === "sent") {
    if (k) held.delete(k);
    return "sent";
  }
  if (d === "refused") {
    if (k) held.delete(k);
    h.back();
    await h.unclaim?.();
    return { status: 503, body: { result: "failed" } };
  }
  if (k) held.set(k, { ...h, at: Date.now() });
  return { status: 503, body: { result: "unsure" } };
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
  const o = await orderForEmail(pool, accountId, { id: orderId }, shop.store, "customer");
  if (!o) return { status: 404, body: { result: "none" } };
  if (shop.status === "suspended") return { status: 423, body: { result: "suspended" } };
  if (!o.email.includes("@")) return { status: 409, body: { result: "no-email" } };
  const k = mailKey(accountId, `order:${orderId}`, key);
  /* sent again after "unsure": the place that try took */
  const was = heldFor(k);
  const back = was ? was.back : await takeDaily(accountId);
  if (!back) return { status: 429, body: { result: "daily-limit" } };
  const lang = langOr(o.lang);
  const f = customerMailFrame(lang, shop.store, { order: o.number });
  const d = await deliver(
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
    k,
  );
  const end = await settle(d, k, { at: 0, back });
  return end === "sent" ? { status: 200, body: { result: "ok" } } : end;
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
  const kept = (rows[0].params ?? {}) as Record<string, unknown>;
  /* the language he wrote in, or the store's own when it has one only */
  const p: Record<string, unknown> = { ...kept, lang: await mailLangOf(pool, accountId, kept.lang) };
  /* a message kept before replies went through Bastah has no address to send to */
  const to = typeof p.email === "string" ? p.email : "";
  if (!to.includes("@")) return { status: 409, body: { result: "no-email" } };
  const k = mailKey(accountId, `reply:${noticeId}`, key);
  /* sent again after "unsure": the reply and the place that try took, not new ones */
  const was = heldFor(k);
  if (was) return sendReply(was, k as string, to, p, shop, words);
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
  const replied = Number(claim.rows[0].replied) || 1;
  return sendReply({ at: 0, back, unclaim, replied }, k, to, p, shop, words);
}

/* sends a reply whose place and count on the message are taken (`h`), and settles them */
async function sendReply(h: Held, k: string | undefined, to: string, p: Record<string, unknown>, shop: { store: string; slug: string }, words: { message: string }): Promise<CustomerMailResult> {
  const lang = langOr(p.lang);
  const f = customerMailFrame(lang, shop.store);
  const d = await deliver(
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
    k,
  );
  const end = await settle(d, k, h);
  return end === "sent" ? { status: 200, body: { result: "ok", replied: h.replied ?? 1 } } : end;
}

/** What both routes do with the merchant's words (merchantRoute): a few a minute, checked, sent with `send` to the
    order's customer or the message's visitor (`id`). Resend gets the request's key too. */
export async function mailRequest(
  req: NextRequest,
  me: Merchant,
  id: unknown,
  o: { subject: boolean; via: "order" | "contact"; send: typeof emailOrderCustomer },
): Promise<NextResponse> {
  if ((await currentAccount(req))?.suspended) return answer({ result: "suspended" }, 423);
  if (tooManyFor(`customer-mail:${me.id}`, 10, 10)) return answer({ result: "slow-down" }, 429);
  const read = await readJsonOr(req, 12_000);
  if (!("body" in read)) return unreadable(read.why);
  const words = readCustomerMail(read.body, o);
  if ("fields" in words) return answer({ result: "invalid", fields: words.fields }, 400);
  const r = await o.send(me.id, String(id ?? ""), words, requestKey(req));
  if (r.status === 200) logMerchant(me.id, "customer.emailed", { via: o.via });
  return answer(r.body, r.status);
}
