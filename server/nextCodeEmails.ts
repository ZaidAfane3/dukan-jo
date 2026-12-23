import type { Pool } from "pg";
import { storeHome } from "@/components/campaignRules";
import { fillNotice, noticeWay } from "@/components/orderNoticeRules";
import { reserveTry } from "./auth";
import { shopOf } from "./campaigns";
import { db } from "./db";
import { emailOn, sendEmail } from "./email";
import { nextCodeEmail, nextCodeLine, orderNo, orderNoticeFrame } from "./emailWords";
import { CODE_EMAIL_AFTER_MINUTES, liveOrderSql, nextCodeOfOrder } from "./nextOrderCodes";
import { orderForEmail } from "./orderEmailData";
import { ordersPaused, planOf } from "./plans";
import { resendTurn } from "./resendPace";
import { readSetting } from "./settings";
import { storeToday } from "@/components/jordanTime";
import { langOr } from "@/components/langs";

/* The next-order code's own email (owner, 17 Dec 2026: "only after delivery, within an hour he receives it").

   When an order placed while a next-order coupon ran becomes delivered (and paid, for card or CliQ), its code is made at
   once and works at once (server/nextOrderCodes.ts giveNextCode); it shows on the order in his account right away. The
   email that gives it is its own, never part of the "delivered" email, and it goes whether the store's (or Diwan's)
   "delivered" email is on or off. It is sent by a sweep every minute (started by instrumentation.ts), once
   CODE_EMAIL_AFTER_MINUTES have passed since the order became delivered (or since the code was made, when that was
   later: a card or CliQ order paid after delivery), so it reaches the customer within the hour. Once per order.

   What became of each code's email is kept on its own row (store_next_codes), so a restart loses nothing:
   - email_state NULL: not sent yet; email_at, when set, is the time it is looked at again (a code turned down for now
     steps aside for REST_MINUTES, so codes that can't go never hold up the ones that can);
   - 'sending': claimed by a sweep (email_at: when). One that may have gone (email_key_at: its first try under its
     Resend Idempotency-Key `next-code:<order id>`) and is still 'sending' RETRY_MINUTES later (no clear answer, or the
     server stopped mid-send) is sent again under the same key, so Resend delivers it once at most; once Resend no longer
     keeps the key (KEY_HOURS) it is taken as sent, never sent under a new one;
   - 'done': sent, or it can never go (no customer email, or Resend refused that email for good).

   The sweep reads the codes that are not used, not past their last day, whose order is live (liveOrderSql: delivered,
   and paid unless cash), whose store is not suspended, and whose email is due, oldest first, page after page until all
   are tried. Each is claimed (one UPDATE that only one sweep, on one server, can win) and checked again with the one
   rule (usableNextCode, through nextCodeOfOrder): a code whose coupon was switched off, deleted, used up or not allowed
   by Bastah is not sent (looked at again later, while its days last). The store's daily number of order emails (Diwan's
   order_notices perDay, shared with the step emails and invoices) still holds, and a code's email takes ONE of them
   however many tries it needs: the slot its first try took is held (`held`) while a try may have gone, so retries under
   the same key take none, and it is given back only when nothing went. Each email takes its turn on Bastah's bulk clock
   (server/resendPace.ts resendTurn), so sign-in codes always get through; Resend's "too many for now" (429) ends the
   sweep until the next minute.

   A code's days are counted from the day its email goes (nextOrderCodes.ts codeEnds), so it can end first only when the
   email was held up long (the day's number reached, new orders paused, Resend slow). A code past its last day is never
   emailed: each sweep closes those ('done') and says how many in the server's console, and one that ends while its
   email waits its turn is dropped the same way. The customer still had it in his account while it worked. In development without email set up, a line in the server's console says what would
   have been sent. Nothing is logged of the address or the code. */

