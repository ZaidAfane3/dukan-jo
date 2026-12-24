import { createHash, randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import type { Pool, PoolClient } from "pg";
import { feeIsOpen } from "@/components/feeOpen";
import { jordanMobile, savedMobile } from "@/components/phone";
import { cleanLine, cleanLines, safeStoredImage } from "@/components/safe";
import { lineNames } from "@/components/productWords";
import { latestBirthday } from "@/components/records";
import { RATING_TEXT_MAX } from "@/components/storefront/ratingRules";
import { cleanSetup } from "@/components/safeAccount";
import { visitorEmail } from "@/components/safeOrder";
import { secureCookies } from "./auth";
import { blind, seal } from "./crypto";
import { db } from "./db";
import { liveOrderSql, nextCodeCols, nextCodeRow, nextCodeRules, usableNextCode } from "./nextOrderCodes";
import { SHOPPER_SCHEMA } from "./shopperSchema";
import { storeToday } from "@/components/jordanTime";
import { joinSaved } from "./store/read";
import { SHOPPER_NAME_MAX } from "@/components/limits";
import { isPaid } from "@/components/storeNumbers";

/* Shoppers' accounts on Bastah stores (owner, 16 Dec 2026). The tables: server/shopperSchema.ts. The pages: the store's
   account icon and «حسابي» pages (components/storefront/ShopperAccount.tsx), through app/api/shopper/*.

   One account across every Bastah store, keyed by the shopper's Jordan mobile. It is made by his first order placed with
   that mobile (placeStoreOrder calls noteShopperOrder in the order's own transaction), never by a sign-up; every order
   placed with that mobile in any store is his. He signs in with his mobile and a 6-digit code Bastah sends to it
   (server/emailVerify.ts, purpose "shopper-login", ref "sh:<phone fingerprint>"), every time: no password.

   Privacy: his mobile, names, email, birthday and gender are sealed (crypto.ts seal); the account and his orders are found
   by a keyed fingerprint of the mobile (shopperKey), never by the mobile itself. Merchants never read these tables: a
   merchant still sees only his own store's orders, as before. The account reads only the orders whose shopper_hash is
   his, and gives back only what a shopper needs to see of them (never another customer's details, never the store's
   internal notes). Nothing here writes a mobile, a name or a code to the log. */

/** The fingerprint that finds a shopper's account and his orders: his mobile in its saved form (+9627XXXXXXXX) */
export const shopperKey = (phone: string) => blind(`shopper-phone:${phone}`);
/** The fingerprint of a mobile or an email in the promotional "no" list (shopper_promo_off) */
export const promoKey = (channel: "email" | "mobile", contact: string) =>
  blind(`shopper-contact:${channel}:${channel === "email" ? contact.trim().toLowerCase() : contact}`);
/** What a shopper's sign-in codes are kept under (server/emailVerify.ts refs) */
export const shopperRef = (phone: string) => `sh:${shopperKey(phone)}`;

/* ---------------- the tables, on a server that started before they existed ---------------- */

/* db() runs the whole start-up setup (with SHOPPER_SCHEMA) once per start; a dev server already running when this file
   arrived would only get the tables at its next start. So the first use here runs SHOPPER_SCHEMA once more (every
   statement can run again), under the setup's own lock, then gives every older order its fingerprint. Kept on globalThis
   so the dev server's reloads don't run it again. */
const g = globalThis as { __shopperReady?: Promise<void>; __shopperReadyFor?: string };
export function shopperReady(): Promise<void> {
  if (!g.__shopperReady || g.__shopperReadyFor !== SHOPPER_SCHEMA) {
    g.__shopperReadyFor = SHOPPER_SCHEMA;
    g.__shopperReady = (async () => {
      const pool = await db();
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        await c.query("SELECT pg_advisory_xact_lock(71001)");
        await c.query(SHOPPER_SCHEMA);
        await c.query("COMMIT");
      } catch (e) {
        await c.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        c.release();
      }
      await linkOlderOrders(pool);
    })().catch((e) => {
      g.__shopperReady = undefined;
      throw e;
    });
  }
  return g.__shopperReady;
}

