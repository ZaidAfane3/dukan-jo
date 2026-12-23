import { randomInt, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import type { NextRequest } from "next/server";
import { countTry, limitReached, tooMany, visitorIp } from "./auth";
import { blind, emailKey, phoneKey, seal } from "./crypto";
import { db } from "./db";
import { codeMailLimited, type EmailPart, emailOn, freshCodeMail, noteCodeMail, sendEmail } from "./email";
import { codeEmail } from "./emailWords";
import { cookieLang } from "./lang";
import { isLong, LONG_LEFT, LONG_MINUTES, newLongCode, shownLong } from "./longCodes";
import { sendWhatsAppCode, whatsappOn } from "./whatsapp";
import { langOr } from "@/components/langs";

/* 6-digit codes sent by email, for three things (while Bastah can send email, server/email.ts emailOn):
   - "signup": creating an account. Nothing is made until the code is typed (app/api/auth/signup/*): an address nobody
     confirmed never holds an account, so the real owner can always sign up with it.
   - "login":  the second step of signing in, for accounts with 2-step sign-in on (app/api/auth/login sends it, the
     session waits for it, app/api/auth/totp checks it).
   - "twostep": turning 2-step sign-in on or off in Settings (app/api/auth/totp/setup and disable).
   - "close": asking Bastah to close the account (app/api/account/close: the request goes only with the code).
   - "change": a new email in Settings. The account keeps its old email until the new one's code is typed
     (app/api/account/email), so a mistyped address never becomes the account's.

   - "staff-login" / "staff-change": the same for Diwan's staff, every sign-in and a new email (server/staffSignin.ts);
     "staff-change-old": a staff member's new email approved first from the current one, as "change-old" is for merchants.

   One table, email_codes. `ref` names what a code is for: "s:<signup_pending id>", "l:<session token hash>" or
   "c:<account id>" (staff: "sl:<waiting sign-in token hash>", "sco:<staff id>" then "sc:<staff id>"). A code is kept only as an HMAC with
   the server's key (crypto.ts blind) of its ref, the address it went to and the code (and, for a "change-old" approval,
   the new address it approves); it lives CODE_MINUTES, takes CODE_TRIES tries and works once, and a new code for the same ref ends
   the ones before it once its email went out (so only the newest email's code works; if the new email can't be sent,
   the code before it keeps working). Typing the code of an earlier email answers "expired" and costs no try: the
   person only has to look at the newest email.

   Wrong tries ("locked" for the hour, both checking and sending new codes, once REF_TRIES of them are reached):
   - per ref, across all its codes (whoever typed them), except a shopper's sign-in codes (refLockedFor);
   - per address and visitor (the address the code went to, the visitor's connection), across every ref of one kind of
     code, kept in memory: so starting again (a new sign-in, "Change my details" and a new sign-up) doesn't give new
     tries, while a stranger's wrong guesses never lock the owner out from his own connection. Across visitors the
     guesses are held back by the caps on codes sent to one address (each code takes CODE_TRIES at most). A merchant's
     2-step codes count per account and visitor instead, wherever they went (phone or email: lockPerAccount).

   Sending: at most SEND_PER_REF codes per ref in 15 minutes and SEND_PER_IP per connection in an hour, and the caps per
   address of server/email.ts (CODE_LIMITS: each kind of code its own, per visitor and per address). Only codes really
   sent count toward them, so being refused never uses them up. Sends run one at a time per ref, per address and per
   connection, so requests arriving together can't all pass the caps before the first is counted. The email is waited
   for, so the page can say when it could not be sent.

   By WhatsApp (added 15 Dec 2026): the 2-step sign-in codes ("login", "twostep") of a merchant who chose his phone
   for them go to that mobile instead (sendCodeWhatsApp, through server/whatsapp.ts), with every rule above: the same table,
   lifetime, tries, locks and caps. The row's email_hash then holds the mobile's fingerprint (crypto.ts phoneKey), so a
   code works only for the number it went to, and the caps count per mobile as they count per address.

   A shopper's sign-in codes ("sh:<mobile fingerprint>", app/api/shopper/code and verify) can be asked for and typed by
   anyone who knows a mobile, so nothing a stranger does may keep its shopper out (16 Dec 2026):
   - sending: SEND_PER_REF and the caps per mobile of server/email.ts count per mobile AND connection (shopperCaps), so
     codes asked for from other connections never use up the shopper's own. The one-a-minute rule (RESEND_SECONDS) is per
     connection too: only the connection that asked for a code sent less than a minute ago is answered "sent" without a
     new one. Another connection gets a code of its own (its caps allowing), and it ends only the codes that connection
     asked for before, never another connection's: so a stranger's requests can neither hand the shopper a code whose
     tries strangers spent nor end the code the shopper asked for. What one mobile can get from everyone is held by
     server/whatsapp.ts (30 a day per connection, half of the day's cap for all shoppers);
   - checking: CODE_TRIES per code and connection (in memory), not per code. Each connection's typed code is checked
     against the newest live code it asked for itself, else against the ref's newest live code. The connection whose
     request sent a code (its asker: the shopper, typing on the page that asked) has its tries whatever others typed;
     every other connection together has SHOPPER_SHARED_TRIES of the code (the row's attempts), so a code takes
     SHOPPER_CODE_MAX guesses at most (1 in about 67,000) and a stranger can't use up the tries of the code the shopper
     asked for. A code just used answers "ok" again (a second tab) only to the connection that used it. */

export const CODE_MINUTES = 10;
export const CODE_TRIES = 5;
export const REF_TRIES = 10;
export const SEND_PER_REF = { max: 3, minutes: 15 };
export const SEND_PER_IP = { max: 20, minutes: 60 };
/** A shopper's code: the tries of all the connections that didn't ask for it, together (see the top of this file) */
export const SHOPPER_SHARED_TRIES = 10;
/** A shopper's code: every try on it, its asker's included */
export const SHOPPER_CODE_MAX = SHOPPER_SHARED_TRIES + CODE_TRIES;
/* "rt:<order id>": the code that opens an order's return page (server/returns.ts), held back the same way: anyone can type
   an order's number, so a stranger's wrong codes must never keep its customer out */
const isShopperRef = (ref: string) => ref.startsWith("sh:") || ref.startsWith("rt:");

/* "change-old": with 2-step sign-in on, a new email is first approved from the current one (app/api/account/email).
   "staff-login" / "staff-change": Diwan staff's sign-in code and a new email in Diwan (server/staffSignin.ts); their
   words come with them (CodeEmailWords), in the member's saved language or both. */
/* "close": asking Bastah to close the account (app/api/account/close), so a session someone else got hold of can't. */
export type MerchantCodePurpose = "signup" | "login" | "change" | "twostep" | "change-old" | "close";
/* "shopper-login": a shopper signing in to his account on the stores (server/shoppers.ts), always by phone, with its own words */
export type CodePurpose = MerchantCodePurpose | "staff-login" | "staff-change" | "staff-change-old" | "shopper-login" | "order-return";
/** The approvals from the current email (merchants' and staff's): each code row names the new address it approves */
const isApproval = (purpose: string) => purpose === "change-old" || purpose === "staff-change-old";
/** An email's own words, for codes whose words aren't in codeWords (parts: both languages, server/emailWords.ts bothLangs) */
export type CodeEmailWords = { subject: string; heading: string; text: string; parts?: EmailPart[] };
export type CodeLang = "ar" | "en";

/** The language of the email: what the page asked for, else the page's saved language (server/lang.ts), else the
    browser's own language, else Arabic */
export function verifyLang(req: NextRequest, asked?: unknown): CodeLang {
  if (asked === "en" || asked === "ar") return asked;
  const saved = cookieLang(req);
  if (saved) return saved;
  const first = (req.headers.get("accept-language") ?? "").trim().slice(0, 2).toLowerCase();
  return langOr(first);
}

/** The words of each email (server/emailWords.ts codeEmail, with every other email's words) */
export function codeWords(purpose: MerchantCodePurpose, lang: CodeLang, approves = "", minutes = CODE_MINUTES) {
  /* an approval names the address it approves (partly hidden), so the owner sees at once a change to an address not his */
  return codeEmail(purpose, lang, minutes, approves ? maskEmail(approves) : "");
}

/* a "change-old" code also covers the new address it approves (`approves`: its emailKey), so it approves that one only */
const codeHash = (ref: string, emailHash: string, code: string, approves = "") => blind(`email-code:${ref}:${emailHash}${approves ? `>${approves}` : ""}:${code}`);
const approvesOf = (purpose: string, newEmail: string | null | undefined) => (isApproval(purpose) && newEmail ? emailKey(newEmail) : "");
/** The hash a code row must have for `code`: its ref, its address and, for an approval, the address it approves */
const rowHash = (ref: string, row: { purpose: string; email_hash: string; new_email: string | null }, code: string) =>
  codeHash(ref, row.email_hash, code, approvesOf(row.purpose, row.new_email));
const sameHex = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** True while this ref had REF_TRIES wrong tries in the last hour: no checking and no new codes until it passes */
export async function refLocked(ref: string): Promise<boolean> {
  const { rows } = await (await db()).query(
    `SELECT COALESCE(sum(attempts), 0)::int AS n FROM email_codes WHERE ref = $1 AND created_at > now() - interval '1 hour'`,
    [ref],
  );
  return rows[0].n >= REF_TRIES;
}
/* The lock per ref, except for a shopper's sign-in codes ("sh:<mobile fingerprint>", server/shoppers.ts shopperRef):
   anyone who knows a mobile could type ten wrong codes and keep its shopper out. Guessing his codes stays held back by
   each code's CODE_TRIES, the caps on codes sent to one mobile and app/api/shopper/verify's caps per mobile and visitor;
   the lock per address and visitor below still applies. */
const refLockedFor = (ref: string): Promise<boolean> => (isShopperRef(ref) ? Promise.resolve(false) : refLocked(ref));

/* A shopper's codes, in memory (on globalThis, like the wrong tries below): who asked for each (its row id: the
   connection whose request sent it), each connection's newest code, who used one, and each connection's tries on it.
   Kept as long as a code can be typed and a little more; after a restart nobody is a code's asker, so everyone shares
   SHOPPER_SHARED_TRIES (stricter, never looser). Two maps: the tries (one per code and connection, so strangers from
   many connections can make many) are kept apart from who asked (one per code really sent), so a flood of tries can
   never push the shopper's own asker out. */
type Held = { visitor?: string; id?: string; n: number; until: number };
const g = globalThis as { __dukkanShopperCodes?: Map<string, Held>; __dukkanShopperTries?: Map<string, Held> };
const shopperCodes = (g.__dukkanShopperCodes ??= new Map());
const shopperTries = (g.__dukkanShopperTries ??= new Map());
const HELD_MS = (CODE_MINUTES + 5) * 60_000;
function heldOf(key: string, map: Map<string, Held> = shopperCodes): Held {
  const now = Date.now();
  if (map.size > 10_000) map.forEach((v, k) => v.until < now && map.delete(k));
  if (map.size > 50_000) Array.from(map.keys()).slice(0, 5_000).forEach((k) => map.delete(k));
  let h = map.get(key);
  if (!h || h.until < now) map.set(key, (h = { n: 0, until: now + HELD_MS }));
  return h;
}
const askerKey = (id: string) => `a:${id}`;
/* one connection's tries on one code (in shopperTries) */
const triesOf = (id: string, visitor: string) => heldOf(`t:${id}|${visitor}`, shopperTries);
/* the connection whose right try used a code (for the "second tab" answer) */
const usedByKey = (id: string) => `u:${id}`;
const heldBy = (key: string, visitor: string) => {
  const a = shopperCodes.get(key);
  return !!a && a.until > Date.now() && a.visitor === visitor;
};
const askedBy = (id: string, visitor: string) => heldBy(askerKey(id), visitor);
/* the newest code this connection asked for on this ref (its row id), found directly: however many codes strangers
   asked for since, the shopper's own is never out of sight */
const mineKey = (ref: string, visitor: string) => `m:${ref}|${visitor}`;
const mineOf = (ref: string, visitor: string): string | null => {
  const m = shopperCodes.get(mineKey(ref, visitor));
  return m && m.until > Date.now() && m.id && askedBy(m.id, visitor) ? m.id : null;
};
/* what server/email.ts's caps count a shopper's codes under: his mobile from this connection (see the top of this file) */
const shopperCaps = (ref: string, id: string, visitor: string) => (isShopperRef(ref) ? `${id}|${visitor}` : id);
const sendKey = (ref: string, visitor: string) => (isShopperRef(ref) ? `code-send:${ref}|${visitor}` : `code-send:${ref}`);

/* Wrong tries per address and visitor, for one kind of code (see the top of this file). In memory, like the other
   limits (server/auth.ts): an hour from the first wrong try, REF_TRIES of them and that visitor waits. A try is counted
   before the code is compared (tries sent at the same moment can't go past the limit) and given back when it turns out
   not to be a wrong one. Kept on globalThis: the routes that send codes and the ones that check them must see the same
   counts, also across the dev server's reloads. */
const wrongTries = ((globalThis as { __dukkanCodeWrong?: Map<string, { n: number; until: number }> }).__dukkanCodeWrong ??= new Map());
const WRONG_MINUTES = 60;
const wrongKey = (purpose: string, emailHash: string, visitor: string) => `${purpose}:${emailHash}|${visitor}`;

/* A merchant's 2-step codes ("login", "twostep") go to his phone or his email, as he asks (server/twoStep.ts), so a
   lock on one place alone would let "Email me the code" give a visitor locked on the phone new tries on the email. Their
   refs are counted under the account instead (its email's fingerprint, so an account whose codes go by email counts as
   before): server/twoStep.ts names the account of each ref before its codes are sent (lockPerAccount). In memory, like
   the wrong tries, for as long as they last. */
const refAccounts = ((globalThis as { __dukkanCodeRefAccount?: Map<string, { key: string; until: number }> }).__dukkanCodeRefAccount ??= new Map());
/** The wrong tries of `ref`'s codes count for the account whose email is `email`, wherever its codes go */
export function lockPerAccount(ref: string, email: string): void {
  const now = Date.now();
  if (refAccounts.size > 10_000) refAccounts.forEach((v, k) => v.until < now && refAccounts.delete(k));
  if (refAccounts.size > 50_000) Array.from(refAccounts.keys()).slice(0, 5_000).forEach((k) => refAccounts.delete(k));
  refAccounts.set(ref, { key: emailKey(email), until: now + WRONG_MINUTES * 60_000 });
}
/* what the wrong tries of a code of `ref` that went to `destHash` count under: its account, else its address */
const lockId = (ref: string, destHash: string) => {
  const a = refAccounts.get(ref);
  return a && a.until > Date.now() ? a.key : destHash;
};
function wrongLocked(key: string): boolean {
  const w = wrongTries.get(key);
  return !!w && w.until > Date.now() && w.n >= REF_TRIES;
}
function countWrong(key: string, by: 1 | -1): void {
  const now = Date.now();
  if (wrongTries.size > 10_000) wrongTries.forEach((v, k) => v.until < now && wrongTries.delete(k));
  /* still full (random keys that haven't run out): the oldest go */
  if (wrongTries.size > 50_000) Array.from(wrongTries.keys()).slice(0, 5_000).forEach((k) => wrongTries.delete(k));
  const w = wrongTries.get(key);
  if (by < 0) {
    if (w && w.until > now && w.n > 0) w.n--;
    return;
  }
  if (!w || w.until < now) wrongTries.set(key, { n: 1, until: now + WRONG_MINUTES * 60_000 });
  else w.n++;
}

/* The visitor checking a code. checkCodeFor is called by the routes with the ref only, so it reads the request's headers
   itself (as server/auth.ts visitorIp reads them). Outside a request (never today) everyone counts as one visitor, so
   the lock is stricter, never looser. */
async function visitorNow(): Promise<string> {
  try {
    const h = await headers();
    return visitorIp({ headers: h } as unknown as NextRequest);
  } catch {
    return "unknown";
  }
}

/** After a new password (in Settings or by a reset): the account's email (and its 2-step mobile) gets its full
    allowance of sign-in codes again, so codes asked for with the old password (by someone who had it) no longer hold
    the owner back */
export async function freshSignInCodes(accountId: string | number): Promise<void> {
  const { rows } = await (await db()).query(`SELECT email, two_step_phone FROM accounts WHERE id = $1`, [accountId]);
  if (rows[0]?.email) freshCodeMail(String(rows[0].email), "login");
  if (rows[0]?.two_step_phone) freshCodeMail(capsId({ by: "phone", to: String(rows[0].two_step_phone) }), "login");
}

/** Where a code goes: an email address, or a mobile in its saved form (+9627XXXXXXXX) */
export type CodeDest = { by: "email" | "phone"; to: string };
/* the fingerprint written on the code's row (email_hash) and used for the one-at-a-time line and the wrong-try locks */
const destKey = (d: CodeDest) => (d.by === "phone" ? (phoneKey(d.to) ?? "") : emailKey(d.to));
/* what the caps of server/email.ts count a mobile under (they fingerprint what they are given): never an address */
const capsId = (d: CodeDest) => (d.by === "phone" ? `phone:${d.to}` : d.to);
/* nothing can send on this channel right now (the dev server writes codes to its console instead) */
const channelOn = (d: CodeDest) => (d.by === "phone" ? whatsappOn() : emailOn());

export type SendResult = "sent" | "failed" | "slow-down" | "locked" | "off";

/** Makes a new code for `ref` (the ones before it end once it went out) and emails it to `email`, waiting for the send.
    `approves`: for a "change-old" code, the new address it approves. It is written on the code's row when the row is
    made, never changed after, and is part of the code's hash: one approval code approves that one address only.
    `words`: the email's own words (staff codes). */
export async function sendCodeEmail(req: NextRequest, purpose: CodePurpose, ref: string, email: string, lang: CodeLang, approves = "", words?: CodeEmailWords): Promise<SendResult> {
  return sendCodeTo(req, purpose, ref, { by: "email", to: email }, lang, approves, words);
}

/** The same for a 2-step code by WhatsApp to `phone` (+9627XXXXXXXX): signing in ("login"), and turning 2-step on
    with the phone or off ("twostep"). Same rules as the emailed codes; the message is Meta's approved authentication
    template (server/whatsapp.ts). */
export async function sendCodeWhatsApp(req: NextRequest, purpose: "login" | "twostep", ref: string, phone: string, lang: CodeLang): Promise<SendResult> {
  return sendCodeTo(req, purpose, ref, { by: "phone", to: phone }, lang);
}

/** Either way, by where the code goes */
export async function sendCodeTo(req: NextRequest, purpose: CodePurpose, ref: string, dest: CodeDest, lang: CodeLang, approves = "", words?: CodeEmailWords, note?: { reused?: boolean }): Promise<SendResult> {
  /* `note.reused` becomes true when nothing was sent because the code sent less than a minute ago is still good (for a
     caller that counts the emails) */
  /* one at a time for each ref, each address and each connection: many clicks at the same moment (or many sign-ups with
     one address) wait for each other instead of all passing the caps before the first send is counted. Always taken in
     this order (ref, address, connection), so two sends can never each wait for the other. */
  const inTurn = <T>(fn: () => Promise<T>) =>
    oneAtATime(`ref:${ref}`, () => oneAtATime(`to:${destKey(dest)}`, () => oneAtATime(`ip:${visitorIp(req)}`, fn)));
  return inTurn(async () => {
    /* a code sent to this address for this ref less than a minute ago, still good: no new email (it costs, and the
       person already has a code that works). Clicking again and again sends one email. */
    const pool = await db();
    /* a shopper's code: reused only by the connection that asked for it (see the top of this file). Another connection's
       recent code is no reason not to send this one its own: strangers may have spent that code's shared tries. */
    if (isShopperRef(ref)) {
      const mine = mineOf(ref, visitorIp(req));
      const { rows: recent } = mine
        ? await pool.query(
            `SELECT 1 FROM email_codes WHERE id = $4 AND ref = $1 AND email_hash = $2 AND used_at IS NULL AND expires_at > now()
                AND created_at > now() - make_interval(secs => $3)`,
            [ref, destKey(dest), RESEND_SECONDS, mine],
          )
        : { rows: [] };
      if (recent.length) {
        if (note) note.reused = true;
        return "sent";
      }
      return sendNewCode(req, purpose, ref, dest, lang, approves, false, words);
    }
    const { rows } = await pool.query(
      `SELECT purpose, new_email FROM email_codes WHERE ref = $1 AND email_hash = $2 AND used_at IS NULL AND expires_at > now()
          AND created_at > now() - make_interval(secs => $3) ORDER BY id DESC LIMIT 1`,
      [ref, destKey(dest), RESEND_SECONDS],
    );
    const want = isApproval(purpose) ? emailKey(approves) : "";
    /* an approval is reused only for the same new address */
    if (rows[0] && approvesOf(String(rows[0].purpose), rows[0].new_email) === want) {
      if (note) note.reused = true;
      return "sent";
    }
    /* an approval asked for another new address: the codes still good for the one before end as soon as the new one is
       written (even if its email can't be sent), so no code approves an address the page no longer shows */
    let endOthers = false;
    if (isApproval(purpose)) {
      const { rows: live } = await pool.query(`SELECT purpose, new_email FROM email_codes WHERE ${LIVE}`, [ref]);
      endOthers = live.some((x) => approvesOf(String(x.purpose), x.new_email) !== want);
    }
    return sendNewCode(req, purpose, ref, dest, lang, approves, endOthers, words);
  });
}

/** The least time between two codes for the same ref (the page's "Send a new code" waits as long) */
export const RESEND_SECONDS = 60;

/* on globalThis, like the wrong tries above: a sign-up and its "send a new code" come through different routes */
const queues = ((globalThis as { __dukkanCodeQueues?: Map<string, Promise<unknown>> }).__dukkanCodeQueues ??= new Map());
export async function oneAtATime<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const before = queues.get(key) ?? Promise.resolve();
  const run = before.catch(() => {}).then(fn);
  const tail = run.catch(() => {});
  queues.set(key, tail);
  try {
    return await run;
  } finally {
    if (queues.get(key) === tail) queues.delete(key);
  }
}