const SWEEP_MS = 60_000;
/* the codes one page of a sweep reads (oldest due first), and the most pages one sweep reads (the rest wait a minute) */
const PAGE = 200;
const MAX_PAGES = 10;
/* a claimed email with no clear outcome (no answer, Resend's own trouble, or the server stopped mid-send) is sent again
   under the same key this long after its last try */
export const RETRY_MINUTES = 10;
/* how long a code turned down for now (offer ended, store suspended or at its daily number, order gone) steps aside */
export const REST_MINUTES = 60;
/* Resend keeps an Idempotency-Key for 24 hours: a try older than this is taken as sent, never sent under a new key */
const KEY_HOURS = 23;

type Q = Pick<Pool, "query">;
const isDev = () => process.env.NODE_ENV !== "production";
const text = (v: unknown) => (v == null ? "" : String(v));
/* what the development console shows of the address: enough to tell tries apart */
const masked = (to: string) => `${to.split("@")[0]?.slice(0, 1) ?? ""}…@${to.split("@")[1] ?? ""}`;

/* one loop per server process, kept across Next's reloads of this file in development; `tick` is always this file's
   newest sweep */
const ga = globalThis as typeof globalThis & {
  dukkanNextCodeMail?: { timer: ReturnType<typeof setTimeout> | null; running: boolean; tick: () => void };
  dukkanNextCodeSlots?: Map<string, { back: () => void; at: number }>;
};
const loop = (ga.dukkanNextCodeMail ??= { timer: null, running: false, tick: () => {} });
/* the slot of the store's daily order-email allowance (server/auth.ts reserveTry) each code's email holds from its first
   try until it is sent, refused for good or taken as sent (`<account>:<code>` → the function that gives it back, and
   when it was taken). Kept in memory like the allowance itself: a restarted server holds none and counts afresh. */
const held = (ga.dukkanNextCodeSlots ??= new Map());
const DAY_MS = 24 * 3_600_000;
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

/* what one code's try came to: "sent" (or written to the console in development); "busy": Resend says too many for now
   (or refused Bastah's key), the sweep stops; "skip": anything else */
type Outcome = "sent" | "busy" | "skip";
type Row = { account_id: unknown; code: unknown; order_id: unknown; order_number: unknown };

/** One sweep: emails every next-order code that is due (see the top of this file). Gives how many went out. `q`: the
    database (tests give a stand-in). */
export async function sweepNextCodeEmails(q?: Q): Promise<number> {
  if (!emailOn() && !isDev()) return 0;
  const pool = q ?? (await db());
  /* a slot taken more than a day ago no longer counts (its window has passed): forgotten */
  for (const [id, h] of held) if (Date.now() - h.at >= DAY_MS) held.delete(id);
  const today = storeToday();
  /* ended before their email could go: closed, and said once */
  const ended = await pool.query(
    `UPDATE store_next_codes SET email_state = 'done' WHERE used_order IS NULL AND email_state IS NULL AND ends < $1::date RETURNING order_number`,
    [today],
  );
  if (ended.rows.length) console.warn(`[next-order codes] ${ended.rows.length} not emailed: past their last day before their email could go`);
  const tried = new Set<string>();
  let perDay: number | null = null;
  let sent = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const now = Date.now();
    const { rows } = (await pool.query(
      `SELECT n.account_id, n.code, o.id AS order_id, n.order_number
         FROM store_next_codes n
         JOIN store_orders o ON o.account_id = n.account_id AND o.number = n.order_number
         JOIN shops sh ON sh.account_id = n.account_id
        WHERE n.used_order IS NULL AND n.ends >= $1::date AND ${liveOrderSql("o")} AND COALESCE(sh.status, 'active') <> 'suspended'
          AND GREATEST(n.created_at, COALESCE(o.delivered_at, n.created_at)) <= $2
          AND (n.email_state IS NULL OR n.email_state = 'sending') AND ${dueSql("n", "$3", "$4")}
        ORDER BY GREATEST(n.created_at, COALESCE(o.delivered_at, n.created_at)), n.account_id, n.code LIMIT ${PAGE}`,
      [today, new Date(now - CODE_EMAIL_AFTER_MINUTES * 60_000), new Date(now), new Date(now - RETRY_MINUTES * 60_000)],
    )) as { rows: Row[] };
    /* every code read is claimed and moved on (sent, resting or 'sending'), so the next page reads others; one whose try
       broke off is not read twice in one sweep */
    const fresh = rows.filter((r) => !tried.has(`${r.account_id}:${r.code}`));
    if (!fresh.length) break;
    perDay ??= (await readSetting("order_notices")).perDay;
    for (const r of fresh) {
      tried.add(`${r.account_id}:${r.code}`);
      let out: Outcome = "skip";
      try {
        out = await sendCodeEmail(pool, { accountId: String(r.account_id), code: String(r.code), orderId: String(r.order_id), number: Number(r.order_number) }, perDay);
      } catch (e) {
        console.error("[next-order codes] an email could not be sent:", (e as Error)?.message ?? e);
      }
      if (out === "sent") sent++;
      if (out === "busy") return sent;
    }
    if (rows.length < PAGE) break;
  }
  return sent;
}

