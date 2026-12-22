import { countTry, forgetTries, limitReached } from "./auth";
import { emailKey } from "./crypto";
import { type Email, htmlOf, textOf } from "./emailLayout";

/* Bastah's emails, sent through Resend (https://resend.com). Two settings in the server's environment turn it on:
   - RESEND_API_KEY: an API key from Resend (Sending access is enough);
   - EMAIL_FROM: who the email is from, on a domain verified in Resend, e.g. "Bastah <no-reply@mail.afaneh.dev>".
   Without both, nothing is sent: emailOn() is false and each feature says so (password reset answers "no-sender" in
   production, the console shows the code in development).

   Every email has one look, drawn by server/emailLayout.ts (htmlOf, and textOf for the plain-text copy mail apps
   without HTML show): Bastah's logo on top, a white card with pieces of the B mark in two corners, the heading, a code
   shown large when there is one, the text, a small details box, one button and a help line, then who sent it and why. The owner's preview of every email is made from the
   same code: node scripts/email-samples.mjs. A store's campaign while Diwan counts opens (server/campaigns.ts) also
   carries one invisible 1×1 picture (`pixel`).

   No email carries a Reply-To: a reply goes to EMAIL_FROM's no-reply address, so neither a merchant's nor a customer's
   address ever shows to the other (a merchant writes to his customers through Bastah: server/customerMail.ts).

   What is sent never goes to the log:a failure is logged with Resend's status only, never the address or the text. */

const RESEND_URL = "https://api.resend.com/emails";
const TIMEOUT_MS = 10_000;

export const emailOn = (): boolean => !!process.env.RESEND_API_KEY?.trim() && !!process.env.EMAIL_FROM?.trim();

export type { Email, EmailPart } from "./emailLayout";

/* Who the email is from: EMAIL_FROM, or with `sender` the same address under the store's name ("Store name"
   <no-reply@…>). The name loses the characters that would break the line (quotes, brackets, line breaks). */
function fromOf(e: Pick<Email, "sender">, from: string): string {
  if (!e.sender) return from;
  const address = /<([^<>]+)>\s*$/.exec(from)?.[1] ?? from;
  // eslint-disable-next-line no-control-regex
  const name = e.sender.replace(/[\u0000-\u001f\u007f"<>\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
  return name ? `"${name}" <${address}>` : from;
}

/* what Resend is sent for one email */
const payloadOf = (e: Email, from: string) => ({
  from: fromOf(e, from),
  to: (Array.isArray(e.to) ? e.to : [e.to]).filter(Boolean),
  subject: e.subject,
  text: textOf(e),
  html: htmlOf(e),
  ...(e.headers && Object.keys(e.headers).length ? { headers: e.headers } : {}),
});

/** Sends one email. Throws when it is off or Resend refuses it (the caller logs it, never with the text); the error
    names Resend's status in brackets, e.g. "(429)". `o.key`: Resend's Idempotency-Key (kept by Resend for 24 hours),
    so the same email sent again after a lost answer is not delivered twice; Resend then answers 409 when that key was
    used for an email with other content, or is still being answered (server/storeCarts.ts automatic reminders). */
export async function sendEmail(e: Email, o: { key?: string } = {}): Promise<void> {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!key || !from) throw new Error("email is off (RESEND_API_KEY / EMAIL_FROM not set)");
  const payload = payloadOf(e, from);
  if (!payload.to.length) return;
  const r = await fetch(RESEND_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(o.key ? { "Idempotency-Key": o.key.slice(0, 256) } : {}) },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!r.ok) throw new Error(`Resend refused the email (${r.status})`);
}

/** Up to 100 emails in one request to Resend (its batch sending), each to its own reader: a store's campaign
    (server/campaigns.ts). `key` is Resend's Idempotency-Key, which Resend keeps for 24 hours: the same key sent again
    with the same emails is answered without sending them twice, so a request whose answer was lost can be sent again
    safely. Resend takes all of them or none. Gives Resend's status: 200 sent; 429 too many for now (nothing sent); 409
    the key was used before for a request with other content (Resend's invalid_idempotent_request); another 4xx refused;
    5xx or 0 maybe sent, so send again with the same key. 0 is no answer (timed out, no connection), and also the same
    key still being answered (Resend's 409 concurrent_idempotent_requests: ask again later). -1: email is off. Never
    throws. */
export async function sendEmailBatch(list: Email[], key: string): Promise<number> {
  const api = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!api || !from) return -1;
  if (!list.length) return 200;
  try {
    const r = await fetch(`${RESEND_URL}/batch`, {
      method: "POST",
      headers: { Authorization: `Bearer ${api}`, "Content-Type": "application/json", "Idempotency-Key": key.slice(0, 256) },
      body: JSON.stringify(list.map((e) => payloadOf(e, from))),
      signal: AbortSignal.timeout(30_000),
    });
    if (r.status === 409) {
      const why = (await r.json().catch(() => null)) as { name?: unknown } | null;
      if (why?.name === "concurrent_idempotent_requests") return 0;
    }
    return r.status;
  } catch {
    return 0;
  }
}