/** Why a new code for `ref` to `email` would be refused right now ("off", "locked", "slow-down"), or null when it would
    be sent: the checks sendCodeEmail makes before sending, without counting anything. For a route that spends
    something first (a recovery code), so a send that will be refused is answered before it is spent. */
export async function sendRefused(req: NextRequest, purpose: CodePurpose, ref: string, email: string): Promise<Exclude<SendResult, "sent" | "failed"> | null> {
  return refusedFor(req, purpose, ref, { by: "email", to: email });
}
async function refusedFor(req: NextRequest, purpose: CodePurpose, ref: string, dest: CodeDest): Promise<Exclude<SendResult, "sent" | "failed"> | null> {
  if (!channelOn(dest) && process.env.NODE_ENV !== "development") return "off";
  /* locked for this ref, or for this address from this visitor (wrong codes on an earlier sign-in or sign-up) */
  if ((await refLockedFor(ref)) || wrongLocked(wrongKey(purpose, lockId(ref, destKey(dest)), visitorIp(req)))) return "locked";
  const visitor = visitorIp(req);
  if (codeMailLimited(shopperCaps(ref, capsId(dest), visitor), purpose, visitor) || limitReached(sendKey(ref, visitor), SEND_PER_REF.max, SEND_PER_REF.minutes) || tooManyIpSends(req)) return "slow-down";
  return null;
}

