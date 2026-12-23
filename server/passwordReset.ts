import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import type { PoolClient } from "pg";
import { savedMobile } from "@/components/phone";
import { emailOf } from "@/components/safe";
import { clearFailures, countTry, hashPassword, limitReached, lockSignIns, visitorIp } from "./auth";
import { blind, emailKey, phoneKey } from "./crypto";
import { db } from "./db";
import { isLong, LONG_LEFT, LONG_MINUTES, newLongCode, shownLong } from "./longCodes";
import { canSendCode, phoneCodesByEmail, sendCode, type CodeChannel, type CodeLang } from "./sendCode";
import { logMerchant } from "./merchantLog";
import { freshSignInCodes } from "./emailVerify";
import { cookieLang } from "./lang";
import { langOf, langOr } from "@/components/langs";
import { EMAIL_MAX } from "@/components/limits";

/* A forgotten password, by a one-time code (app/api/auth/reset/...). The merchant types the email or mobile of his
   account, gets a 6-digit code there (server/sendCode.ts), types it, and picks a new password.

   - Nobody can learn from it which emails and mobiles have an account: asking for a code always answers the same, after
     about the same wait, and a row is written either way (for an unknown email or mobile its code can never match), so
     checking a code answers "wrong", "expired" and "too-many" the same way too.
   - The code is kept only as an HMAC with the server's key (crypto.ts blind), lives 10 minutes and works once. Asking
     again does not end a code that is still good (someone who only knows the email must not be able to cancel the
     owner's code by asking for new ones): every good code of that email or mobile works, until one of them is used.
   - Wrong tries never let a stranger close the owner's reset. The connection that asked for a code has CODE_TRIES of its
     own on it, which nobody else can use up. A code asked for elsewhere (asked on the laptop, typed on the phone) is
     compared too, out of SHARED_TRIES, which all the connections that didn't ask share for that email or mobile.
   - Asking is never refused for what others did either. The first codes of a day are the 6-digit ones (SHORT_CODES);
     once those are used up, by anyone, a code is a long one instead (server/longCodes.ts): too long to guess, so its tries
     need no limit and nobody can use them up. It lives LONG_MINUTES, and while it has LONG_LEFT of them left asking again
     sends nothing new: the code already in the mailbox is the answer. So one mailbox gets at most one an hour.
   What it comes to, for one email or mobile, from however many connections: 34 messages a day (10 short, 24 long; one more
   for each code really used), and 70 guesses a day at 6-digit codes (10 codes x 5, and 20 shared): 1 chance in 14,000.
   A long code is one of 2^50. All counted in the table, under one lock per email or mobile, so nothing is lost by a
   restart and requests sent at once can't pass a limit together.
   - A right code gives a reset token (32 random bytes; only its SHA-256 is kept) good for one password change within 15
     minutes. Changing the password ends every session of the account (on every device), and the sign-in that follows
     still asks for the 2-step code when the account has it on: nothing here signs anyone in. */

export const CODE_MINUTES = 10;
export const TOKEN_MINUTES = 15;
export const CODE_TRIES = 5;
/* wrong tries on codes the connection didn't ask for, for one email or mobile: one connection's in an hour, and everyone's
   in an hour and in a day (each code compared counts one) */
export const SHARED_TRIES = { visitor: 4, hour: 10, day: 20 };
/* the 6-digit codes of one email or mobile: one connection's in 15 minutes, an hour and a day, and everyone's. Unknown
   emails and mobiles are counted exactly like real ones (a row is made for them too), so nothing here says which ones
   have an account. */
export const SHORT_CODES = { visitor: { quarter: 3, hour: 4, day: 5 }, all: { hour: 6, day: 10 } };
/* every request from one connection, whatever email or mobile (in the route) */
export const SEND_PER_IP = { max: 10, minutes: 60 };

export type Contact = { channel: CodeChannel; saved: string; key: string };

/** What was typed, as an email (lower case) or a Jordan mobile in its saved form (+9627XXXXXXXX), with its fingerprint;
    null when it is neither */
