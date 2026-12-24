import type { QueryResultRow } from "pg";
import { NextResponse, type NextRequest } from "next/server";
import { imageSize, isComplete, MAX_PIXELS, MAX_SIDE, TICKET_PICTURE_BYTES } from "@/components/safe";
import { accountBusy, answer, currentAccount, guarded, otherAccount, sameOrigin, signedOut, type SessionAccount } from "./auth";
import { lookupKeys, seal } from "./crypto";
import { onceByKey, type Still } from "./onceKey";
import { db } from "./db";
import { foldLike, foldSql } from "./foldSql";
import { latin } from "@/components/digits";
import { storageFull } from "./media";
import { stripMetadata } from "./mediaBytes";
import { ownValue } from "@/components/ownValue";

/* Tickets, bug reports and ideas: what the merchant routes (app/api/tickets) and Diwan's routes (app/api/diwan/tickets,
   app/api/diwan/feedback) share. A ticket's number is Bastah-wide (the ticket_number sequence). Pictures are kept as
   data URLs until file storage exists, and are only ever served back through a route that checks who is asking. */

export type DbStatus = "new" | "open" | "waiting_merchant" | "waiting_dukkan" | "resolved" | "closed";
export const STATUSES: DbStatus[] = ["new", "open", "waiting_merchant", "waiting_dukkan", "resolved", "closed"];
export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;

/** What the merchant sees: open (Bastah is on it), reply (Bastah waits for him), solved, closed */
export type MerchantStatus = "open" | "reply" | "solved" | "closed";
export const merchantStatus = (s: string): MerchantStatus =>
  s === "waiting_merchant" ? "reply" : s === "resolved" ? "solved" : s === "closed" ? "closed" : "open";

/** The ticket's last activity as the merchant sees it, as SQL: its newest message that is not internal, or staff's last
    change of the status he sees. tickets.updated_at also moves with internal notes, priority and assignee: Diwan's only. */
export const merchantActivitySql = (t: string) =>
  `GREATEST(${t}.created_at, ${t}.status_seen_at, (SELECT max(m.created_at) FROM ticket_messages m WHERE m.ticket_id = ${t}.id AND NOT m.internal))`;

/** A ticket number from the URL (1001 or #1001), or null */
export function ticketNumber(v: string | undefined): number | null {
  let text = v ?? "";
  try {
    text = decodeURIComponent(text);
  } catch {
    /* a stray "%" in the address: not a ticket number */
    return null;
  }
  const m = /^#?(\d{1,12})$/.exec(text);
  return m ? Number(m[1]) : null;
}

/* ---------------- pictures ---------------- */

/* the pages' pickers keep to the same number (components/safe.ts imageRules.ticket) */
export const PICTURE_BYTES = TICKET_PICTURE_BYTES;
export const PICTURES_MAX = 5;
type Mime = "image/jpeg" | "image/png" | "image/webp";
export type Picture = { data: string; mime: Mime; bytes: number };

/** What the bytes really are (the data URL's own type can be faked) */
function sniffBytes(b: Uint8Array): Mime | null {
  const at = (i: number, s: string) => s.split("").every((ch, k) => b[i + k] === ch.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && at(1, "PNG")) return "image/png";
  if (at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
  return null;
}

/** The pictures sent with a ticket or a reply: at most 5, each a JPEG, PNG or WebP data URL whose bytes really are that
    kind, complete, at most 1.5 MB and not a huge picture. Null when any of them is wrong (the whole message is refused).
    Each is kept without its hidden data (EXIF with GPS, XMP, comments: server/mediaBytes.ts); the page draws them
    again before sending, but a picture sent straight to the API arrives as it was taken. */
export function checkPictures(v: unknown): Picture[] | null {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > PICTURES_MAX) return null;
  const out: Picture[] = [];
  for (const p of v) {
    if (typeof p !== "string" || p.length > PICTURE_BYTES * 1.4 + 100) return null;
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(p);
    if (!m) return null;
    const bytes = Buffer.from(m[2], "base64");
    if (!bytes.length || bytes.length > PICTURE_BYTES) return null;
    const kind = sniffBytes(bytes);
    if (kind !== m[1]) return null;
    if (!isComplete(bytes, kind === "image/jpeg" ? "jpeg" : kind === "image/png" ? "png" : "webp")) return null;
    const size = imageSize(bytes);
    if (!size || size.w < 1 || size.h < 1 || size.w > MAX_SIDE || size.h > MAX_SIDE || size.w * size.h > MAX_PIXELS) return null;
    const clean = stripMetadata(bytes, kind === "image/jpeg" ? "jpeg" : kind === "image/png" ? "png" : "webp");
    if (!clean) return null;
    out.push({ data: `data:${kind};base64,${Buffer.from(clean.buffer, clean.byteOffset, clean.byteLength).toString("base64")}`, mime: kind, bytes: clean.length });
  }
  return out;
}