async function sendNewCode(req: NextRequest, purpose: CodePurpose, ref: string, dest: CodeDest, lang: CodeLang, approves: string, endOthers: boolean, words?: CodeEmailWords): Promise<SendResult> {
  /* without a provider for this channel nothing can be confirmed, except on the dev server, where the code is shown in
     its console */
  const devConsole = !channelOn(dest) && process.env.NODE_ENV === "development";
  const refused = await refusedFor(req, purpose, ref, dest);
  if (refused) return refused;
  const email = dest.to;
  const key = destKey(dest);
  const refKey = sendKey(ref, visitorIp(req));
  const pool = await db();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  /* written first, but ended (used_at) until its email went out: the code before it keeps working meanwhile, and stays
     good if this one can't be sent */
  const { rows } = await pool.query(
    `INSERT INTO email_codes (ref, purpose, email_hash, new_email, code_hash, expires_at, used_at)
     VALUES ($1, $2, $3, $4, $5, now() + make_interval(mins => $6), now()) RETURNING id`,
    [
      ref,
      purpose,
      key,
      purpose === "change" || purpose === "staff-change" ? seal(email) : isApproval(purpose) ? seal(approves) : null,
      codeHash(ref, key, code, isApproval(purpose) ? emailKey(approves) : ""),
      CODE_MINUTES,
    ],
  );
  const id = String(rows[0].id);
  if (endOthers) await pool.query(`UPDATE email_codes SET used_at = now() WHERE ref = $1 AND used_at IS NULL AND id <> $2`, [ref, id]);
  /* now and then, clear out what ran out more than a day ago */
  if (Math.random() < 0.05) pool.query(`DELETE FROM email_codes WHERE expires_at < now() - interval '1 day'`).catch(() => {});
  /* the staff codes always bring their words (server/staffSignin.ts) */
  const w = words ?? codeWords(purpose as MerchantCodePurpose, lang, purpose === "change-old" ? approves : "");
  try {
    if (devConsole && dest.by === "phone") console.info(`[whatsapp] (dev, WhatsApp not set up) the ${purpose} code for ${email}: ${code}`);
    else if (devConsole) console.info(`[email] (dev, no email provider) the ${purpose} code for ${email}: ${code}`);
    /* a shopper's code takes only the shoppers' share of the day's WhatsApp messages (server/whatsapp.ts) */
    else if (dest.by === "phone") await sendWhatsAppCode(email, code, lang, purpose === "shopper-login" ? { shopper: visitorIp(req) } : undefined);
    /* a staff member's code points to the owners on the team for help, a merchant's to Bastah's contact page */
    else await sendEmail({ to: email, subject: w.subject, heading: w.heading, text: w.text, lang, code, parts: words?.parts, ...(purpose.startsWith("staff-") ? { help: "staff" as const } : {}) });
  } catch (e) {
    /* logged without the code. Nobody got this code, so it stays ended. The ones before it stay good when they went to
       this same address (the person still has that email); one sent to another address ends, since the person moved on
       from it (a new email asked for in Settings). Not for a 2-step code ("login", "twostep"): its ref's codes go to the
       phone by WhatsApp or, when that fails or he asks for it, to the account's email (server/twoStep.ts), both still his,
       so a failed send to one never ends a code he already got on the other (the emailed code of the last fallback, or
       the last WhatsApp message). Turning
       it on with a phone checks the code went to the number typed (app/api/auth/totp/setup). */
    console.error(`[${dest.by === "phone" ? "whatsapp" : "email"}] the ${purpose} code could not be sent:`, (e as Error)?.message ?? e);
    if (purpose !== "login" && purpose !== "twostep") await pool.query(`UPDATE email_codes SET used_at = now() WHERE ref = $1 AND used_at IS NULL AND email_hash <> $2`, [ref, key]).catch(() => {});
    return "failed";
  }
  /* sent: this code is the good one from now on (its 10 minutes start now), and the ones before it end, in one step.
     Unless it was cancelled meanwhile ("Keep my current email" while the email was on its way): then it stays ended. */
  if (isShopperRef(ref)) {
    /* a shopper's code ends only the codes this same connection asked for before: another connection's (the shopper's,
       when this is a stranger) stay good (see the top of this file). Sends of one ref run one at a time, so nothing
       changes between this look and the update. */
    const visitor = visitorIp(req);
    /* each send of a connection ends its one before, so its newest is the only one of its codes still good */
    const before = mineOf(ref, visitor);
    const mineBefore = before && before !== id ? [before] : [];
    await pool.query(
      `UPDATE email_codes
          SET used_at = CASE WHEN id = $2 AND cancelled_at IS NULL THEN NULL ELSE COALESCE(used_at, now()) END,
              expires_at = CASE WHEN id = $2 THEN now() + make_interval(mins => $3) ELSE expires_at END
        WHERE ref = $1 AND (id = $2 OR (used_at IS NULL AND id = ANY($4::bigint[])))`,
      [ref, id, CODE_MINUTES, mineBefore],
    );
  } else {
    await pool.query(
      `UPDATE email_codes
          SET used_at = CASE WHEN id = $2 AND cancelled_at IS NULL THEN NULL ELSE COALESCE(used_at, now()) END,
              expires_at = CASE WHEN id = $2 THEN now() + make_interval(mins => $3) ELSE expires_at END
        WHERE ref = $1 AND (id = $2 OR used_at IS NULL)`,
      [ref, id, CODE_MINUTES],
    );
  }
  noteCodeMail(shopperCaps(ref, capsId(dest), visitorIp(req)), purpose, visitorIp(req));
  countTry(refKey, SEND_PER_REF.minutes);
  /* a shopper's code: the connection that asked for it keeps its own tries on it (see the top of this file) */
  if (isShopperRef(ref)) {
    heldOf(askerKey(id)).visitor = visitorIp(req);
    const m = heldOf(mineKey(ref, visitorIp(req)));
    m.id = id;
    m.until = Date.now() + HELD_MS;
  }
  countIpSend(req);
  return "sent";
}

