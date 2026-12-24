import { fullNotifyPrefs, type NotifyEvent, type NotifyPrefs } from "@/components/notifyPrefs";
import { maskEmail } from "@/components/safeEmail";
import { PRIVATE_PARAMS, seal } from "./crypto";
import { db } from "./db";
import { emailOn, sendEmail, sendEmailSoon } from "./email";
import {
  contactMessageEmail, documentStatusEmail, freePausedEmail, freeUsedEmail, planEndingEmail, planLateEmail, planPausedEmail, type EmailLang, type EmailWords, orderPlacedEmail, returnRequestedEmail, shipFailedEmail, shopReactivatedEmail, shopSuspendedEmail,
  ticketRepliedEmail, twoStepOffEmail, twoStepOnEmail, wordsIn,
} from "./emailWords";
import { stockAlertEmail, type ReceiptOrder } from "./emailWords";
import { shopOf } from "./campaigns";
import { orderForEmail } from "./orderEmailData";
import { resendTurn } from "./resendPace";
import type { StockAlert } from "./stockAlerts";

/* Puts a message in a merchant's bell (the notifications table). The bell shows it in their language from the kind and
   its params (components/notifications.ts holds the wording). Kinds Bastah's side sends:
     ticketReplied   { number, subject }        Bastah answered a ticket
     ticketStatus    { number, status }         a ticket was resolved or closed
     documentStatus  { name, status, note }     a paper was approved or rejected
     shopSuspended   { reason }                 the store was suspended
     shopReactivated {}                         the store is back
     paymentReceived { amount, method }         Bastah marked a payment as received
     orderPlaced     { number, total, name,     a customer placed an order on the store's page (server/storeOrders.ts);
                       pay, fulfil }            how it is paid (cash, card, cliq) and taken (delivery, pickup); older
                                                notices have neither
     shipDelivered   { number }                 Bastah Ship delivered one of the store's orders (server/shipOrders.ts)
     shipFailed      { number, note }           Bastah Ship could not deliver it, and why
     shipCityGone    { city }                   Bastah Ship no longer picks up from the store's pickup city (Diwan took
                                                it off the list: app/api/diwan/settings)
     payOff          {}                         Diwan switched off the last way to pay the store had on
     twoStepOff      { by? }                    the merchant's 2-step sign-in was turned off: by Diwan (no `by`,
                                                app/api/diwan/shops/[id]/totp) or by the merchant in Settings (by "self",
                                                app/api/auth/totp/disable)
     twoStepOn       { method, to? }            2-step sign-in was turned on in Settings (app/api/auth/totp/setup): its
                                                codes go by "email", or by "phone" to `to` (the number partly hidden,
                                                never whole). Emailed too, so an owner who never asked for it knows,
                                                even when someone else set it to their own phone
     lowStock        { id, name, left }         an order took a product down to its "warn me at" number or below
     outOfStock      { id, name }               an order took a product's last piece (server/stockAlerts.ts)
     campaignStopped { subject }                Bastah's staff stopped one of his marketing campaigns while it was
                                                sending (Diwan > Campaigns, server/campaigns.ts)
     storeBusy       { max }                    the store took `max` orders in an hour, so new customers are asked to
                                                try again shortly; at most one an hour, bell only (server/storeBusy.ts)
     contactMessage  { name, subject, note }    a visitor wrote from the store's contact form (server/storeContact.ts):
                                                his name, his email masked (components/safeEmail.ts) and/or phone
                                                (subject), his message (note) and his full address (email, never
                                                shown: Bastah sends the merchant's reply, server/customerMail.ts), all
                                                sealed, and the language he wrote in (lang); emailed too, always, with
                                                no "Reply" to the visitor (it would show his full address): the email's
                                                button opens the message in the bell, where the merchant replies
     freeUsed        { orders, days }           his last free order came: he has `days` days to choose a plan
                                                (server/freeStart.ts); emailed too
     freePaused      {}                         those days ended with no plan: new customer orders are paused; emailed too
     returnRequested { number, name, count }    a customer asked to return products of an order (server/returns.ts): his
                                                first name (sealed) and how many pieces; emailed too
     planEnding      { plan, days, until, stops }  his plan's last paid day (until) is `days` days away; stops: the first
                                                day new orders pause, left out when Diwan pauses nothing. Every day
                                                from Diwan's warning days on (server/planRenewals.ts); emailed too
     planLate        { plan, days, until, stops }  that day passed and the store still sells; emailed too
     planPaused      { plan, days, until, stops }  the days after it are over: new orders are paused; emailed too
   The old planChanged kind is no longer sent, and "Log in as merchant" was removed
   on 2026-11-16, so neither is the old supportViewed kind (the bell still words both for older messages). Announcements are not sent with
   this: they are rows in announcements, shown to whoever they are for. */