export function contactOf(v: unknown): Contact | null {
  if (typeof v !== "string" || v.length > EMAIL_MAX) return null;
  const mobile = savedMobile(v);
  if (mobile) return { channel: "phone", saved: mobile, key: phoneKey(mobile) as string };
  const email = emailOf(v);
  return email ? { channel: "email", saved: email, key: emailKey(email) } : null;
}

/** The language the page asked for the code's message in, or null (then requestCode works it out) */
export const codeLang = (v: unknown): CodeLang | null => langOf(v);

/* the address the request came from (as tooMany in server/auth.ts reads it), kept only as a keyed fingerprint */
const ipOf = (req: NextRequest) => visitorIp(req);
const ipHash = (req: NextRequest) => blind(`reset-ip:${ipOf(req)}`);

const codeHash = (contactKey: string, code: string) => blind(`reset-code:${contactKey}:${code}`);
const tokenHash = (t: string) => createHash("sha256").update(t).digest("hex");
const sameHex = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const canSendTo = (c: Contact) => canSendCode(c.channel);

/* one request at a time for each email or mobile, in one transaction, so none counts before another is written */
async function inTurn<T>(c: Contact, work: (q: PoolClient) => Promise<T>): Promise<T> {
  const q = await (await db()).connect();
  try {
    await q.query("BEGIN");
    await q.query(`SELECT pg_advisory_xact_lock(hashtextextended('password-reset:' || $1::text, 0))`, [c.key]);
    const r = await work(q);
    await q.query("COMMIT");
    return r;
  } catch (e) {
    await q.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    q.release();
  }
}

/* long codes whose message could not be sent: asking again sends a new one instead of waiting for theirs */
const notSent = new Set<string>();

/** Makes a code for this email or mobile and sends it when an account has it. Gives back only which kind of code it is
    (`long`), decided the same way whether there is an account or not. */
export async function requestCode(req: NextRequest, c: Contact, asked: CodeLang | null): Promise<{ long: boolean }> {
  const pool = await db();
  const col = c.channel === "phone" ? "phone_hash" : "email_hash";
  const { a, code, long, id } = await inTurn(c, async (q) => {
    /* the account row is read FOR SHARE, so a change of its email or mobile (app/api/account PUT) waits for this code to
       be written, and then ends it; or it went first, and this reads the new email or mobile */
    const { rows } = await q.query(`SELECT id, email, phone, lang FROM accounts WHERE ${col} = $1 LIMIT 1 FOR SHARE`, [c.key]);
    const a = rows[0] as { id: string; email: string; phone: string; lang: string | null } | undefined;
    const { rows: n } = await q.query(
      `SELECT count(*) FILTER (WHERE mine AND age < interval '15 minutes')::int AS my_quarter, count(*) FILTER (WHERE mine AND age < interval '1 hour')::int AS my_hour,
              count(*) FILTER (WHERE mine)::int AS my_day, count(*) FILTER (WHERE age < interval '1 hour')::int AS hour, count(*)::int AS day
         FROM (SELECT ip_hash = $2 AS mine, now() - created_at AS age FROM password_resets
                WHERE contact_hash = $1 AND created_at > now() - interval '1 day' AND ${SHORT}) x`,
      [c.key, ipHash(req)],
    );
    const { visitor: me, all } = SHORT_CODES;
    const long = n[0].my_quarter >= me.quarter || n[0].my_hour >= me.hour || n[0].my_day >= me.day || n[0].hour >= all.hour || n[0].day >= all.day;
    if (long) {
      const { rows: there } = await q.query(
        `SELECT id FROM password_resets WHERE ${LIVE} AND account_id IS NOT DISTINCT FROM $2::bigint AND expires_at > now() + make_interval(mins => $3)`,
        [c.key, a ? a.id : null, LONG_LEFT],
      );
      if (there.some((r) => !notSent.has(String(r.id)))) return { a: undefined, code: "", long, id: "" };
    }
    const code = long ? newLongCode() : String(randomInt(0, 1_000_000)).padStart(6, "0");
    /* nobody has it: a code nobody knows, so this row can never be used, but it answers like a real one */
    const hash = codeHash(c.key, a ? code : randomBytes(16).toString("hex"));
    const { rows: made } = await q.query(
      `INSERT INTO password_resets (account_id, contact_hash, code_hash, channel, expires_at, ip_hash)
       VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5), $6) RETURNING id`,
      [a ? a.id : null, c.key, hash, c.channel, long ? LONG_MINUTES : CODE_MINUTES, ipHash(req)],
    );
    return { a, code, long, id: String(made[0].id) };
  });
  /* now and then, clear out what ran out more than a day ago */
  if (Math.random() < 0.05)
    pool.query(`DELETE FROM password_resets WHERE expires_at < now() - interval '1 day' AND (token_expires_at IS NULL OR token_expires_at < now() - interval '1 day')`).catch(() => {});
  if (!a) return { long };
  /* sent to what the account has (the same as what was typed, in its saved form). Not waited for: a slow provider must
     not make a real account answer later than an unknown one. Its failure is logged without the code. */
  const byEmail = c.channel === "phone" && phoneCodesByEmail();
  const to = c.channel === "phone" && !byEmail ? a.phone : a.email;
  /* in the person's own language: what the page showed when it was asked for, else this browser's chosen language, else
     the language the account last used Bastah in, else the browser's own language, else Arabic */
  const first = (req.headers.get("accept-language") ?? "").trim().slice(0, 2).toLowerCase();
  const lang: CodeLang = asked ?? cookieLang(req) ?? langOf(a.lang) ?? (langOr(first));
  void sendCode(byEmail ? "email" : c.channel, to, long ? shownLong(code) : code, lang, long ? LONG_MINUTES : CODE_MINUTES).catch((e) => {
    if (long) {
      if (notSent.size > 1_000) notSent.clear();
      notSent.add(id);
    }
    console.error("[reset] the code could not be sent:", (e as Error)?.message ?? e);
  });
  return { long };
}