/* sends per connection: counted only when sent (see the top of this file) */
const ipKeyOf = (req: NextRequest) => `code-send-ip:${visitorIp(req)}`;
function tooManyIpSends(req: NextRequest): boolean {
  return limitReached(ipKeyOf(req), SEND_PER_IP.max, SEND_PER_IP.minutes);
}
function countIpSend(req: NextRequest): void {
  countTry(ipKeyOf(req), SEND_PER_IP.minutes);
}

export type CheckResult =
  | { result: "ok"; emailHash: string; newEmail: string | null; again: boolean }
  | { result: "wrong" | "expired" | "too-many" | "locked" };

/* the ref's code still good now: one at most (a new code ends the ones before it) */
/* a code that can still be typed: not used, not cancelled, not run out */
const LIVE = `ref = $1 AND used_at IS NULL AND cancelled_at IS NULL AND expires_at > now()`;

/** Checks a typed code against the newest code sent for `ref`. "ok" also gives the address it went to (and, for a
    change, the new email). `again`: the same right code was just used (sent twice, from two tabs at once): the caller
    answers as it did the first time instead of "expired". */
export async function checkCodeFor(ref: string, code: string): Promise<CheckResult> {
  const pool = await db();
  if (await refLockedFor(ref)) return { result: "locked" };
  const visitor = await visitorNow();
  /* the good code's kind and address, for the lock per address and visitor (see the top of this file) */
  const isShopper = isShopperRef(ref);
  const { rows: good } = await pool.query(`SELECT id, purpose, email_hash FROM email_codes WHERE ${LIVE} ORDER BY id DESC LIMIT 1`, [ref]);
  /* a shopper's ref can hold several live codes (one per connection that asked): this connection's own newest, else the
     newest (see the top of this file) */
  const mine = isShopper ? mineOf(ref, visitor) : null;
  const own = mine ? (await pool.query(`SELECT id, purpose, email_hash FROM email_codes WHERE ${LIVE} AND id = $2`, [ref, mine])).rows : [];
  const pick = own[0] ?? good[0];
  const wk = pick ? wrongKey(String(pick.purpose), lockId(ref, String(pick.email_hash)), visitor) : null;
  if (wk && wrongLocked(wk)) return { result: "locked" };
  /* a shopper's code: CODE_TRIES for each connection, and the row's attempts hold everyone's tries together, up to
     SHOPPER_SHARED_TRIES for the connections that didn't ask for it (see the top of this file) */
  const shopper = isShopper && pick ? { id: String(pick.id), mine: triesOf(String(pick.id), visitor) } : null;
  if (shopper && shopper.mine.n >= CODE_TRIES) return { result: "too-many" };
  /* one try more, counted before the code is compared, so tries sent at the same moment can't go past the limit (in
     memory right after the look above, with nothing waited for in between); given back below when it wasn't wrong */
  if (wk) countWrong(wk, 1);
  if (shopper) shopper.mine.n++;
  const giveBack = () => {
    if (wk) countWrong(wk, -1);
    if (shopper && shopper.mine.n > 0) shopper.mine.n--;
  };
  const cap = !shopper ? CODE_TRIES : askedBy(shopper.id, visitor) ? SHOPPER_CODE_MAX : SHOPPER_SHARED_TRIES;
  const { rows } = await pool.query(
    shopper
      ? `UPDATE email_codes SET attempts = attempts + 1
          WHERE id = $3 AND ${LIVE} AND attempts < $2
          RETURNING id, purpose, email_hash, new_email, code_hash, attempts`
      : `UPDATE email_codes SET attempts = attempts + 1
          WHERE id = (SELECT id FROM email_codes WHERE ${LIVE} ORDER BY id DESC LIMIT 1) AND attempts < $2
          RETURNING id, purpose, email_hash, new_email, code_hash, attempts`,
    shopper ? [ref, cap, shopper.id] : [ref, CODE_TRIES],
  );
  type Row = { id: string; purpose: string; email_hash: string; new_email: string | null; code_hash: string; attempts: number };
  const r = rows[0] as Row | undefined;
  /* the right code: it ends, and this visitor's wrong tries on this address are forgotten, as a right password forgets
     them. `back`: a try counted on another code for this same typing, given back too. */
  const signIn = async (row: Row, back?: Held): Promise<CheckResult> => {
    const used = await pool.query(`UPDATE email_codes SET used_at = now(), confirmed_at = now() WHERE id = $1 AND used_at IS NULL`, [row.id]);
    giveBack();
    if (back && back.n > 0) back.n--;
    if (used.rowCount !== 1) return { result: "expired" };
    if (wk) wrongTries.delete(wk);
    /* a shopper's right code: the other connections' codes of his ref end too (he is in; left live they would only be
       more codes to guess), and only this connection gets the "second tab" answer */
    if (isShopper) {
      heldOf(usedByKey(String(row.id))).visitor = visitor;
      await pool.query(`UPDATE email_codes SET used_at = now() WHERE ${LIVE}`, [ref]);
    }
    return { result: "ok", emailHash: row.email_hash, newEmail: row.new_email ?? null, again: false };
  };
  if (!r) {
    giveBack();
    /* just used by the same right code (a second tab): "ok" again, for a few minutes only. A shopper's, only to the
       connection that used it: this look costs no try, so for anyone else it would be free guesses at the code he just
       signed in with. */
    const { rows: done } = await pool.query(
      `SELECT id, purpose, email_hash, new_email, code_hash FROM email_codes WHERE ref = $1 AND confirmed_at > now() - interval '5 minutes' ORDER BY id DESC LIMIT 1`,
      [ref],
    );
    if (done[0] && (!isShopper || heldBy(usedByKey(String(done[0].id)), visitor)) && sameHex(rowHash(ref, done[0], code), done[0].code_hash))
      return { result: "ok", emailHash: done[0].email_hash, newEmail: done[0].new_email ?? null, again: true };
    /* this code's tries are used up, or there is no good code (never sent, ran out, used, or a newer one was sent) */
    const { rows: live } = await pool.query(`SELECT 1 FROM email_codes WHERE ${LIVE} LIMIT 1`, [ref]);
    return { result: live.length ? "too-many" : "expired" };
  }
  if (!sameHex(rowHash(ref, r, code), r.code_hash)) {
    /* A shopper's connection with a code of its own, and a newer code of his ref still good (asked for on another
       connection: a code on the laptop, then one on the phone, and he types the newest WhatsApp message on the laptop).
       That newer code is tried too, with the tries of a connection that didn't ask for it (CODE_TRIES for this
       connection, the row's shared SHOPPER_SHARED_TRIES, SHOPPER_CODE_MAX in all for its asker), so it is no free guess.
       Its try is counted before it is compared, like the one above; given back when it wasn't tried or was right. */
    const newest = good[0];
    if (shopper && own[0] && newest && String(newest.id) !== shopper.id) {
      const newId = String(newest.id);
      const t = triesOf(newId, visitor);
      if (t.n < CODE_TRIES) {
        t.n++;
        const { rows: other } = await pool.query(
          `UPDATE email_codes SET attempts = attempts + 1
            WHERE id = $3 AND ${LIVE} AND attempts < $2
            RETURNING id, purpose, email_hash, new_email, code_hash, attempts`,
          [ref, askedBy(newId, visitor) ? SHOPPER_CODE_MAX : SHOPPER_SHARED_TRIES, newId],
        );
        const o = other[0] as Row | undefined;
        if (!o) {
          if (t.n > 0) t.n--;
        } else if (sameHex(rowHash(ref, o, code), o.code_hash)) {
          /* right: the try on this connection's own code wasn't a wrong one either */
          await pool.query(`UPDATE email_codes SET attempts = attempts - 1 WHERE id = $1 AND attempts > 0`, [r.id]);
          return signIn(o, t);
        }
      }
    }
    /* the code of an earlier email of this ref (a newer one was sent since): not a guess, so the try is given back and
       the answer is "expired", which tells the person to use the newest email. Matching an old code gives nothing away:
       it can't be used any more. */
    /* A shopper's ref: only codes that can't be typed any more. Another connection's live code is not an earlier email:
       matching it must cost the try like any wrong code, or this answer would tell a stranger which guess is that
       connection's code. */
    const { rows: before } = await pool.query(
      isShopper
        ? `SELECT purpose, email_hash, new_email, code_hash FROM email_codes
            WHERE ref = $1 AND id <> $2 AND confirmed_at IS NULL AND created_at > now() - interval '1 hour'
              AND (used_at IS NOT NULL OR cancelled_at IS NOT NULL OR expires_at <= now())
            ORDER BY id DESC LIMIT 10`
        : `SELECT purpose, email_hash, new_email, code_hash FROM email_codes
            WHERE ref = $1 AND id < $2 AND confirmed_at IS NULL AND created_at > now() - interval '1 hour'
            ORDER BY id DESC LIMIT 10`,
      [ref, r.id],
    );
    if ((before as { purpose: string; email_hash: string; new_email: string | null; code_hash: string }[]).some((b) => sameHex(rowHash(ref, b, code), b.code_hash))) {
      await pool.query(`UPDATE email_codes SET attempts = attempts - 1 WHERE id = $1 AND attempts > 0`, [r.id]);
      giveBack();
      return { result: "expired" };
    }
    if ((await refLockedFor(ref)) || (wk && wrongLocked(wk))) return { result: "locked" };
    return { result: (shopper ? shopper.mine.n : r.attempts) >= CODE_TRIES ? "too-many" : "wrong" };
  }
  return signIn(r);
}