export type NotifyKind =
  | "ticketReplied" | "ticketStatus" | "documentStatus" | "shopSuspended" | "shopReactivated"
  | "paymentReceived" | "orderPlaced" | "shipDelivered" | "shipFailed" | "shipCityGone" | "payOff" | "twoStepOff" | "twoStepOn"
  | "lowStock" | "outOfStock" | "campaignStopped" | "storeBusy" | "contactMessage" | "freeUsed" | "freePaused"
  | "planEnding" | "planLate" | "planPaused" | "returnRequested";

/* the free-text details (a ticket's subject, a staff note, a suspension reason) are stored encrypted; numbers, kinds
   and statuses stay plain so the bell can find a ticket's notices. db() opens them again on the way out. */
const sealParams = (p: Record<string, string | number>) =>
  Object.fromEntries(Object.entries(p).map(([k, v]) => [k, PRIVATE_PARAMS.includes(k) && typeof v === "string" ? seal(v) : v]));

/** `q`: a client inside a transaction, so the message is kept only if the change it tells about is (the pool otherwise).
    Some kinds are emailed to the account's owner too (see below), only once the message is really kept: right after the
    pool's insert; with `q`, never from here: the caller calls emailNotice() after its own COMMIT. `o.email` false: the
    bell only, no email (a store's contact form once all stores together sent their share of emails: the route).
    The email knows the notice's id (a contact-form message's button opens it in the bell). */
export async function notify(accountId: string | number, kind: NotifyKind, params: Record<string, string | number> = {}, q?: { query: (sql: string, values: unknown[]) => Promise<unknown> }, o: { email?: boolean } = {}): Promise<void> {
  const r = (await (q ?? (await db())).query(`INSERT INTO notifications (account_id, kind, params) VALUES ($1, $2, $3) RETURNING id`, [accountId, kind, JSON.stringify(sealParams(params))])) as { rows?: { id?: unknown }[] } | undefined;
  if (!q && o.email !== false) emailNotice(accountId, kind, params, r?.rows?.[0]?.id as string | number | undefined);
}

/** A new order's bell notice says the order as its customer corrected it (server/storeOrders.ts placeStoreOrder): the same
    notice, never a second one */
export async function correctOrderNotice(accountId: string, params: Record<string, string | number> & { number: number }, q: { query: (sql: string, values: unknown[]) => Promise<unknown> }): Promise<void> {
  await q.query(`UPDATE notifications SET params = $3 WHERE account_id = $1 AND kind = 'orderPlaced' AND params->>'number' = $2`, [accountId, String(params.number), JSON.stringify(sealParams(params))]);
}

/** The email of a notice (for the kinds that have one), for a caller that wrote it inside its own transaction: call it
    after that transaction's COMMIT. Never waits and never throws. */
export function emailNotice(accountId: string | number, kind: NotifyKind, params: Record<string, string | number> = {}, noticeId?: string | number): void {
  if (emailOn() && EMAILED.has(kind)) emailOwner(String(accountId), kind, params, noticeId);
}

/* ---------------- the same notice by email ---------------- */

/* The kinds that also go to the owner's email (their words: server/emailWords.ts). The others stay in the bell only.
   A new order's email goes only while the merchant has "New orders" on by email on Settings, Customize notifications
   (PREF_OF below). The stock notices (lowStock, outOfStock) are emailed together by emailStockNotices, not from here.
   Each email is in the owner's saved language (accounts.lang, server/lang.ts), or in Arabic then English while none is saved.
   Sent with sendEmailSoon: never waited for and never thrown, so an email can't slow down or undo what caused it. A
   sweep that tells many stores queues them instead (queueNoticeEmail below). */
const EMAILED = new Set<NotifyKind>([
  "orderPlaced", "ticketReplied", "documentStatus", "shopSuspended", "shopReactivated", "shipFailed", "twoStepOff", "twoStepOn",
  /* a visitor's message from his store's contact form: the email tells him, and its button opens it to reply */
  "contactMessage",
  /* his free orders are used, and his new orders paused: he must know even if he doesn't open Bastah */
  "freeUsed", "freePaused",
  /* a customer waits for his answer */
  "returnRequested",
  /* his plan is ending, its paid time ended, or his new orders paused for it */
  "planEnding", "planLate", "planPaused",
]);

