import type { Pool } from "pg";
import { storeHome } from "@/components/campaignRules";
import { fillNotice } from "@/components/orderNoticeRules";
import { storeToday } from "@/components/records";
import { reserveTry } from "./auth";
import { shopOf } from "./campaigns";
import { db } from "./db";
import { emailOn, sendEmail } from "./email";
import { nextCodeEmail, nextCodeLine, orderNo, orderNoticeFrame } from "./emailWords";
import { liveOrderSql, nextCodeOfOrder } from "./nextOrderCodes";
import { orderForEmail } from "./orderEmailData";
import { readSetting } from "./settings";

/* The next-order code's own email (owner, 17 Dec 2026: "only after delivery, within an hour he receives it").

   When an order placed while a next-order coupon ran becomes delivered (and paid, for card or CliQ), its code is made at
   once and works at once (server/nextOrderCodes.ts giveNextCode); it shows on the order in his account right away. The
   email that gives it is its own, never part of the "delivered" email, and it goes whether the store's (or Diwan's)
   "delivered" email is on or off. It is sent by a sweep every minute (started by instrumentation.ts), once
   CODE_EMAIL_AFTER_MINUTES have passed since the order became delivered (or since the code was made, when that was
   later: a card or CliQ order paid after delivery), so it reaches the customer within the hour.

   The sweep picks the codes that are not used, not past their last day, whose order is live (liveOrderSql: delivered,
   and paid unless cash), and that were never emailed (no "next-code" row in store_order_notices_sent). Each is checked
   again with the one rule (usableNextCode, through nextCodeOfOrder): a code whose coupon was switched off, deleted, used
   up or not allowed by Bastah is not sent. Everything it needs is read from the database, so a restart loses nothing.
   Each email is claimed before it goes (the "next-code" row, inserted with ON CONFLICT DO NOTHING), so two sweeps or two
   servers never send it twice; it is given back when the email could not go, and tried on a later sweep with the same
   Resend Idempotency-Key. An order with no customer email is marked done (it can never go). The store's daily number of
   order emails (Diwan's order_notices perDay, shared with the step emails) still holds; a store at its number waits for
   the next sweep. A suspended store's codes wait. In development without email set up, a line in the server's console
   says what would have been sent. Nothing is logged of the address or the code. */

/* SAMPLE (owner, 17 Dec 2026: "within an hour"): how long after the delivered mark the code's email goes. It leaves a
   moment to undo a delivered mark made by mistake (an order moved away from delivered is no longer live, and its code is
   not sent), and with the sweep every minute keeps the email well inside the hour. */
export const CODE_EMAIL_AFTER_MINUTES = 30;
const SWEEP_MS = 60_000;
/* the most codes one sweep reads (newest first: the rest wait for the next sweep) */
const SWEEP_BATCH = 200;
/* the shared record that the order's code was emailed (store_order_notices_sent.step) */
const SENT = "next-code";

type Q = Pick<Pool, "query">;
const isDev = () => process.env.NODE_ENV !== "production";
const text = (v: unknown) => (v == null ? "" : String(v));
/* what the development console shows of the address: enough to tell tries apart */
const masked = (to: string) => `${to.split("@")[0]?.slice(0, 1) ?? ""}…@${to.split("@")[1] ?? ""}`;

/* one loop per server process, kept across Next's reloads of this file in development; `tick` is always this file's
   newest sweep */
const ga = globalThis as typeof globalThis & { dukkanNextCodeMail?: { timer: ReturnType<typeof setTimeout> | null; running: boolean; tick: () => void } };
const loop = (ga.dukkanNextCodeMail ??= { timer: null, running: false, tick: () => {} });
loop.tick = () => void runSweep();
const later = (ms: number) => {
  if (loop.timer) return;
  loop.timer = setTimeout(() => {
    loop.timer = null;
    loop.tick();
  }, ms);
};

/** Makes sure this process sweeps for next-order codes to email (now, then every minute). Never waits. */
export function kickNextCodeEmails(): void {
  if (loop.timer || loop.running) return;
  later(1_000);
}

async function runSweep(): Promise<void> {
  if (loop.running) return;
  loop.running = true;
  try {
    await sweepNextCodeEmails();
  } catch (e) {
    console.error("[next-order codes] email sweep stopped, trying again in a minute:", (e as Error)?.message ?? e);
  } finally {
    loop.running = false;
    later(SWEEP_MS);
  }
}