/* Ticket pictures are kept in the database (encrypted, as text), never cleared, so each account has a ceiling: what it
   sent in the last 30 days, 50 MB (counted before encryption). Plenty for real tickets (the page shrinks each picture,
   usually to a few hundred KB), while one account can't pour gigabytes in. Above it the platform's own ceiling
   applies (server/media.ts storageFull), counted at the size the database really keeps (about 1.8 times bigger). */
export const ACCOUNT_PICTURE_BYTES = 50_000_000;
const PICTURE_DAYS = 30;

/** Whether an account may keep these pictures now: "ok", "full" (its 30-day ceiling) or "space" (the platform has no
    room left). Run inside the transaction that adds them (client), which it holds on the account so two messages sent
    together can't both slip under the ceiling. */
export async function pictureRoom(
  client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: QueryResultRow[] }> },
  accountId: string,
  pictures: Picture[],
): Promise<"ok" | "full" | "space"> {
  const adding = pictures.reduce((n, p) => n + p.bytes, 0);
  if (!adding) return "ok";
  await client.query(`SELECT id FROM accounts WHERE id = $1 FOR UPDATE`, [accountId]);
  const { rows } = await client.query(
    `SELECT COALESCE(sum(p.bytes), 0)::bigint AS used FROM ticket_pictures p JOIN tickets t ON t.id = p.ticket_id
      WHERE t.account_id = $1 AND p.created_at > now() - make_interval(days => $2::int)`,
    [accountId, PICTURE_DAYS],
  );
  if (Number(rows[0]?.used ?? 0) + adding > ACCOUNT_PICTURE_BYTES) return "full";
  if (await storageFull(client, Math.ceil(adding * 1.8))) return "space";
  return "ok";
}

/** The answer when pictureRoom refused: 409 "pictures-full" (the page says to send fewer or smaller pictures, or none)
    or 503 "storage-full" (try later) */
export const pictureRoomAnswer = (room: "full" | "space") =>
  room === "full" ? answer({ result: "pictures-full", limit: ACCOUNT_PICTURE_BYTES, days: PICTURE_DAYS }, 409) : answer({ result: "storage-full" }, 503);

/* A ticket's picture can show private things (a screenshot of an order, a customer's details), so it is kept nowhere:
   not by a shared cache (a proxy, Cloudflare: "private") and not by the browser either ("no-store", as documents are,
   server/documents.ts), so it does not stay behind on a shared computer. Each request is checked again (who is asking,
   which ticket). The tag below still answers a browser that kept a copy from before this change. */
const PICTURE_CACHE = "private, no-store";
const PICTURE_HEADERS = {
  "Cache-Control": PICTURE_CACHE,
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
  /* only Bastah's own pages may show it (an <img> on another site gets nothing) */
  "Cross-Origin-Resource-Policy": "same-origin",
};

/** Sends one stored picture as an image (never as a page: nosniff, no inline scripts). find runs the route's own
    who-may-see query with the columns asked for (always this file's fixed column lists, never input): when the browser
    already holds this picture (If-None-Match with its tag), only "p.mime" is read, so the check still runs but the bytes
    are neither read from the database nor decrypted, and a 304 answers. */