export type CheckResult = { result: "ok"; token: string } | { result: "wrong" | "expired" | "too-many" };

/* the codes still good for this email or mobile */
const LIVE = `contact_hash = $1 AND used_at IS NULL AND verified_at IS NULL AND expires_at > now()`;
/* a 6-digit code (a long one lives longer) */
const SHORT = `expires_at <= created_at + interval '${CODE_MINUTES} minutes'`;
/* a reset whose email or mobile is no longer the account's (it was changed since) is never good */
const STILL_THEIRS = `EXISTS (SELECT 1 FROM accounts x WHERE x.id = password_resets.account_id AND (x.email_hash = password_resets.contact_hash OR x.phone_hash = password_resets.contact_hash))`;

/** Checks a code typed for this email or mobile against its codes that are still good (the rules: top of this file) */
export async function checkCode(req: NextRequest, c: Contact, code: string): Promise<CheckResult> {
  const typed = codeHash(c.key, code);
  const short = !isLong(code);
  return inTurn(c, async (q) => {
    const { rows } = await q.query(
      `SELECT id, account_id, code_hash, attempts, ip_hash = $2 AS mine FROM password_resets WHERE ${LIVE} AND (${SHORT}) = $3 ORDER BY id DESC`,
      [c.key, ipHash(req), short],
    );
    const live = rows as { id: string; account_id: string | null; code_hash: string; attempts: number; mine: boolean }[];
    if (!live.length) return { result: "expired" };
    /* a long code can't be guessed: compared with every good one, nothing to count */
    let open = live;
    const shared = `reset-shared:${c.key}|${visitorIp(req)}`;
    const own = live.filter((l) => l.mine);
    if (short) {
      const { rows: n } = await q.query(
        `SELECT COALESCE(sum(shared_tries) FILTER (WHERE created_at > now() - interval '1 hour'), 0)::int AS hour, COALESCE(sum(shared_tries), 0)::int AS day
           FROM password_resets WHERE contact_hash = $1 AND created_at > now() - interval '1 day'`,
        [c.key],
      );
      const room = limitReached(shared, SHARED_TRIES.visitor, 60) ? 0 : Math.min(SHARED_TRIES.hour - n[0].hour, SHARED_TRIES.day - n[0].day);
      open = [...own.filter((l) => l.attempts < CODE_TRIES), ...live.filter((l) => !l.mine).slice(0, Math.max(0, room))];
      if (!open.length) return { result: "too-many" };
    }
    /* every one is compared, whichever matches, so the time taken says nothing about which one */
    let match: string | null = null;
    for (const l of open) if (sameHex(typed, l.code_hash) && l.account_id && match === null) match = l.id;
    if (!match) {
      if (!short) return { result: "wrong" };
      /* one try on each code it was compared with */
      await q.query(
        `UPDATE password_resets SET attempts = attempts + (ip_hash = $2)::int, shared_tries = shared_tries + (ip_hash <> $2)::int WHERE id = ANY($1::bigint[])`,
        [open.map((l) => l.id), ipHash(req)],
      );
      if (open.some((l) => !l.mine)) countTry(shared, 60);
      /* "too-many" also when a code it might have been was not compared (no shared tries left): a new one is the way */
      const more = own.length ? own.some((l) => l.attempts + 1 < CODE_TRIES) : open.length === live.length;
      return { result: more ? "wrong" : "too-many" };
    }
    const token = randomBytes(32).toString("base64url");
    const done = await q.query(
      `UPDATE password_resets SET verified_at = now(), token_hash = $2, token_expires_at = now() + make_interval(mins => $3)
        WHERE id = $1 AND ${STILL_THEIRS}`,
      [match, tokenHash(token), TOKEN_MINUTES],
    );
    if (done.rowCount !== 1) return { result: "expired" };
    /* one code was used: the others of this email or mobile end with it */
    await q.query(`UPDATE password_resets SET used_at = now() WHERE ${LIVE} AND id <> $2`, [c.key, match]);
    return { result: "ok", token };
  });
}