type Params = Record<string, string | number>;

type Words = (lang: EmailLang) => EmailWords;

/* the words of one notice in either language, or null when it isn't emailed (a document's status other than approved or
   not accepted) */
function wordsFor(kind: NotifyKind, p: Params, noticeId?: string | number): Words | null {
  switch (kind) {
    case "ticketReplied":
      return (l) => ticketRepliedEmail(l, { number: p.number, subject: String(p.subject ?? "") });
    case "documentStatus":
      if (p.status !== "approved" && p.status !== "rejected") return null;
      return (l) => documentStatusEmail(l, { name: String(p.name ?? ""), approved: p.status === "approved", note: String(p.note ?? "") });
    case "shopSuspended":
      return (l) => shopSuspendedEmail(l, { reason: String(p.reason ?? "") });
    case "shopReactivated":
      return (l) => shopReactivatedEmail(l);
    case "freeUsed":
      return (l) => freeUsedEmail(l, { orders: Number(p.orders) || 0, days: Number(p.days) || 0 });
    case "freePaused":
      return (l) => freePausedEmail(l);
    case "returnRequested":
      return (l) => returnRequestedEmail(l, { number: p.number, name: String(p.name ?? ""), count: Number(p.count) || 1 });
    case "planEnding":
      return (l) => planEndingEmail(l, { plan: String(p.plan), days: Number(p.days) || 0, until: String(p.until ?? ""), stops: p.stops ? String(p.stops) : null });
    case "planLate":
      return (l) => planLateEmail(l, { plan: String(p.plan), until: String(p.until ?? ""), stops: p.stops ? String(p.stops) : null });
    case "planPaused":
      return (l) => planPausedEmail(l, { plan: String(p.plan) });
    case "shipFailed":
      return (l) => shipFailedEmail(l, { number: p.number, note: String(p.note ?? "") });
    case "twoStepOff":
      return (l) => twoStepOffEmail(l, p.by === "self");
    case "twoStepOn":
      return (l) => twoStepOnEmail(l, p.method === "phone" ? String(p.to ?? "") : "");
    case "contactMessage": {
      /* subject: "email · phone", either one alone, as server/storeContact.ts put it */
      const ways = String(p.subject ?? "").split(" · ");
      const email = maskEmail(ways.find((x) => x.includes("@")) ?? "");
      const phone = ways.find((x) => x && !x.includes("@")) ?? "";
      return (l) => contactMessageEmail(l, { name: String(p.name ?? ""), email, phone, message: String(p.note ?? ""), reply: noticeId });
    }
    default:
      return null;
  }
}

/* the account owner's email (sealed in accounts: db() opens it), saved language and Customize notifications choices
   (notification_prefs: the default, every email on, while he never chose), or null. Every account's address was
   confirmed by a code (at sign-up, or before an email change took effect: server/emailVerify.ts), so there is no
   unconfirmed address to hold back. */
async function owner(accountId: string): Promise<{ to: string; lang: unknown; prefs: NotifyPrefs } | null> {
  const { rows } = await (await db()).query(
    `SELECT a.email, a.lang, p.prefs FROM accounts a LEFT JOIN notification_prefs p ON p.account_id = a.id WHERE a.id = $1`,
    [accountId],
  );
  const to = String(rows[0]?.email ?? "").trim();
  return to.includes("@") ? { to, lang: rows[0].lang, prefs: fullNotifyPrefs(rows[0].prefs) } : null;
}

/* The notices a merchant can switch off by email on Settings, Customize notifications (components/notifyPrefs.ts
   LIVE_EMAIL), by the event they belong to. Read when the email goes, so a switch turned off a moment ago (while new
   orders were being grouped, say) already counts. The bell gets every notice whatever he chose: it is his record. The
   others (a ticket answered, a paper checked, the store suspended...) are about his
   account and are always emailed. */
const PREF_OF: Partial<Record<NotifyKind, NotifyEvent>> = { orderPlaced: "newOrder", lowStock: "lowStock", outOfStock: "outOfStock" };

/* only when the email switch of `kind`'s event is on (a kind with no switch: always) */
const allowed = (kind: NotifyKind, words: Words) => (prefs: NotifyPrefs): Words | null => {
  const event = PREF_OF[kind];
  return !event || prefs[event].email ? words : null;
};