export async function sendPicture(
  req: NextRequest,
  id: string,
  find: (columns: "p.mime" | "p.data, p.mime") => Promise<{ data?: string; mime: string } | undefined>,
): Promise<NextResponse> {
  const tag = `"tp-${id}"`;
  const asked = req.headers.get("if-none-match") ?? "";
  if (asked && asked.split(",").some((x) => x.trim().replace(/^W\//, "") === tag)) {
    const row = await find("p.mime");
    if (!row) return answer({ result: "none" }, 404);
    return new NextResponse(null, { status: 304, headers: { ...PICTURE_HEADERS, ETag: tag } });
  }
  const row = await find("p.data, p.mime");
  if (!row?.data) return answer({ result: "none" }, 404);
  const bytes = Buffer.from(row.data.slice(row.data.indexOf(",") + 1), "base64");
  return new NextResponse(bytes, {
    headers: { ...PICTURE_HEADERS, "Content-Type": row.mime, "Content-Length": String(bytes.length), ETag: tag },
  });
}

/** Adds one message (and its pictures) to a ticket. Run inside the caller's transaction (client). */
export async function addMessage(
  client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: QueryResultRow[] }> },
  ticketId: string,
  m: { author: "merchant" | "staff" | "system"; staffId?: string | null; internal?: boolean; body: string; pictures?: Picture[] },
): Promise<string> {
  const { rows } = await client.query(
    `INSERT INTO ticket_messages (ticket_id, author, staff_id, internal, body) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [ticketId, m.author, m.staffId ?? null, !!m.internal, seal(m.body)],
  );
  const id = String(rows[0].id);
  for (const p of m.pictures ?? []) {
    await client.query(`INSERT INTO ticket_pictures (ticket_id, message_id, data, mime, bytes) VALUES ($1, $2, $3, $4, $5)`, [ticketId, id, seal(p.data), p.mime, p.bytes]);
  }
  return id;
}

/** Runs fn in one transaction */
export async function inTransaction<T>(fn: (client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: QueryResultRow[] }> }) => Promise<T>): Promise<T> {
  const pool = await db();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/* ---------------- merchant routes ---------------- */

export type Merchant = { id: string; email: string; name: string };

export const isChange = (r: NextRequest) => r.method !== "GET" && r.method !== "HEAD";

/** The account a merchant's route works for, or the refusal: signed in, within the merchant routes' ceiling, and for
    changes: from Bastah's own pages, for the account the page shows (409 "other-account") */
export async function merchantAsking(r: NextRequest): Promise<SessionAccount | NextResponse> {
  const change = isChange(r);
  if (change && !sameOrigin(r)) return answer({ result: "forbidden" }, 403);
  const a = await currentAccount(r);
  if (!a) return signedOut(r);
  if (change && otherAccount(r, a)) return answer({ result: "other-account" }, 409);
  if (accountBusy(a.id)) return answer({ result: "slow-down" }, 429);
  return a;
}

/** Wraps a merchant route: its checks (merchantAsking), and a change done once per request key (server/onceKey.ts, `still`
    too). Database errors become a 503. */
export function merchantRoute(fn: (req: NextRequest, me: Merchant, ctx: { params: Record<string, string> }) => Promise<NextResponse>, still?: Still<Merchant>) {
  /* Next 16 hands a route its URL parts as a promise; the routes inside get them already read */
  return async (req: NextRequest, ctx?: { params?: Promise<Record<string, string>> }) =>
    guarded(async (r: NextRequest) => {
      const a = await merchantAsking(r);
      if (a instanceof NextResponse) return a;
      const params = (await ctx?.params) ?? {};
      const me = { id: a.id, email: a.email, name: a.name };
      return onceByKey(`acct:${a.id}`, r, () => fn(r, me, { params }), still && ((kept) => still(JSON.parse(kept), me, params, r)));
    })(req);
}

/* ---------------- Diwan's lists ---------------- */

export const PAGE_SIZE = 25;
/* a Pro store's open ticket comes first (app/api/tickets sets plan_priority), until staff lower its priority or close it */
const PLAN_FIRST = `(t.plan_priority AND t.priority IN ('high', 'urgent') AND t.status NOT IN ('resolved', 'closed')) DESC`;
const SORTS: Record<string, string> = {
  updated: `${PLAN_FIRST}, t.updated_at DESC`,
  created: "t.created_at DESC",
  priority: "CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END, t.updated_at DESC",
};

/** Tickets for Diwan, filtered from the query string (every filter from an allowlist, every value a parameter):
    status (one, or "active": not solved or closed), priority, kinds, assignee (mine, unassigned or a staff id), q (shop
    name or link, full email or mobile, ticket number), sort (updated, created, priority), page. Also the count per status for the
    same filters without the status one. */
export async function listTickets(sp: URLSearchParams, kinds: string[], staffId: string) {
  const where: string[] = [];
  const params: unknown[] = [];
  const p = (v: unknown) => (params.push(v), `$${params.length}`);
  where.push(`t.kind = ANY(${p(kinds)}::text[])`);
  const priority = sp.get("priority") ?? "";
  if ((PRIORITIES as readonly string[]).includes(priority)) where.push(`t.priority = ${p(priority)}`);
  const assignee = sp.get("assignee") ?? "";
  if (assignee === "mine") where.push(`t.assignee_id = ${p(staffId)}`);
  else if (assignee === "unassigned") where.push(`t.assignee_id IS NULL`);
  else if (/^\d{1,15}$/.test(assignee)) where.push(`t.assignee_id = ${p(assignee)}`);
  /* one store's tickets only (?shop=, from its page's "See all") */
  const shop = sp.get("shop") ?? "";
  if (/^\d{1,18}$/.test(shop)) where.push(`t.account_id = ${p(shop)}`);
  const q = (sp.get("q") ?? "").trim().slice(0, 100);
  if (q) {
    const num = /^#?\d{1,12}$/.test(latin(q)) ? Number(latin(q).replace("#", "")) : null;
    const like = p(foldLike(q));
    const [e, m] = lookupKeys(q);
    /* emails, mobiles and subjects are encrypted: an email or mobile is found only when typed in full */
    where.push(`(${foldSql("s.name")} LIKE ${like} OR s.slug LIKE ${like} OR a.email_hash = ${p(e)} OR a.phone_hash = ${p(m)}${num ? ` OR t.number = ${p(num)}` : ""})`);
  }
  const base = `FROM tickets t JOIN accounts a ON a.id = t.account_id LEFT JOIN shops s ON s.account_id = t.account_id`;
  const pool = await db();
  const counts = await pool.query(`SELECT t.status, count(*)::int AS n ${base} WHERE ${where.join(" AND ")} GROUP BY t.status`, params);

  const status = sp.get("status") ?? "";
  if (status === "active") where.push(`t.status NOT IN ('resolved', 'closed')`);
  else if ((STATUSES as string[]).includes(status)) where.push(`t.status = ${p(status)}`);
  const sort = ownValue(SORTS, sp.get("sort")) ?? SORTS.updated;
  const page = Math.max(1, Math.min(10_000, Number(sp.get("page")) || 1));
  const total = await pool.query(`SELECT count(*)::int AS n ${base} WHERE ${where.join(" AND ")}`, params);
  const { rows } = await pool.query(
    `SELECT t.number, t.kind, t.category, t.subject, t.status, t.priority, t.assignee_id, st.name AS assignee_name, t.where_text,
            t.account_id, COALESCE(s.name, '') AS shop, a.name AS owner, t.created_at, t.updated_at,
            /* who wrote last to the other side: an internal note isn't a message the merchant got, so it doesn't count */
            (SELECT m.author FROM ticket_messages m WHERE m.ticket_id = t.id AND m.author <> 'system' AND NOT m.internal ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS last_author,
            (SELECT m.body FROM ticket_messages m WHERE m.ticket_id = t.id AND m.author = 'merchant' ORDER BY m.created_at, m.id LIMIT 1) AS first,
            (SELECT count(*)::int FROM ticket_messages m WHERE m.ticket_id = t.id AND m.author <> 'system') AS messages,
            (SELECT array_agg(x.id) FROM (SELECT pp.id FROM ticket_pictures pp WHERE pp.ticket_id = t.id ORDER BY pp.id LIMIT 4) x) AS pictures
       ${base} LEFT JOIN staff st ON st.id = t.assignee_id
      WHERE ${where.join(" AND ")}
      ORDER BY ${sort}
      LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
    params,
  );
  return {
    page,
    pageSize: PAGE_SIZE,
    total: total.rows[0].n as number,
    counts: Object.fromEntries(counts.rows.map((r) => [r.status, r.n])) as Record<string, number>,
    rows: rows.map((r) => ({
      number: Number(r.number),
      kind: r.kind,
      category: r.category,
      subject: r.subject,
      status: r.status,
      priority: r.priority,
      assignee: r.assignee_id ? { id: String(r.assignee_id), name: r.assignee_name } : null,
      where: r.where_text,
      accountId: String(r.account_id),
      /* the store's own name ("" while it has none) and its owner's, shown together by ShopAndOwner. Never the owner's
         email (security F08: the list could be paged for every merchant's); the search still finds it typed in full. */
      shop: r.shop,
      owner: r.owner,
      created: r.created_at,
      updated: r.updated_at,
      lastAuthor: r.last_author,
      preview: (r.first ?? "").slice(0, 300),
      messages: r.messages,
      pictures: ((r.pictures ?? []) as unknown[]).map(String),
    })),
  };
}

/** Active staff, for the assignee pickers */
export async function staffList() {
  const { rows } = await (await db()).query(`SELECT id, name, role FROM staff WHERE active ORDER BY name`);
  return rows.map((r) => ({ id: String(r.id), name: r.name as string, role: r.role as string }));
}