/* Code emails to one address, by kind of code. Each kind has its own allowance, so using one kind up (many sign-ins,
   say) never stops another (a sign-up, an email change). Each is counted twice:
   - per visitor (the address and the visitor's connection): what one person can ask for. Someone who knows a merchant's
     password but not the mailbox, pressing "sign in" again and again, uses up only their own allowance, never the
     owner's;
   - per address, whoever asks, higher: only so nobody can flood a mailbox from many places (and Resend doesn't flag the
     domain).
   Only codes really sent count (noteCodeMail), so asking again while refused never uses the allowance up. Password reset
   codes are not counted here: they keep their own limits (passwordReset.ts).
   One visitor also has only a share of an address's day (visitorDay), so no one connection can use it all up. */
export type CodeKind = "signup" | "login" | "change" | "twostep" | "change-old" | "close" | "staff-login" | "staff-change" | "staff-change-old" | "shopper-login" | "order-return";
export const CODE_LIMITS: Record<CodeKind, { visitorHour: number; visitorDay: number; hour: number; day: number }> = {
  /* every sign-in with 2-step on sends one */
  login: { visitorHour: 8, visitorDay: 24, hour: 20, day: 60 },
  /* past these a long code goes instead, once an hour (server/emailVerify.ts sendCodeOrLong) */
  signup: { visitorHour: 4, visitorDay: 5, hour: 6, day: 10 },
  change: { visitorHour: 5, visitorDay: 8, hour: 8, day: 20 },
  twostep: { visitorHour: 5, visitorDay: 8, hour: 8, day: 20 },
  "change-old": { visitorHour: 5, visitorDay: 8, hour: 8, day: 20 },
  /* asking Bastah to close the account (app/api/account/close) */
  close: { visitorHour: 5, visitorDay: 8, hour: 8, day: 20 },
  /* Diwan staff (server/staffSignin.ts): every staff sign-in sends one; a new email in Diwan as "change" */
  "staff-login": { visitorHour: 8, visitorDay: 24, hour: 20, day: 60 },
  "staff-change": { visitorHour: 5, visitorDay: 8, hour: 8, day: 20 },
  /* a staff member's new email, approved first from the current address (as "change-old") */
  "staff-change-old": { visitorHour: 5, visitorDay: 8, hour: 8, day: 20 },
  /* a shopper signing in to his account on the stores (server/shoppers.ts), by WhatsApp to his mobile. Counted per mobile
     AND connection, all three (server/emailVerify.ts shopperCaps): codes asked for from other connections never use up
     the shopper's own. What one mobile gets from everyone is held by each connection's own caps and the shoppers' share of the WhatsApp day (server/whatsapp.ts). */
  "shopper-login": { visitorHour: 8, visitorDay: 20, hour: 8, day: 20 },
  /* a customer opening the return page of an order without an account (the code route also caps each order's day) */
  "order-return": { visitorHour: 6, visitorDay: 12, hour: 6, day: 12 },
};

const mailKeys = (to: string, kind: CodeKind, visitor: string) => {
  const key = emailKey(to);
  return { mine: `code-mail-v:${kind}:${key}:${visitor}`, mineDay: `code-mail-vd:${kind}:${key}:${visitor}`, hour: `code-mail-h:${kind}:${key}`, day: `code-mail-d:${kind}:${key}` };
};

/** True when a code email of this kind to this address must not be sent now (counts nothing). visitor: the asking
    connection (server/auth.ts visitorIp). */
export function codeMailLimited(to: string, kind: CodeKind, visitor: string): boolean {
  const k = mailKeys(to, kind, visitor);
  const l = CODE_LIMITS[kind];
  return limitReached(k.mine, l.visitorHour, 60) || limitReached(k.mineDay, l.visitorDay, 24 * 60) || limitReached(k.hour, l.hour, 60) || limitReached(k.day, l.day, 24 * 60);
}

/** Starts this address's allowance of one kind again, for everyone: after a new password, the sign-in codes asked for by
    someone who had the old one no longer stop the owner */
export function freshCodeMail(to: string, kind: CodeKind): void {
  const k = mailKeys(to, kind, "");
  forgetTries(k.hour);
  forgetTries(k.day);
}

/** Counts one code email really sent, for codeMailLimited */
export function noteCodeMail(to: string, kind: CodeKind, visitor: string): void {
  const k = mailKeys(to, kind, visitor);
  countTry(k.mine, 60);
  countTry(k.mineDay, 24 * 60);
  countTry(k.hour, 60);
  countTry(k.day, 24 * 60);
}

/** The same, never throwing: for notices that must not stop what caused them (a staff change, an order). */
export function sendEmailSoon(e: Email, what: string): void {
  if (!emailOn()) return;
  void sendEmail(e).catch((err) => console.error(`[email] ${what} could not be sent:`, (err as Error)?.message ?? err));
}