/* Orders placed before accounts existed (shopper_hash NULL) get their fingerprint, and each mobile its account (named
   after its latest order), a batch at a time. Every order is opened here only to read its mobile and name. */
async function linkOlderOrders(pool: Pool): Promise<void> {
  for (let round = 0; round < 200; round++) {
    const { rows } = await pool.query(
      `SELECT id, customer_phone, customer_name FROM store_orders WHERE shopper_hash IS NULL ORDER BY id LIMIT 500`,
    );
    if (!rows.length) return;
    const ids: string[] = [];
    const hashes: string[] = [];
    const people = new Map<string, { phone: string; name: string }>();
    for (const r of rows as { id: string; customer_phone: string | null; customer_name: string | null }[]) {
      const phone = r.customer_phone ? savedMobile(String(r.customer_phone)) : "";
      ids.push(String(r.id));
      hashes.push(phone ? shopperKey(phone) : "");
      /* in id order: the latest order's name wins */
      if (phone) people.set(shopperKey(phone), { phone, name: cleanLine(r.customer_name ?? "", 80) });
    }
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query(
        `UPDATE store_orders o SET shopper_hash = x.h FROM unnest($1::bigint[], $2::text[]) AS x(id, h) WHERE o.id = x.id AND o.shopper_hash IS NULL`,
        [ids, hashes],
      );
      for (const [h, p] of people) await upsertAccount(c, h, p.phone, p.name);
      await c.query("COMMIT");
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  }
}

/* The account's name follows the orders' names only until its owner signed in once (last_login_at): nobody checks the
   mobile typed on an order, so after that only an order from a browser signed in to it changes the name
   (nameFromOwnOrder); an account without a name takes the first that comes. */
async function upsertAccount(c: PoolClient, hash: string, phone: string, name: string): Promise<void> {
  const { rows } = await c.query(
    `INSERT INTO shopper_accounts (phone_hash, phone, name) VALUES ($1, $2, $3)
     ON CONFLICT (phone_hash) DO UPDATE SET updated_at = now(),
       name = CASE WHEN shopper_accounts.last_login_at IS NULL THEN EXCLUDED.name ELSE COALESCE(shopper_accounts.name, EXCLUDED.name) END
     RETURNING id`,
    [hash, seal(phone), name ? seal(name) : null],
  );
  await adoptPromoOff(c, String(rows[0].id), hash, phone);
}

/* An account of this mobile was deleted with promotional messages off: its rows stayed on the "no" list without an
   account (shopper_id NULL), and the campaigns still leave him out. The account made again for the mobile takes them as
   its own (the rows that account left, and any left on the mobile itself) and shows messages off, as the campaigns treat
   him; turning them on later takes its own rows off the list (setShopperPromo). Run on every upsert: the account row is
   locked by it until the transaction ends, so two orders at once take them one after the other; nothing to take, nothing
   changes. One row per contact is taken (an older account's leftovers may hold two), the rest come off with "on". */
async function adoptPromoOff(c: PoolClient, id: string, hash: string, phone: string): Promise<void> {
  await c.query(
    `WITH picked AS (
       SELECT DISTINCT ON (p.contact_hash) p.ctid AS row FROM shopper_promo_off p
        WHERE p.shopper_id IS NULL AND (p.left_by = $2 OR p.contact_hash = $3)
          AND NOT EXISTS (SELECT 1 FROM shopper_promo_off m WHERE m.shopper_id = $1 AND m.contact_hash = p.contact_hash)
        ORDER BY p.contact_hash, p.created_at
     ), taken AS (
       UPDATE shopper_promo_off p SET shopper_id = $1, left_by = NULL, from_profile = false FROM picked WHERE p.ctid = picked.row RETURNING 1
     )
     UPDATE shopper_accounts SET promo_off_at = COALESCE(promo_off_at, now()), updated_at = now()
      WHERE id = $1 AND promo_off_at IS NULL AND EXISTS (SELECT 1 FROM taken)`,
    [id, hash, promoKey("mobile", phone)],
  );
}

