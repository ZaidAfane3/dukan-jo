import { BOARD_STAGES } from "@/components/ordersContent";
import { db } from "./db";
import { isDev, masked } from "./devMail";
import { emailOn, sendEmail, type Email } from "./email";
import { resendTurn } from "./resendPace";

/* The emails an order's customer gets once each: its steps' (server/orderNotices.ts) and its invoice
   (server/invoiceEmails.ts). A merchant can move many orders at once, and Resend takes only a few requests a second for
   the whole of Bastah, refusing the rest. So each email is first claimed on its own row, which is also its place in
   line, and the merchant's request waits for none of them:
   - email_at: when it is to be sent (again); NULL: it went. Kept in the database, so a restart loses none;
   - they go one at a time, each on its turn of the clock all bulk email shares (server/resendPace.ts);
   - refused for now (429), or Bastah's key refused (401, 403): nothing went; it stays in line and the line stops until
     the next sweep;
   - no answer, or Resend's own trouble: it may have gone; it is sent again under the same key, which Resend answers
     without sending twice. The wait between tries doubles, and after KEEP_HOURS it is left;
   - any other refusal (an address Resend won't take), or an order that is no longer at that stage: the claim is dropped.
   Sweeps go every minute (instrumentation.ts). */

/* under the 24 hours Resend keeps a key */
const KEEP_HOURS = 12;
/* how long one send may take before a sweep takes the email again (its server stopped in the middle) */
const TAKEN = "interval '5 minutes'";

type Claimed = { order_id: string; what: string; at: string; account_id: string; status?: string; old?: boolean };
type Outcome = "sent" | "later" | "busy" | "dropped";

type Line = {
  /** the claims' table, and its column that says what the email is for: its step, or the status it goes at */
  table: "store_order_notices_sent" | "store_invoice_emails_sent";
  what: "step" | "status";
  log: string;
  /** the status an order must have reached for this email to be true */
  stage: (what: string) => string;
  /** the email as the order is now, or null when it is not to go any more */
  email: (accountId: string, orderId: string, what: string) => Promise<Email | null>;
};

/* whether an order at `status` is at `stage` or past it (off the board, as refunded: at it) */
const reached = (status: string, stage: string) => {
  const stages = BOARD_STAGES as readonly string[];
  return status === stage || (stages.includes(stage) && stages.indexOf(status) >= stages.indexOf(stage));
};

export function orderMailLine(line: Line) {
  const { table, what, log } = line;
  /* a claim taken back and made again (an order corrected by its customer) is another email: `at` tells them apart, for
     Resend's key too */
  const AT = `extract(epoch from t.sent_at)::text`;
  const mine = (r: Claimed) => [r.order_id, r.what, r.at];
  const MINE = `t.order_id = $1 AND t.${what} = $2 AND ${AT} = $3`;

  /** The once-per-order claim: null when that email was claimed before. `now`: the caller sends it himself (sendNow). */
  async function claim(accountId: string, orderId: string, for_: string, now = false): Promise<Claimed | null> {
    const { rows } = await (await db()).query(
      `INSERT INTO ${table} AS t (order_id, ${what}, email_at) VALUES ($1, $2, now() + ${now ? TAKEN : "interval '0'"}) ON CONFLICT DO NOTHING RETURNING ${AT} AS at`,
      [orderId, for_],
    );
    return rows.length ? { order_id: orderId, what: for_, at: String(rows[0].at), account_id: accountId } : null;
  }

  /* the one that waited longest, taken so no other sweep sends it meanwhile */
  async function take(): Promise<Claimed | undefined> {
    const { rows } = await (await db()).query(
      `UPDATE ${table} t SET email_at = now() + ${TAKEN} FROM store_orders o
        WHERE o.id = t.order_id AND (t.order_id, t.${what}) = (SELECT order_id, ${what} FROM ${table} WHERE email_at <= now() ORDER BY email_at, order_id LIMIT 1 FOR UPDATE SKIP LOCKED)
       RETURNING t.order_id, t.${what} AS what, ${AT} AS at, o.account_id, o.status, t.sent_at < now() - interval '${KEEP_HOURS} hours' AS old`,
    );
    return rows[0] as Claimed | undefined;
  }

  async function send(r: Claimed, turn?: () => Promise<void>): Promise<Outcome> {
    const pool = await db();
    const done = () => pool.query(`UPDATE ${table} t SET email_at = NULL WHERE ${MINE}`, mine(r));
    const drop = async (): Promise<Outcome> => (await pool.query(`DELETE FROM ${table} t WHERE ${MINE}`, mine(r)), "dropped");
    if (r.old) {
      console.error(`[${log}] ${r.what} of order ${r.order_id} could not be sent for ${KEEP_HOURS} hours: left`);
      return (await done(), "dropped");
    }
    if (r.status && !reached(r.status, line.stage(r.what))) return drop();
    try {
      const email = await line.email(String(r.account_id), String(r.order_id), r.what);
      if (!email) return drop();
      if (!emailOn()) {
        /* development without email: the claim stays (as if it went), so the once-per-order rule can be tried */
        console.info(`[dev] ${log}: "${r.what}" for order ${r.order_id} to ${masked(String(email.to))} in ${email.lang} (email is off, nothing was sent): ${email.subject} ${email.button?.url ?? ""}`);
        return (await done(), "sent");
      }
      await turn?.();
      await sendEmail(email, { key: `order-mail:${what}:${r.order_id}:${r.what}:${r.at}` });
      return (await done(), "sent");
    } catch (e) {
      const why = String((e as Error)?.message ?? e);
      /* server/email.ts sendEmail names Resend's status in its error ("(429)"); none: no answer, or the database's */
      const status = Number(/\((\d{3})\)/.exec(why)?.[1] ?? 0);
      /* the key was taken by an earlier try whose answer was lost: that email went */
      if (status === 409) return (await done(), "sent");
      console.error(`[${log}] ${r.what} of order ${r.order_id} could not be sent:`, why);
      const busy = status === 429 || status === 401 || status === 403;
      if (!busy && status >= 400 && status < 500 && status !== 408) return drop();
      await pool.query(`UPDATE ${table} t SET email_at = now() + GREATEST(interval '1 minute', now() - t.sent_at) WHERE ${MINE}`, mine(r));
      return busy ? "busy" : "later";
    }
  }

  let running = false;
  let more = false;
  /* Resend refused the last one for now: the next sweep goes on, not each email that joins the line meanwhile */
  let restUntil = 0;
  /** Sends the emails that are due, one after the other. Never throws; the caller doesn't wait for it. */
  async function go(): Promise<void> {
    /* (email turned off on the live server: they wait, none is lost) */
    if (Date.now() < restUntil || (!emailOn() && !isDev())) return;
    more = true;
    if (running) return;
    running = true;
    try {
      while (more) {
        more = false;
        for (let r = await take(); r; r = await take()) if ((await send(r, resendTurn)) === "busy") return void (restUntil = Date.now() + 60_000);
      }
    } catch (e) {
      console.error(`[${log}] the line stopped, going on in a minute:`, (e as Error)?.message ?? e);
    } finally {
      running = false;
    }
  }

  return {
    claim,
    go,
    /** go(), every minute: also after a refusal */
    sweep: () => ((restUntil = 0), go()),
    /** A claimed email sent at once, before the line: whether it went, or stays in line for later */
    sendNow: async (r: Claimed): Promise<boolean> => (await send(r)) !== "dropped",
  };
}