/* Codes a stranger can ask for with only an address or an order's number: signing up (each try has its own "s:" ref, all
   to one address) and an order's return page. The day's 6-digit ones can be used up by strangers from many connections;
   a long code (server/longCodes.ts) goes then, under a ref of its own that names the address or the order itself:
   - "sa:<address fingerprint>": right for any sign-up waiting for that address, in the browser it is typed in (it shows
     who reads the mailbox; a stranger's sign-up with the same address never sees it);
   - "rl:<order id>": right for that order.
   So nobody is refused a code because of what others asked for, and one mailbox gets at most one an hour. */
export const longSignupRef = (emailHash: string) => `sa:${emailHash}`;
export const longReturnRef = (orderId: string | number) => `rl:${orderId}`;

/** The code asked for (`short`), or, when the 6-digit ones are used up for now, a long one to the same address.
    `words`: the long one's email (it says how long it works). */
export async function sendCodeOrLong(
  req: NextRequest, purpose: "signup" | "order-return", short: () => Promise<SendResult>, longRef: string, email: string, lang: CodeLang, words: CodeEmailWords,
): Promise<{ sent: SendResult; long: boolean }> {
  const sent = await short();
  if (sent !== "slow-down") return { sent, long: false };
  return { sent: await sendLongCode(req, purpose, longRef, email, lang, words), long: true };
}