/** Sets the new password with a reset token, once. Ends every session of the account. "expired": the token is not
    good (wrong, more than 15 minutes old, or already used). */
export async function setNewPassword(token: string, password: string): Promise<"ok" | "expired"> {
  const pool = await db();
  /* the slow part first, outside the transaction */
  const hash = await hashPassword(password);
  const client = await pool.connect();
  let accountId: string;
  try {
    await client.query("BEGIN");
    /* the account's sign-in lock first: no sign-in with the old password can finish beside this (server/auth.ts) */
    const { rows: whose } = await client.query(`SELECT account_id FROM password_resets WHERE token_hash = $1 AND account_id IS NOT NULL`, [tokenHash(token)]);
    if (whose[0]) await lockSignIns(client, String(whose[0].account_id));
    const { rows } = await client.query(
      `SELECT id, account_id FROM password_resets
        WHERE token_hash = $1 AND used_at IS NULL AND token_expires_at > now() AND account_id IS NOT NULL AND ${STILL_THEIRS}
        FOR UPDATE`,
      [tokenHash(token)],
    );
    if (!rows[0]) {
      await client.query("ROLLBACK");
      return "expired";
    }
    accountId = String(rows[0].account_id);
    await client.query(`UPDATE accounts SET password_hash = $2 WHERE id = $1`, [accountId, hash]);
    await client.query(`UPDATE password_resets SET used_at = now() WHERE account_id = $1 AND used_at IS NULL`, [accountId]);
    /* signed out everywhere, as a password change in settings signs out the other devices (this browser has no session
       of the account to keep: he signs in next, with the new password and, if it is on, his 2-step code) */
    await client.query(`DELETE FROM sessions WHERE account_id = $1`, [accountId]);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
  /* wrong passwords typed before (by him, or by someone trying) no longer hold back his sign-in with the new one
     (app/api/auth/login counts them under this key) */
  clearFailures(`login:account:${accountId}`);
  logMerchant(accountId, "password.reset");
  await freshSignInCodes(accountId).catch(() => {});
  return "ok";
}