/** An order just placed (inside placeStoreOrder's transaction): it becomes the order of the account of its mobile, made
    now if this is his first order anywhere on Bastah, and named after it (until he signs in: upsertAccount). An order with no mobile belongs to none. Under
    a savepoint, so nothing here can ever stop the order itself: an order that couldn't be noted keeps shopper_hash NULL
    and is linked at the next start (linkOlderOrders). */
export async function noteShopperOrder(c: PoolClient, orderId: unknown, phone: string, name: string, email: string): Promise<void> {
  if (!orderId) return;
  const mobile = phone ? savedMobile(phone) : "";
  await c.query("SAVEPOINT shopper_note");
  try {
    if (!mobile) {
      await c.query(`UPDATE store_orders SET shopper_hash = '' WHERE id = $1`, [orderId]);
    } else {
      const h = shopperKey(mobile);
      await c.query(`UPDATE store_orders SET shopper_hash = $2 WHERE id = $1`, [orderId, h]);
      await upsertAccount(c, h, mobile, cleanLine(name, 80));
      /* he turned promotional messages off: this order's email is kept out of the stores' campaigns too */
      const mail = visitorEmail(email);
      if (mail) {
        await c.query(
          `INSERT INTO shopper_promo_off (contact_hash, shopper_id) SELECT $1, id FROM shopper_accounts WHERE phone_hash = $2 AND promo_off_at IS NOT NULL
           ON CONFLICT DO NOTHING`,
          [promoKey("email", mail), h],
        );
      }
    }
    await c.query("RELEASE SAVEPOINT shopper_note");
  } catch (e) {
    await c.query("ROLLBACK TO SAVEPOINT shopper_note").catch(() => {});
    console.error("[shopper] an order could not be noted on its account:", (e as Error)?.message ?? e);
  }
}

/** An order just placed from this browser (app/api/public/store/[slug]/orders): when the browser is signed in to the
    account the order belongs to, the account takes the order's name. Never stops the order: a failure is only logged. */
export async function nameFromOwnOrder(req: NextRequest, storeId: string, number: number): Promise<void> {
  try {
    const me = await currentShopper(req);
    if (!me) return;
    await (await db()).query(
      `UPDATE shopper_accounts a SET name = o.customer_name, updated_at = now() FROM store_orders o
        WHERE a.id = $1 AND o.account_id = $2 AND o.number = $3 AND o.shopper_hash = a.phone_hash AND o.customer_name <> ''`,
      [me.id, storeId, number],
    );
  } catch (e) {
    console.error("[shopper] an account could not take its order's name:", (e as Error)?.message ?? e);
  }
}

/** The account of a mobile (+9627XXXXXXXX), or null */
export async function shopperByPhone(phone: string): Promise<{ id: string } | null> {
  await shopperReady();
  const { rows } = await (await db()).query(`SELECT id FROM shopper_accounts WHERE phone_hash = $1`, [shopperKey(phone)]);
  return rows[0] ? { id: String(rows[0].id) } : null;
}

/* ---------------- sessions ---------------- */

/* The browser holds a random token in an http-only cookie (SameSite=Lax, Secure on https, the whole site: one sign-in
   for every store at Bastah's address); the database keeps only its SHA-256, so a leaked database can't sign anyone in.
   A session lasts SESSION_DAYS and is not renewed; signing out or deleting the account ends it at once. */
export const SHOPPER_COOKIE = "bastah-shopper";
const SESSION_DAYS = 60;
const tokenHash = (t: string) => createHash("sha256").update(t).digest("hex");
const cookieOptions = (req: NextRequest, maxAge: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: secureCookies(req), path: "/", maxAge });
const tokenOf = (req: NextRequest) => {
  const t = req.cookies.get(SHOPPER_COOKIE)?.value;
  return t && t.length <= 100 ? t : null;
};