async function sendLongCode(req: NextRequest, purpose: CodePurpose, ref: string, email: string, lang: CodeLang, w: CodeEmailWords): Promise<SendResult> {
  if (!emailOn() && process.env.NODE_ENV !== "development") return "off";
  return oneAtATime(`ref:${ref}`, async () => {
    const pool = await db();
    const key = emailKey(email);
    const { rows: there } = await pool.query(`SELECT 1 FROM email_codes WHERE ${LIVE} AND email_hash = $2 AND expires_at > now() + make_interval(mins => $3) LIMIT 1`, [ref, key, LONG_LEFT]);
    if (there.length) return "sent";
    /* this connection's own sends of the hour, whatever they were for */
    if (tooManyIpSends(req)) return "slow-down";
    const code = newLongCode();
    /* written first and ended until its email went out, as a 6-digit one: a failed one is never "already sent" */
    const { rows } = await pool.query(
      `INSERT INTO email_codes (ref, purpose, email_hash, code_hash, expires_at, used_at) VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5), now()) RETURNING id`,
      [ref, purpose, key, codeHash(ref, key, code), LONG_MINUTES],
    );
    try {
      if (!emailOn()) console.info(`[email] (dev, no email provider) the ${purpose} code for ${email}: ${shownLong(code)}`);
      else await sendEmail({ to: email, subject: w.subject, heading: w.heading, text: w.text, lang, code: shownLong(code) });
    } catch (e) {
      console.error(`[email] the ${purpose} code could not be sent:`, (e as Error)?.message ?? e);
      return "failed";
    }
    await pool.query(`UPDATE email_codes SET used_at = NULL, expires_at = now() + make_interval(mins => $2) WHERE id = $1`, [rows[0].id, LONG_MINUTES]);
    countIpSend(req);
    return "sent";
  });
}