/* the email of a code is due: not sent yet and not resting, or claimed and left with no outcome RETRY_MINUTES ago
   (`now`, `stale`: the query's parameters) */
const dueSql = (n: string, now: string, stale: string) =>
  `(${n}.email_state IS NULL AND (${n}.email_at IS NULL OR ${n}.email_at <= ${now}) OR ${n}.email_state = 'sending' AND ${n}.email_at <= ${stale})`;

/* one code's email (see the top of this file) */
async function sendCodeEmail(pool: Q, c: { accountId: string; code: string; orderId: string; number: number }, perDay: number): Promise<Outcome> {
  const now = Date.now();
  /* the claim: only one sweep wins it; it gives the time of the first try that may have gone out, if any */
  const won = await pool.query(
    `UPDATE store_next_codes n SET email_state = 'sending', email_at = $3
      WHERE n.account_id = $1 AND n.code = $2 AND ${dueSql("n", "$3", "$4")} RETURNING n.email_key_at`,
    [c.accountId, c.code, new Date(now), new Date(now - RETRY_MINUTES * 60_000)],
  );
  if (!won.rows.length) return "skip";
  const keyAt = won.rows[0].email_key_at == null ? null : new Date(won.rows[0].email_key_at as string);
  /* what the claimed row becomes */
  const note = (state: "done" | "sending" | null, at: Date | null, key: Date | null) =>
    pool.query(`UPDATE store_next_codes SET email_state = $3, email_at = $4, email_key_at = $5 WHERE account_id = $1 AND code = $2`, [c.accountId, c.code, state, at, key]);
  const id = `${c.accountId}:${c.code}`;
  /* nothing of it went, ever: the slot it holds, if any, is given back */
  const giveBack = () => {
    held.get(id)?.back();
    held.delete(id);
  };
  /* its slot when it settles without a send now: kept while an earlier try may have gone (held still while it waits for a
     retry, used for good once it is done), given back when none did */
  const settle = (ends: boolean) => (!keyAt ? giveBack() : ends ? held.delete(id) : undefined);
  /* sent, or never to go */
  const done = () => (settle(true), note("done", new Date(now), keyAt));
  /* turned down for now: it steps aside, and is looked at again later (one that may have gone stays 'sending') */
  const rest = () => (settle(false), note(keyAt ? "sending" : null, new Date(now + REST_MINUTES * 60_000), keyAt));
  /* an earlier try may have gone out and Resend no longer keeps its key: taken as sent */
  if (keyAt && now - keyAt.getTime() >= KEY_HOURS * 3_600_000) return (await done(), "skip");

  const shop = await shopOf(pool as Pool, c.accountId);
  if (!shop || shop.status === "suspended") return (await rest(), "skip");
  /* the store's plan paused new orders: the code could not be used, so it waits (while its days last) until they open
     again. One that may have gone already is finished under its key as usual. */
  if (!keyAt && ordersPaused(await planOf(c.accountId, pool))) return (await rest(), "skip");
  const o = await orderForEmail(pool, c.accountId, { id: c.orderId }, shop.store, "customer");
  if (!o) return (await rest(), "skip");
  /* no address: it can never go */
  if (!o.email) return (await done(), "skip");
  /* the one rule (usableNextCode): its coupon still on and not used up, the code not used or past its days */
  const next = await nextCodeOfOrder(pool, c.accountId, c.number);
  if (!next) return (await rest(), "skip");
  /* one slot of the store's day per code, however many tries: a retry uses the slot its first try took (taken again only
     when this server restarted meanwhile and so no longer counts it) */
  if (!held.has(id)) {
    const back = reserveTry(`order-notice-shop:${c.accountId}`, perDay, 24 * 60);
    if (!back) {
      console.warn(`[order notices] store ${c.accountId} reached its ${perDay} order emails for the day`);
      return (await rest(), "skip");
    }
    held.set(id, { back, at: now });
  }

  const lang = langOr(o.lang);
  const words = nextCodeEmail(lang, noticeWay(o) === "delivery");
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
    /* development without email: marked done (as if it went), so the once-per-order rule can be tried */
    giveBack();
    console.info(`[dev] next-order code email for order #${o.number} to ${masked(o.email)} in ${lang} (email is off, nothing was sent): ${subject}`);
    await done();
    return "sent";
  }
  /* the first try under the key is noted before the request leaves: from then on it may have gone */
  const key = keyAt ?? new Date(now);
  if (!keyAt) await note("sending", new Date(now), key);
  try {
    await resendTurn();
    /* its last day ended while it waited its turn: a dead code is never emailed */
    if (next.ends < storeToday()) {
      console.warn(`[next-order codes] the code of order ${c.orderId} not emailed: its last day ended before its turn came`);
      return (await done(), "skip");
    }
    await sendEmail(email, { key: `next-code:${c.orderId}` });
    held.delete(id);
    await note("done", new Date(now), key);
    return "sent";
  } catch (e) {
    const why = String((e as Error)?.message ?? e);
    /* server/email.ts sendEmail names Resend's status in its error ("(429)"); none: no answer came */
    const status = Number(/\((\d{3})\)/.exec(why)?.[1] ?? 0);
    /* 409: the key was taken by an earlier try (its answer lost, or still being answered): that email went */
    if (status === 409) return (held.delete(id), await note("done", new Date(now), key), "sent");
    /* too many for now, or Bastah's own key refused: nothing went this time; its slot is given back (or, if an earlier
       try may have gone, kept for the same key), and the sweep stops till the next minute */
    if (status === 429 || status === 401 || status === 403) {
      if (!keyAt) giveBack();
      console.error(`[next-order codes] email not sent (${status}): the sweep waits a minute`);
      await note(keyAt ? "sending" : null, keyAt ? new Date(now) : null, keyAt);
      return "busy";
    }
    /* any other refusal (an address Resend won't take, 400 / 422): under the same key and the very same request it
       would answer the same, so it is never tried again; no try of it went (Resend answers 409 under a key it took), so
       its slot is given back */
    if (status >= 400 && status < 500 && status !== 408) {
      giveBack();
      console.error(`[next-order codes] email for order ${c.orderId} refused (${status}): not tried again`);
      return (await done(), "skip");
    }
    /* no answer, or Resend's own trouble: it may have gone; it stays 'sending' and is sent again under the same key
       RETRY_MINUTES later, still holding its one slot of the day (the retries take none) */
    console.error(`[next-order codes] email for order ${c.orderId} may have gone out (${why}): tried again with the same key`);
    return "skip";
  }
}