/** One sweep: emails every next-order code that is due (see the top of this file). Gives how many went out. `q`: the
    database (tests give a stand-in). */
export async function sweepNextCodeEmails(q?: Q): Promise<number> {
  if (!emailOn() && !isDev()) return 0;
  const pool = q ?? (await db());
  const due = new Date(Date.now() - CODE_EMAIL_AFTER_MINUTES * 60_000);
  const today = storeToday();
  const { rows } = await pool.query(
    `SELECT n.account_id, o.id AS order_id, n.order_number
       FROM store_next_codes n JOIN store_orders o ON o.account_id = n.account_id AND o.number = n.order_number
      WHERE n.used_order IS NULL AND n.ends >= $1::date AND ${liveOrderSql("o")}
        AND GREATEST(n.created_at, COALESCE(o.delivered_at, n.created_at)) <= $2
        AND NOT EXISTS (SELECT 1 FROM store_order_notices_sent s WHERE s.order_id = o.id AND s.step = '${SENT}')
      ORDER BY n.created_at DESC LIMIT ${SWEEP_BATCH}`,
    [today, due],
  );
  if (!rows.length) return 0;
  const { perDay } = await readSetting("order_notices");
  let sent = 0;
  for (const r of rows) {
    try {
      if (await sendCodeEmail(pool, String(r.account_id), String(r.order_id), Number(r.order_number), perDay)) sent++;
    } catch (e) {
      console.error("[next-order codes] an email could not be sent:", (e as Error)?.message ?? e);
    }
  }
  return sent;
}

/* one order's code email: true when it went (or, in development without email, would have) */
async function sendCodeEmail(pool: Q, accountId: string, orderId: string, number: number, perDay: number): Promise<boolean> {
  const claim = async () => (await pool.query(`INSERT INTO store_order_notices_sent (order_id, step) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1`, [orderId, SENT])).rows.length > 0;
  const shop = await shopOf(pool as Pool, accountId);
  if (!shop || shop.status === "suspended") return false;
  const o = await orderForEmail(pool, accountId, { id: orderId }, shop.store);
  if (!o) return false;
  /* no address: it can never go, so it is marked done and not read again */
  if (!o.email) {
    await claim();
    return false;
  }
  /* the one rule (usableNextCode): its coupon still on and not used up, the code not used or past its days */
  const next = await nextCodeOfOrder(pool, accountId, number);
  if (!next) return false;
  /* the day's allowance first, then the claim: a refused one takes nothing */
  const back = reserveTry(`order-notice-shop:${accountId}`, perDay, 24 * 60);
  if (!back) {
    console.warn(`[order notices] store ${accountId} reached its ${perDay} order emails for the day`);
    return false;
  }
  if (!(await claim())) {
    back();
    return false;
  }

  const lang = o.lang === "en" ? "en" : "ar";
  const words = nextCodeEmail(lang);
  const first = text(o.name).trim().split(/\s+/)[0] || (lang === "ar" ? "عميلنا" : "there");
  const fill = (s: string) => fillNotice(s, { name: first, order: orderNo(o.number), store: shop.store });
  const frame = orderNoticeFrame(lang, "delivered", o);
  const subject = fill(words.subject);
  const email = {
    to: o.email,
    lang,
    subject,
    heading: frame.heading ?? subject,
    text: `${fill(words.body)}\n\n${nextCodeLine(lang, next.code, next.ends)}`,
    receipt: frame.receipt,
    sender: shop.store,
    contact: storeHome(shop.slug),
    button: { label: frame.button, url: storeHome(shop.slug) },
    foot: { lang, text: frame.foot },
  } as const;
  if (!emailOn()) {
    /* development without email: the claim stays (as if it went), so the once-per-order rule can be tried */
    back();
    console.info(`[dev] next-order code email for order #${o.number} to ${masked(o.email)} in ${lang} (email is off, nothing was sent): ${subject}`);
    return true;
  }
  try {
    await sendEmail(email, { key: `next-code:${orderId}` });
    return true;
  } catch (e) {
    back();
    await pool.query(`DELETE FROM store_order_notices_sent WHERE order_id = $1 AND step = $2`, [orderId, SENT]).catch(() => {});
    throw e;
  }
}