/* `pick`: the words to send, from what he chose on Customize notifications, or null to send nothing */
function sendToOwner(accountId: string, pick: (prefs: NotifyPrefs) => Words | null, what: string) {
  void owner(accountId)
    .then((o) => {
      const words = o ? pick(o.prefs) : null;
      if (!o || !words) return;
      const w = wordsIn(o.lang, words);
      sendEmailSoon({ to: o.to, lang: w.lang, help: "dashboard", ...w.words }, what);
    })
    .catch((e) => console.error(`[email] ${what}: the owner's address could not be read:`, (e as Error)?.message ?? e));
}

function emailOwner(accountId: string, kind: NotifyKind, p: Params, noticeId?: string | number) {
  if (kind === "orderPlaced") return orderPlaced(accountId, { number: Number(p.number), total: String(p.total ?? "0"), pay: String(p.pay ?? ""), fulfil: String(p.fulfil ?? "") });
  const words = wordsFor(kind, p, noticeId);
  if (words) sendToOwner(accountId, allowed(kind, words), `the ${kind} email`);
}

/* ---------------- the emails of a sweep, to many stores ---------------- */

/* A sweep that tells many stores in one go (server/freeStart.ts, server/planRenewals.ts) does not send its emails at
   once: Resend takes only a few a second for the whole of Bastah and refuses the rest (429). The sweep writes the bell
   rows, queues their emails here, and then waits for sendQueuedNotices(), holding no connection and no lock:
   - one at a time, each on its turn of the clock all bulk email shares (server/resendPace.ts);
   - "too many for now" (429), or Bastah's key refused (401, 403): nothing went; the email keeps its place and the run
     stops until the next sweep;
   - no answer, or Resend's own trouble: it may have gone; it is tried again in later sweeps, NOTICE_TRIES in all;
   - any other refusal (an address Resend won't take) is logged and dropped; the others go on;
   - every try goes under the notice's own Idempotency-Key, so none is delivered twice;
   - an email whose news no longer holds (`still`: a plan was given or paid for meanwhile), or older than
     NOTICE_KEEP_MS, is dropped.
   Kept in this server's memory: emails still waiting when it stops are not sent (the bell has every notice). */
type QueuedNotice = { accountId: string; kind: NotifyKind; params: Params; noticeId: string; still: () => Promise<boolean>; at: number; tries: number };
const gq = globalThis as unknown as { bastahNoticeEmails?: QueuedNotice[] };
const queue = (gq.bastahNoticeEmails ??= []);
/* under the 24 hours Resend keeps a key, and a morning's "ends in 2 days" never goes the day after */
const NOTICE_KEEP_MS = 12 * 3_600_000;
const NOTICE_TRIES = 5;
/* one run stops after this long, so a long queue never holds back the next sweep's bell notices; the rest go then */
const NOTICE_RUN_MS = 5 * 60_000;

/** Queues the email of a notice a sweep just put in the bell (for the kinds that have one). `still`: whether its news
    still holds, asked right before it goes. */
export function queueNoticeEmail(n: Pick<QueuedNotice, "accountId" | "kind" | "params" | "noticeId" | "still">): void {
  if (emailOn() && EMAILED.has(n.kind)) queue.push({ ...n, at: Date.now(), tries: 0 });
}

/** Sends the queued emails (above) and gives how many went. Never throws. */
export async function sendQueuedNotices(): Promise<number> {
  const until = Date.now() + NOTICE_RUN_MS;
  let sent = 0;
  /* each queued one at most once a run */
  for (let left = queue.length; left > 0 && Date.now() < until; left--) {
    /* taken out before anything is waited for, so two runs never hold the same one */
    const n = queue.shift();
    if (!n) break;
    if (Date.now() - n.at > NOTICE_KEEP_MS) {
      console.error(`[email] the ${n.kind} email of notice ${n.noticeId} waited too long and was dropped`);
      continue;
    }
    const out = await sendQueued(n);
    if (out === "sent") sent++;
    if (out === "busy") {
      queue.unshift(n);
      break;
    }
    if (out === "again" && ++n.tries < NOTICE_TRIES) queue.push(n);
  }
  return sent;
}