/** Checks a typed code: a long one against `longRef`'s, 6 digits against `ref`'s (checkCodeFor). A long one can't be
    guessed, so its tries aren't counted; the right one is "ok" again for 5 minutes (a second tab, a lost answer). */
export async function checkCodeOrLong(ref: string, longRef: string, code: string): Promise<CheckResult> {
  if (!isLong(code)) return checkCodeFor(ref, code);
  const pool = await db();
  const { rows } = await pool.query(
    `SELECT id, email_hash, code_hash, confirmed_at IS NOT NULL AS again FROM email_codes WHERE (${LIVE}) OR (ref = $1 AND confirmed_at > now() - interval '5 minutes')`,
    [longRef],
  );
  if (!rows.length) return { result: "expired" };
  const r = rows.find((x) => sameHex(codeHash(longRef, String(x.email_hash), code), String(x.code_hash)));
  if (!r) return { result: "wrong" };
  /* used: the others of its ref end with it */
  if (!r.again) await pool.query(`UPDATE email_codes SET used_at = now(), confirmed_at = CASE WHEN id = $2 THEN now() ELSE confirmed_at END WHERE ${LIVE}`, [longRef, r.id]);
  return { result: "ok", emailHash: String(r.email_hash), newEmail: null, again: !!r.again };
}