export async function startShopperSession(res: NextResponse, req: NextRequest, shopperId: string): Promise<void> {
  const pool = await db();
  const token = randomBytes(32).toString("base64url");
  /* the session this browser held before ends now: a token it brought never lives on beside the new one */
  const brought = tokenOf(req);
  if (brought) await pool.query(`DELETE FROM shopper_sessions WHERE token_hash = $1`, [tokenHash(brought)]);
  await pool.query(
    `INSERT INTO shopper_sessions (token_hash, shopper_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))`,
    [tokenHash(token), shopperId, SESSION_DAYS],
  );
  await pool.query(`UPDATE shopper_accounts SET last_login_at = now() WHERE id = $1`, [shopperId]);
  res.cookies.set(SHOPPER_COOKIE, token, cookieOptions(req, SESSION_DAYS * 86400));
}

/** The signed-in shopper of this request, or null */
export async function currentShopper(req: NextRequest): Promise<{ id: string; hash: string } | null> {
  const token = tokenOf(req);
  if (!token) return null;
  await shopperReady();
  const { rows } = await (await db()).query(
    `SELECT a.id, a.phone_hash FROM shopper_sessions s JOIN shopper_accounts a ON a.id = s.shopper_id WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash(token)],
  );
  return rows[0] ? { id: String(rows[0].id), hash: String(rows[0].phone_hash) } : null;
}

/** The signed-in account's tag for the page: which account it shows, never its id or mobile (a keyed fingerprint). The
    page sends it back (`account`) with each change, so a change made on one person's page is never saved to the account
    signed in since from another tab of the same browser. */
export const shopperTag = (id: string) => blind(`shopper-tag:${id}`).slice(0, 24);
/** True when the page's tag is another account's (answer 409 "other-account"). No tag (a page opened before it existed)
    passes, unless `must`: deleting an account always names it. */
export const otherShopper = (me: { id: string }, tag: unknown, must = false): boolean => (tag === undefined && !must ? false : tag !== shopperTag(me.id));

export async function endShopperSession(res: NextResponse, req: NextRequest): Promise<void> {
  const token = tokenOf(req);
  if (token) await (await db()).query(`DELETE FROM shopper_sessions WHERE token_hash = $1`, [tokenHash(token)]);
  res.cookies.set(SHOPPER_COOKIE, "", cookieOptions(req, 0));
}

/* ---------------- his details ---------------- */

export type ShopperProfile = {
  /** the name of his latest order (upsertAccount, nameFromOwnOrder), shown until he saves his own first and last name */
  name: string;
  firstName: string;
  lastName: string;
  /** his mobile's 9 digits (7XXXXXXXX): his sign-in, not changed here */
  phone: string;
  email: string;
  /** YYYY-MM-DD or "" */
  birthday: string;
  gender: "m" | "f" | "";
  promo: boolean;
  saved: boolean;
};

export async function shopperProfile(id: string): Promise<ShopperProfile | null> {
  const { rows } = await (await db()).query(
    `SELECT phone, name, first_name, last_name, email, birthday, gender, profile_saved_at, promo_off_at FROM shopper_accounts WHERE id = $1`,
    [id],
  );
  const r = rows[0];
  if (!r) return null;
  const name = String(r.name ?? "");
  const saved = !!r.profile_saved_at;
  /* never saved: his first and last name come from his latest order's name (its first word, then the rest) */
  const words = name.split(" ").filter(Boolean);
  return {
    name: saved ? [r.first_name, r.last_name].filter(Boolean).join(" ") || name : name,
    firstName: saved ? String(r.first_name ?? "") : words[0] ?? "",
    lastName: saved ? String(r.last_name ?? "") : words.slice(1).join(" "),
    phone: jordanMobile(String(r.phone ?? "")),
    email: String(r.email ?? ""),
    birthday: String(r.birthday ?? ""),
    gender: r.gender === "m" || r.gender === "f" ? r.gender : "",
    promo: !r.promo_off_at,
    saved,
  };
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
/** A birthday he may give: a real day, after 1900 and at least 10 years ago (or "" for none) */
export function cleanBirthday(v: unknown): string | null {
  if (v === "" || v == null) return "";
  if (typeof v !== "string") return null;
  const m = DAY.exec(v);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCMonth() !== +m[2] - 1 || +m[1] < 1900) return null;
  return v <= latestBirthday() ? v : null;
}

/** Saves «حسابي»: his first and last name, email, birthday and gender (his mobile is his sign-in: never changed here).
    Answers the fields that were refused. */
export async function saveShopperProfile(id: string, body: Record<string, unknown>): Promise<{ ok: true } | { ok: false; fields: string[] }> {
  const firstName = cleanLine(body.firstName, SHOPPER_NAME_MAX);
  const lastName = cleanLine(body.lastName, SHOPPER_NAME_MAX);
  const emailIn = typeof body.email === "string" ? body.email.trim() : "";
  const email = emailIn ? visitorEmail(emailIn) : "";
  const birthday = cleanBirthday(body.birthday);
  const gender = body.gender === "m" || body.gender === "f" ? body.gender : body.gender === "" || body.gender == null ? "" : null;
  const fields: string[] = [];
  if (firstName.length < 2) fields.push("firstName");
  if (emailIn && !email) fields.push("email");
  if (birthday === null) fields.push("birthday");
  if (gender === null) fields.push("gender");
  if (fields.length) return { ok: false, fields };
  const pool = await db();
  /* the email he had before, so a replaced one doesn't stay on the "no" list in his name (below) */
  const before = await pool.query(`SELECT email, phone_hash FROM shopper_accounts WHERE id = $1`, [id]);
  const oldMail = visitorEmail(before.rows[0]?.email);
  await pool.query(
    `UPDATE shopper_accounts SET first_name = $2, last_name = $3, email = $4, birthday = $5, gender = $6, profile_saved_at = now(), updated_at = now() WHERE id = $1`,
    [id, seal(firstName), lastName ? seal(lastName) : null, email ? seal(email) : null, birthday ? seal(birthday) : null, gender ? seal(gender) : null],
  );
  /* with promotional messages off, his new email is kept out of the campaigns too */
  if (email) {
    await pool.query(
      `INSERT INTO shopper_promo_off (contact_hash, shopper_id, from_profile) SELECT $2, id, true FROM shopper_accounts WHERE id = $1 AND promo_off_at IS NOT NULL
       ON CONFLICT DO NOTHING`,
      [id, promoKey("email", email)],
    );
  }
  /* the email he replaced: off the list in his name when only a profile save put it there (from_profile) and it is not
     the email of one of his orders (a typo or someone else's address he corrected is no longer his contact). A row an
     order or an earlier account of his left (adoptPromoOff) stays: deleting an account never starts promotions again. */
  if (oldMail && oldMail !== visitorEmail(email)) {
    const oldKey = promoKey("email", oldMail);
    if (!(await contactsOf(pool, id, String(before.rows[0]?.phone_hash ?? ""))).includes(oldKey)) {
      await pool.query(`DELETE FROM shopper_promo_off WHERE contact_hash = $1 AND shopper_id = $2 AND from_profile`, [oldKey, id]);
    }
  }
  return { ok: true };
}

/* his «حسابي» email's key when it is on none of his orders (only the profile makes it his: replacing it takes it off the
   "no" list, saveShopperProfile), else null */
async function profileOnlyEmail(q: Pool | PoolClient, id: string, hash: string): Promise<string | null> {
  const a = await q.query(`SELECT email FROM shopper_accounts WHERE id = $1`, [id]);
  const mail = visitorEmail(a.rows[0]?.email);
  if (!mail) return null;
  const o = await q.query(`SELECT DISTINCT customer_email FROM store_orders WHERE shopper_hash = $1 AND customer_email IS NOT NULL LIMIT 500`, [hash]);
  return o.rows.some((r) => visitorEmail(r.customer_email) === mail) ? null : promoKey("email", mail);
}

/* every mobile and email of his: his own mobile, his account's email and the emails of his orders */
async function contactsOf(q: Pool | PoolClient, id: string, hash: string): Promise<string[]> {
  const a = await q.query(`SELECT phone, email FROM shopper_accounts WHERE id = $1`, [id]);
  const o = await q.query(`SELECT DISTINCT customer_email FROM store_orders WHERE shopper_hash = $1 AND customer_email IS NOT NULL LIMIT 500`, [hash]);
  const keys = new Set<string>();
  const phone = savedMobile(String(a.rows[0]?.phone ?? ""));
  if (phone) keys.add(promoKey("mobile", phone));
  for (const e of [a.rows[0]?.email, ...o.rows.map((r) => r.customer_email)]) {
    const mail = visitorEmail(e);
    if (mail) keys.add(promoKey("email", mail));
  }
  return [...keys];
}

/** «الرسائل الترويجية»: whether Bastah stores may send him their campaigns. Off: every mobile and email of his goes on the
    "no" list the stores' campaigns read (server/campaigns.ts), as his own rows; on: his own rows come off it. An email is
    never confirmed (it is whatever was typed on an order or «حسابي»), so another shopper may have put the same one on the
    list: it stays off while that shopper's row remains. The rows an earlier account of his mobile (which his sign-in
    proved is his) left when it was deleted come off too: the ones it took back (adoptPromoOff) and any still unclaimed. */
export async function setShopperPromo(me: { id: string; hash: string }, on: boolean): Promise<void> {
  await shopperReady();
  const c = await (await db()).connect();
  try {
    await c.query("BEGIN");
    await c.query(`UPDATE shopper_accounts SET promo_off_at = ${on ? "NULL" : "COALESCE(promo_off_at, now())"}, updated_at = now() WHERE id = $1`, [me.id]);
    if (on) {
      const a = await c.query(`SELECT phone FROM shopper_accounts WHERE id = $1`, [me.id]);
      const phone = savedMobile(String(a.rows[0]?.phone ?? ""));
      await c.query(`DELETE FROM shopper_promo_off WHERE shopper_id = $1 OR (shopper_id IS NULL AND (contact_hash = $2 OR left_by = $3))`, [
        me.id,
        phone ? promoKey("mobile", phone) : "",
        me.hash,
      ]);
    } else {
      const keys = await contactsOf(c, me.id, me.hash);
      if (keys.length)
        await c.query(
          `INSERT INTO shopper_promo_off (contact_hash, shopper_id, from_profile) SELECT k, $1, k = $3 FROM unnest($2::text[]) AS k
           ON CONFLICT DO NOTHING`,
          [me.id, keys, (await profileOnlyEmail(c, me.id, me.hash)) ?? ""],
        );
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** Of these contacts (a store's campaign's addresses or mobiles, in their saved forms), the fingerprints of those whose
    owner turned promotional messages off (server/campaigns.ts leaves them out) */
export async function promoOffAmong(q: Pool | PoolClient, channel: "email" | "mobile", contacts: string[]): Promise<Set<string>> {
  if (!contacts.length) return new Set();
  await shopperReady();
  const keys = contacts.map((x) => promoKey(channel, x));
  const { rows } = await q.query(`SELECT contact_hash FROM shopper_promo_off WHERE contact_hash = ANY($1::text[])`, [keys]);
  return new Set(rows.map((r: { contact_hash: string }) => String(r.contact_hash)));
}

/** «حذف الحساب». His account and everything it kept about him go (names, mobile, email, birthday, gender, sessions,
    sign-in codes). His orders stay with the stores he bought from: they are the merchants' records (delivery, payment,
    returns), so they are not deleted or changed, and neither are the return requests on them (his note and photos:
    server/returns.ts), which go only with the order. The orders only stop being his account's (shopper_hash ''), so an
    account made later with the same mobile never shows them. His "no promotional messages" stays on the list (fingerprints only), so deleting the account never starts them again. */
export async function deleteShopper(me: { id: string; hash: string }): Promise<void> {
  const c = await (await db()).connect();
  try {
    await c.query("BEGIN");
    /* his ratings of his orders go with his account (server/storeRatings.ts) */
    await c.query(`DELETE FROM store_ratings WHERE order_id IN (SELECT id FROM store_orders WHERE shopper_hash = $1)`, [me.hash]);
    await c.query(`UPDATE store_orders SET shopper_hash = '' WHERE shopper_hash = $1`, [me.hash]);
    /* his "no" rows stay, named as left by his mobile's account, for an account made again for it (adoptPromoOff) */
    await c.query(`UPDATE shopper_promo_off SET left_by = $2 WHERE shopper_id = $1`, [me.id, me.hash]);
    await c.query(`DELETE FROM shopper_accounts WHERE id = $1`, [me.id]);
    await c.query(`DELETE FROM email_codes WHERE ref = $1`, [`sh:${me.hash}`]);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/* ---------------- his orders ---------------- */

/* nameAr / nameEn: its name in the store's other language, as it was when he bought it (components/productWords.ts) */
export type ShopperOrderLine = { name: string; nameAr?: string; nameEn?: string; qty: number; price: number; size?: string; colour?: { ar: string; en: string }; image?: string };
export type ShopperOrder = {
  /** the store's link name and the order's number together: the order's key on the page */
  key: string;
  number: number;
  store: { name: string; slug: string };
  created: number;
  status: "pending" | "processing" | "shipping" | "delivered" | "cancelled" | "refunded";
  items: ShopperOrderLine[];
  subtotal: number;
  discount: number;
  delivery: number;
  total: number;
  fulfil: "delivery" | "pickup";
  /** nothing in it is delivered (codes, services...): no delivery row, as in its emailed receipt */
  noShip?: true;
  /** the store's own courier with no fee set: the store confirms it (never shown as free, and not in `total`) */
  feeOpen?: true;
  city: string;
  pay: "cliq" | "cash" | "card";
  /** paid: a card or CliQ order the store marked received, or a cash order delivered */
  paid: boolean;
  /** waiting for his payment: a card or CliQ order not paid yet, and not cancelled or refunded */
  awaitingPayment: boolean;
  /** his rating of it (a delivered order: server/storeRatings.ts), when he gave one */
  rating?: { stars: number; text: string; show: boolean };
  /** the code for his next order at this store that this order gave him once it was delivered (server/nextOrderCodes.ts),
      and its last day (YYYY-MM-DD): only while it can be used (nextOrderCodes.ts usableNextCode, the one rule checkout
      and the emails ask too: the order delivered and, by card or CliQ, paid; the code not used, not past its day; its
      coupon still on and not used up) */
  nextCode?: { code: string; ends: string };
};

const STATUSES = new Set(["pending", "processing", "shipping", "delivered", "cancelled", "refunded"]);
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

function lineOf(x: unknown): ShopperOrderLine[] {
  if (!x || typeof x !== "object") return [];
  const l = x as Record<string, unknown>;
  const name = cleanLine(l.name, 120);
  if (!name) return [];
  const colour = l.colour && typeof l.colour === "object" ? (l.colour as Record<string, unknown>) : null;
  const image = safeStoredImage(l.image);
  return [
    {
      name,
      ...lineNames({ nameAr: cleanLine(l.nameAr, 120), nameEn: cleanLine(l.nameEn, 120) }),
      qty: Math.max(0, Math.floor(num(l.qty))),
      price: num(l.price),
      ...(typeof l.size === "string" && l.size ? { size: cleanLine(l.size, 40) } : {}),
      ...(colour ? { colour: { ar: cleanLine(colour.ar, 40), en: cleanLine(colour.en, 40) } } : {}),
      ...(image ? { image } : {}),
    },
  ];
}

/** Every order of his, in every Bastah store, newest first (the last ORDERS_MAX): only what he needs to see of each */
export const ORDERS_MAX = 200;
export async function shopperOrders(me: { hash: string }): Promise<ShopperOrder[]> {
  const pool = await db();
  const { rows } = await pool.query(
    `SELECT o.account_id, o.number, o.created_at, o.status, o.items, o.subtotal, o.discount, o.delivery_fee, o.total, o.fulfil, o.city,
            o.ship_by, o.fee_open, o.payment_method, o.payment_status, s.slug, s.name AS shop_name, d.value AS setup,
            r.stars AS rating_stars, r.text AS rating_text, r.show_on_store AS rating_show,
            ${nextCodeCols("n")}, COALESCE(${liveOrderSql("o")}, false) AS live
       FROM store_orders o
       JOIN shops s ON s.account_id = o.account_id
       ${joinSaved("d", "o.account_id", "seen-setup")}
       LEFT JOIN store_ratings r ON r.order_id = o.id
       LEFT JOIN store_next_codes n ON n.account_id = o.account_id AND n.order_number = o.number
      WHERE o.shopper_hash = $1
      ORDER BY o.created_at DESC
      LIMIT ${ORDERS_MAX}`,
    [me.hash],
  );
  /* each code shown only while it can be used: the one rule (nextOrderCodes.ts usableNextCode), with its store's coupons */
  const rules = await nextCodeRules(pool, rows.flatMap((r: Record<string, unknown>) => (typeof r.code === "string" ? [String(r.account_id)] : [])));
  const today = storeToday();
  const usable = (r: Record<string, unknown>) => typeof r.code === "string" && usableNextCode(nextCodeRow(r), rules.lists.get(String(r.account_id)) ?? [], rules.features, today).ok;
  return rows.map((r: Record<string, unknown>): ShopperOrder => {
    let setupName = "";
    try {
      setupName = cleanSetup(typeof r.setup === "string" ? JSON.parse(r.setup) : null)?.name ?? "";
    } catch {
      /* no saved setup: the shop's own name */
    }
    const slug = String(r.slug ?? "");
    const status = (STATUSES.has(String(r.status)) ? String(r.status) : "pending") as ShopperOrder["status"];
    const pay = (r.payment_method === "cash" || r.payment_method === "card" ? r.payment_method : "cliq") as ShopperOrder["pay"];
    const paid = isPaid(pay, status, r.payment_status);
    return {
      key: `${slug}-${num(r.number)}`,
      number: num(r.number),
      store: { name: cleanLine(setupName || String(r.shop_name ?? "") || slug, 80), slug },
      created: new Date(String(r.created_at)).getTime(),
      status,
      items: (Array.isArray(r.items) ? r.items : []).slice(0, 100).flatMap(lineOf),
      subtotal: num(r.subtotal),
      discount: num(r.discount),
      delivery: num(r.delivery_fee),
      total: num(r.total),
      fulfil: r.fulfil === "pickup" ? "pickup" : "delivery",
      ...(r.ship_by === "none" ? { noShip: true as const } : {}),
      ...(feeIsOpen({ feeOpen: r.fee_open, delivery: r.delivery_fee, ships: r.fulfil !== "pickup" && r.ship_by !== "none" }) ? { feeOpen: true as const } : {}),
      city: cleanLine(r.city ?? "", 60),
      pay,
      paid,
      awaitingPayment: pay !== "cash" && !paid && status !== "cancelled" && status !== "refunded",
      ...(usable(r) ? { nextCode: { code: String(r.code), ends: String(r.ends) } } : {}),
      ...(r.rating_stars != null ? { rating: { stars: num(r.rating_stars), text: cleanLines(r.rating_text ?? "", RATING_TEXT_MAX), show: r.rating_show === true } } : {}),
    };
  });
}