async function sendQueued(n: QueuedNotice): Promise<"sent" | "dropped" | "again" | "busy"> {
  const what = `the ${n.kind} email of notice ${n.noticeId}`;
  try {
    const words = wordsFor(n.kind, n.params, n.noticeId);
    const o = words && (await n.still()) ? await owner(n.accountId) : null;
    const pick = o && words ? allowed(n.kind, words)(o.prefs) : null;
    if (!o || !pick) return "dropped";
    const w = wordsIn(o.lang, pick);
    await resendTurn();
    await sendEmail({ to: o.to, lang: w.lang, help: "dashboard", ...w.words }, { key: `notice:${n.kind}:${n.accountId}:${n.noticeId}` });
    return "sent";
  } catch (e) {
    const why = String((e as Error)?.message ?? e);
    /* server/email.ts sendEmail names Resend's status in its error ("(429)"); none: no answer, or the database's */
    const status = Number(/\((\d{3})\)/.exec(why)?.[1] ?? 0);
    /* the key was taken by an earlier try whose answer was lost: that email went */
    if (status === 409) return "sent";
    console.error(`[email] ${what} could not be sent:`, why);
    if (status === 429 || status === 401 || status === 403) return "busy";
    return status >= 400 && status < 500 && status !== 408 ? "dropped" : "again";
  }
}

/* New orders are grouped so a busy store doesn't flood its owner: the first order is emailed at once, and the orders
   that come in during the next 5 minutes go together in one email when the 5 minutes are up ("N new orders", with the
   newest one's number and total). Kept in this server's memory: after a restart the next order is emailed at once,
   and orders waiting to be grouped at that moment are not emailed (the bell still has every one). */
const ORDER_GAP_MS = 5 * 60_000;
/* `pay`, `fulfil`: how the newest order is paid and taken, so its email says "cash on delivery" or "awaiting payment" */
type NewOrder = { number: number; total: string; pay: string; fulfil: string };
type OrderBatch = NewOrder & { lastSent: number; count: number; timer?: ReturnType<typeof setTimeout> };
const g = globalThis as unknown as { dukkanOrderEmails?: Map<string, OrderBatch> };
const batches = (g.dukkanOrderEmails ??= new Map());

/* One order on its own: the order itself is read first (server/orderEmailData.ts), so the email shows it in full like a
   receipt; if it can't be read, the email still goes with its number and total. Grouped orders: the newest one's
   number and total only. */
function sendOrders(accountId: string, b: NewOrder & { count: number }) {
  const send = (order?: ReceiptOrder) => sendToOwner(accountId, allowed("orderPlaced", (l) => orderPlacedEmail(l, { ...b, ...(order ? { order } : {}) })), "the orderPlaced email");
  if (b.count > 1) return send();
  void (async () => {
    const pool = await db();
    const shop = await shopOf(pool, accountId);
    return orderForEmail(pool, accountId, { number: b.number }, shop?.store ?? "");
  })()
    .then((o) => send(o ?? undefined), (e) => {
      console.error("[email] the new order could not be read for its email:", (e as Error)?.message ?? e);
      send();
    });
}

function orderPlaced(accountId: string, o: NewOrder) {
  const { number } = o;
  if (!Number.isFinite(number)) return;
  const now = Date.now();
  /* the stores that had no order for a while are forgotten, so the list stays small */
  if (batches.size > 2_000) for (const [id, b] of batches) if (!b.timer && now - b.lastSent >= ORDER_GAP_MS) batches.delete(id);
  const b = batches.get(accountId);
  if (!b || (!b.timer && now - b.lastSent >= ORDER_GAP_MS)) {
    batches.set(accountId, { ...o, lastSent: now, count: 0 });
    sendOrders(accountId, { ...o, count: 1 });
    return;
  }
  b.count += 1;
  if (number >= b.number) Object.assign(b, o);
  if (b.timer) return;
  b.timer = setTimeout(() => {
    const count = b.count;
    b.count = 0;
    b.timer = undefined;
    b.lastSent = Date.now();
    if (count > 0) sendOrders(accountId, { number: b.number, total: b.total, pay: b.pay, fulfil: b.fulfil, count });
  }, Math.max(0, b.lastSent + ORDER_GAP_MS - now));
  b.timer.unref?.();
}

/* ---------------- stock running low or out (server/stockAlerts.ts) ---------------- */

/** One email for the stock notices one change wrote (a confirmed order can take several products down at once), after
    that change's COMMIT: the products that ran out while "Products have run out" is on by email, and those that ran low
    while "A product is almost out of stock" is. Nothing when neither is left. Never waits and never throws. */
export function emailStockNotices(accountId: string | number, alerts: readonly StockAlert[]): void {
  if (!emailOn() || !alerts.length) return;
  sendToOwner(
    String(accountId),
    (prefs) => {
      const out = alerts.filter((a) => a.kind === "outOfStock" && prefs.outOfStock.email);
      const low = alerts.filter((a) => a.kind === "lowStock" && prefs.lowStock.email);
      return out.length || low.length ? (l) => stockAlertEmail(l, { out, low }) : null;
    },
    "the stock email",
  );
}