/** Whether what waits to be typed for `ref` is `longRef`'s long code: none of its own is good, and a long one is */
export async function waitsForLong(ref: string, longRef: string): Promise<boolean> {
  const { rows } = await (await db()).query(
    `SELECT ref FROM email_codes WHERE ref = ANY($1) AND used_at IS NULL AND cancelled_at IS NULL AND expires_at > now()`,
    [[ref, longRef]],
  );
  return rows.length > 0 && rows.every((r) => r.ref === longRef);
}

/** Ends every code still good for `ref`. `cancel`: given up (an email change cancelled), so nothing is waiting any more. */
export async function endCodes(ref: string, cancel = false): Promise<void> {
  /* in the same line as this ref's sends (sendCodeEmail), so a code still on its way is ended after it is written, never
     brought back to life by its send finishing after the cancel */
  return oneAtATime(`ref:${ref}`, () => endCodesNow(ref, cancel));
}
async function endCodesNow(ref: string, cancel: boolean): Promise<void> {
  await (await db()).query(
    `UPDATE email_codes SET used_at = COALESCE(used_at, now()), cancelled_at = CASE WHEN $2 THEN now() ELSE cancelled_at END
      WHERE ref = $1 AND (used_at IS NULL OR ($2 AND confirmed_at IS NULL AND cancelled_at IS NULL))`,
    [ref, cancel],
  );
}

/** The new email an account asked to move to in Settings and hasn't confirmed or cancelled yet (the last day), or null */
export async function pendingEmailChange(accountId: string): Promise<string | null> {
  const { rows } = await (await db()).query(
    `SELECT new_email, confirmed_at, cancelled_at FROM email_codes
      WHERE ref = $1 AND purpose = 'change' AND created_at > now() - interval '1 day' ORDER BY id DESC LIMIT 1`,
    [`c:${accountId}`],
  );
  const r = rows[0];
  return r && !r.confirmed_at && !r.cancelled_at && r.new_email ? String(r.new_email) : null;
}

/** A per-connection limit on the code routes' requests, before anything else is looked at */
export const codeRouteBusy = (req: NextRequest, what: string) => tooMany(req, `email-code-${what}`, 60, 15);

/** "a••••@example.com": an address shown to someone who may not have typed it (signing in with a mobile number) */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!domain) return email;
  return `${user.slice(0, Math.min(2, user.length))}${"•".repeat(Math.max(2, Math.min(6, user.length - 2)))}@${domain}`;
}
