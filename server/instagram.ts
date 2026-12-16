import type { Pool, PoolClient } from "pg";
import { fallbackName, productFromCaption } from "@/components/instagramCaption";
import { MEDIA_LIMITS } from "@/components/mediaRules";
import { cleanProduct, INSTAGRAM_ID, type Product } from "@/components/records";
import { editedFields, IMPORTED_QUANTITY, pickPictures, type ImportEdit } from "@/components/instagramEdits";
import { seal } from "./crypto";
import { createHash } from "node:crypto";
import { checkMedia, keepMediaInUse, putMedia, type MediaProblem } from "./media";
import { syncShop } from "./shops";
import { shopLock } from "./storeOrders";

/* «استيراد من إنستغرام» / "Import from Instagram" (owner, 15 Dec 2026). A merchant pastes the access token of his
   Instagram business or creator account, and his posts become hidden products:
   the caption's first line the name, the whole caption the description (owner, 16 Dec 2026), a price written clearly in it the price, the post's
   pictures (each picture of a carousel, a video's cover) the product's pictures (components/instagramCaption.ts).

   Everything Instagram is asked happens here, on the server: the token is kept sealed (instagram_links,
   server/schema.ts) and never goes back to a page. The pictures' addresses on Instagram's servers stop working after a
   while, so each picture is fetched here and kept as one of the store's own files (server/media.ts putMedia: the same
   checks as a picture he uploads). Only from Instagram's own picture servers (https, a host ending in .cdninstagram.com
   or .fbcdn.net, also after a redirect), at most MEDIA_LIMITS.picture bytes, and never waiting longer than PICTURE_WAIT.

   A post made into a product is remembered (instagram_imports), so it is never imported twice. Diwan's switch and the
   most posts read at a time: platform setting instagram_import (app/api/instagram checks both). */

/* Two kinds of token (owner, 16 Dec 2026), told apart by how they start:
   - "IG…" (IGAA…): Instagram API with Instagram Login, the older apps' setup. Asked at graph.instagram.com, where /me is
     his Instagram account and /me/media his posts; renewed every 60 days (renewToken).
   - "EAA…": a Facebook-graph token. Meta apps made from late 2026 on get "API setup with Unified login" only, whose
     token is a Business Integration System User Access Token ("System-user access token (SUAT)" in the App Dashboard).
     Asked at graph.facebook.com with a pinned version; /me there is the system user, not his account, so his account
     is found with GET /me/assigned_instagram_accounts?fields=id,username (the Instagram accounts his business shared
     with the app; the first is used), and his posts with GET /{ig-user-id}/media (that id is kept: instagram_links
     ig_user_id). A Facebook Login user token (also EAA…) has no assigned accounts: then his Pages' Instagram account is
     used (GET /me/accounts?fields=instagram_business_account, then GET /{ig-user-id}?fields=id,username). Not renewed:
     a system-user token lasts as long as its configuration says (often never ends).
     Meta's docs: developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started,
     …/instagram-api-with-unified-login/authentication, …/instagram-api-with-instagram-login/migration-guide,
     …/instagram-graph-api/reference/ig-user/media, …/reference/instagram-media,
     …/instagram-api-with-facebook-login/get-started. */
/* The stock an imported product starts with (owner, 16 Dec 2026: 100): components/instagramEdits.ts, shared with the
   page's review and its import without an account */
export { IMPORTED_QUANTITY };
const IG_GRAPH = "https://graph.instagram.com";
const FB_GRAPH = "https://graph.facebook.com";
/* the Graph API version asked at graph.facebook.com (the version Meta's Instagram docs use, Dec 2026) */
const FB_VERSION = "v27.0";
type Kind = "ig" | "fb";
const kindOf = (token: string): Kind => (token.startsWith("EAA") ? "fb" : "ig");
/* where a kind of token is asked: the origin every call and every next page must be on, and the start of its paths */
const originOf = (k: Kind) => (k === "fb" ? FB_GRAPH : IG_GRAPH);
const baseOf = (k: Kind) => (k === "fb" ? `${FB_GRAPH}/${FB_VERSION}` : IG_GRAPH);
/* the fields of a post this import reads */
const POST_FIELDS = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url,thumbnail_url}";
/* how long one call to Instagram, and one picture, may take */
const GRAPH_WAIT = 20_000;
const PICTURE_WAIT = 20_000;
/* the most one import call spends reading posts and fetching pictures, all together: well inside the page's wait
   (components/InstagramImport.tsx WAIT, 90 s), so the products it makes are always answered to the page. A post not
   read or with no picture fetched by then fails as "pictures"; he imports it again. */
const IMPORT_FETCH_BUDGET = 60_000;
/* less time left than this: nothing more is asked */
const MIN_WAIT = 1_000;
/* the most pictures a product has (components/Products.tsx MAX_PHOTOS, records.ts cleanProduct) */
const MAX_PICTURES = 6;
/* pictures fetched at the same time, for one import call */
const PICTURES_AT_ONCE = 4;
/* a long-lived token lasts 60 days: renewed when it was last renewed this long ago (and at least a day old: Instagram
   refuses to renew a younger one) */
const RENEW_AFTER_DAYS = 7;

/** Why Instagram did not answer: the token does not work (wrong, expired, taken back, or not a business or creator
    account's), Instagram asks to wait (too many calls), or Instagram could not be reached */
export type IgProblem = "token" | "limit" | "down";
export class IgError extends Error {
  constructor(public problem: IgProblem) {
    super(`instagram: ${problem}`);
  }
}

/** A token as it can be pasted: letters, digits and . _ - | only, 20 to 1,024 of them (spaces around it are taken off) */
export function cleanToken(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return /^[A-Za-z0-9._|-]{20,1024}$/.test(t) ? t : null;
}

/* A line in the server's log when a call to Meta fails: the step, the host, and Meta's own error (status, code,
   subcode, type, message, trace id), so a token that is refused can be understood. Never the token or the address
   (the token is in it): anything in Meta's message that looks like a token is cut out too. */
function logFail(step: string, k: Kind, token: string, what: string) {
  const clean = what.split(token).join("[token]").replace(/\b(EAA|IGQ|IGAA)[A-Za-z0-9._|-]{10,}/g, "[token]").replace(/access_token=[^&\s]+/g, "access_token=[token]");
  console.error(`[instagram] ${step} (${k === "fb" ? "graph.facebook.com" : "graph.instagram.com"}) failed: ${clean.slice(0, 400)}`);
}

/* One call to Instagram. The token goes in the address (Meta's way); the address is never written to a log. `step`:
   what the call is for, named in the log when it fails. */
async function graph(url: URL, token: string, step: string, wait = GRAPH_WAIT): Promise<Record<string, unknown>> {
  const k = kindOf(token);
  if (url.origin !== originOf(k)) throw new IgError("down");
  url.searchParams.set("access_token", token);
  let r: Response;
  try {
    r = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(wait) });
  } catch (x) {
    logFail(step, k, token, `not reached (${(x as Error)?.name === "TimeoutError" ? "timed out" : "network error"})`);
    throw new IgError("down");
  }
  const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
  if (r.ok && j && typeof j === "object") return j;
  const e = (j?.error ?? {}) as { code?: unknown; type?: unknown; error_subcode?: unknown; message?: unknown; fbtrace_id?: unknown };
  const code = Number(e.code);
  logFail(step, k, token, `HTTP ${r.status}, code ${String(e.code ?? "-")}, subcode ${String(e.error_subcode ?? "-")}, type ${String(e.type ?? "-")}, trace ${String(e.fbtrace_id ?? "-")}: ${typeof e.message === "string" ? e.message : "(no message)"}`);
  /* 4, 17, 32, 613, 80001-80014: the app or the account made too many calls; 190 and OAuth errors: the token does not
     work; 10 and 200-299: it has no permission to read this; 100 (a 400): it can't read this (a field or an edge this
     kind of token does not have, or a post that is not his) */
  if ([4, 17, 32, 613].includes(code) || (code >= 80001 && code <= 80014) || r.status === 429) throw new IgError("limit");
  if (code === 190 || e.type === "OAuthException" || code === 10 || (code >= 200 && code < 300) || r.status === 400 || r.status === 401 || r.status === 403) throw new IgError("token");
  throw new IgError("down");
}

const idOfAny = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");
const goodAccount = (id: string, username: string) => /^\d{1,40}$/.test(id) && /^[A-Za-z0-9._]{1,60}$/.test(username);

/** The Instagram account a token reads: { id, username }, or an IgError. `wait`: the most to wait for Instagram. */
export async function tokenAccount(token: string, wait = GRAPH_WAIT): Promise<{ id: string; username: string }> {
  if (kindOf(token) === "fb") return fbAccount(token, wait);
  const u = new URL(`${IG_GRAPH}/me`);
  u.searchParams.set("fields", "id,username");
  const j = await graph(u, token, "account (/me)", wait);
  const id = idOfAny(j.id);
  const username = typeof j.username === "string" ? j.username.slice(0, 60) : "";
  if (!goodAccount(id, username)) {
    logFail("account (/me)", "ig", token, "the answer has no Instagram account id and username");
    throw new IgError("token");
  }
  return { id, username };
}

/* The Instagram account an EAA… token reads (see the kinds above): the first Instagram account the business shared with
   the app (Unified Login, a system-user token), else the first of his Pages' Instagram accounts (a Facebook Login user
   token). More than one reachable: the first is used, and the log says how many there were. */
async function fbAccount(token: string, wait: number): Promise<{ id: string; username: string }> {
  const until = Date.now() + wait;
  const left = () => Math.max(MIN_WAIT, until - Date.now());
  let first: IgError | null = null;
  try {
    const u = new URL(`${baseOf("fb")}/me/assigned_instagram_accounts`);
    u.searchParams.set("fields", "id,username");
    u.searchParams.set("limit", "25");
    const j = await graph(u, token, "account (/me/assigned_instagram_accounts)", left());
    const list = (Array.isArray(j.data) ? j.data : []) as Record<string, unknown>[];
    const found = list.map((x) => ({ id: idOfAny(x?.id), username: typeof x?.username === "string" ? x.username.slice(0, 60) : "" })).filter((a) => goodAccount(a.id, a.username));
    if (found.length > 1) console.error(`[instagram] the token reaches ${found.length} Instagram accounts: the first is used`);
    if (found.length) return found[0];
    logFail("account (/me/assigned_instagram_accounts)", "fb", token, `no Instagram account shared with the app (${list.length} in the answer)`);
  } catch (e) {
    /* Meta asks to wait, or could not be reached: said as it is. A token without that edge: his Pages are tried. */
    if (!(e instanceof IgError) || e.problem !== "token") throw e;
    first = e;
  }
  try {
    const u = new URL(`${baseOf("fb")}/me/accounts`);
    u.searchParams.set("fields", "instagram_business_account");
    u.searchParams.set("limit", "25");
    const j = await graph(u, token, "account (/me/accounts)", left());
    const pages = (Array.isArray(j.data) ? j.data : []) as Record<string, unknown>[];
    const ids = pages.map((p) => idOfAny((p?.instagram_business_account as { id?: unknown } | undefined)?.id)).filter((id) => /^\d{1,40}$/.test(id));
    if (!ids.length) {
      logFail("account (/me/accounts)", "fb", token, `no Page with an Instagram business account (${pages.length} Pages in the answer)`);
      throw first ?? new IgError("token");
    }
    if (ids.length > 1) console.error(`[instagram] the token reaches ${ids.length} Instagram accounts: the first is used`);
    const a = new URL(`${baseOf("fb")}/${ids[0]}`);
    a.searchParams.set("fields", "id,username");
    const acct = await graph(a, token, "account (/{ig-user-id})", left());
    const id = idOfAny(acct.id);
    const username = typeof acct.username === "string" ? acct.username.slice(0, 60) : "";
    if (!goodAccount(id, username)) {
      logFail("account (/{ig-user-id})", "fb", token, "the answer has no Instagram account id and username");
      throw new IgError("token");
    }
    return { id, username };
  } catch (e) {
    /* the first refusal is the one that names the token's problem */
    if (first && e instanceof IgError && e.problem === "token") throw first;
    throw e;
  }
}

/** One post as this import uses it. `pictures`: the addresses to fetch, at most 6, each on Instagram's picture servers;
    `thumb`: the one to show while he picks. Only the server reads `pictures`. */
export type IgPost = { id: string; caption: string; type: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM"; pictures: string[]; thumb: string; permalink: string; at: number };

/** Whether an address is one of Instagram's picture servers: https, a host ending in .cdninstagram.com or .fbcdn.net,
    no name or password in it, the usual port */
export function igPictureUrl(v: unknown): v is string {
  if (typeof v !== "string" || v.length > 4000) return false;
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return false;
  }
  const host = u.hostname.toLowerCase();
  return u.protocol === "https:" && !u.username && !u.password && (u.port === "" || u.port === "443") && (host.endsWith(".cdninstagram.com") || host.endsWith(".fbcdn.net"));
}

/* a picture of a post or of one of a carousel's parts: a video's cover, a picture itself */
const pictureOf = (x: Record<string, unknown>): string | null => {
  const url = x.media_type === "VIDEO" ? x.thumbnail_url : x.media_url;
  return igPictureUrl(url) ? url : null;
};

function postOf(x: unknown): IgPost | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const id = typeof o.id === "string" || typeof o.id === "number" ? String(o.id) : "";
  if (!INSTAGRAM_ID.test(id)) return null;
  const type = o.media_type === "VIDEO" || o.media_type === "CAROUSEL_ALBUM" ? o.media_type : "IMAGE";
  const kids = (o.children as { data?: unknown } | undefined)?.data;
  const pictures =
    type === "CAROUSEL_ALBUM" && Array.isArray(kids)
      ? kids.map((k) => (k && typeof k === "object" ? pictureOf(k as Record<string, unknown>) : null)).filter((u): u is string => !!u)
      : [pictureOf(o)].filter((u): u is string => !!u);
  /* a carousel whose parts did not come: its own cover */
  if (!pictures.length) {
    const own = igPictureUrl(o.media_url) && type !== "VIDEO" ? o.media_url : igPictureUrl(o.thumbnail_url) ? o.thumbnail_url : null;
    if (own) pictures.push(own as string);
  }
  const at = Date.parse(typeof o.timestamp === "string" ? o.timestamp : "");
  const link = typeof o.permalink === "string" && /^https:\/\/(www\.)?instagram\.com\//.test(o.permalink) ? o.permalink.slice(0, 300) : "";
  return { id, caption: typeof o.caption === "string" ? o.caption.slice(0, 2200) : "", type, pictures: pictures.slice(0, MAX_PICTURES), thumb: pictures[0] ?? "", permalink: link, at: Number.isFinite(at) ? at : 0 };
}

/** His newest posts, at most `max`, newest first, and whether he has more than that. Pages through Instagram's list
    (each next page only from Instagram's own address). */
export async function listPosts(token: string, max: number, igUserId: string): Promise<{ posts: IgPost[]; more: boolean }> {
  const posts: IgPost[] = [];
  const k = kindOf(token);
  /* an EAA… token has no /me of his account: his account's id (kept when it was connected) */
  if (k === "fb" && !/^\d{1,40}$/.test(igUserId)) throw new IgError("token");
  let next: URL | null = new URL(k === "fb" ? `${baseOf(k)}/${igUserId}/media` : `${IG_GRAPH}/me/media`);
  next.searchParams.set("fields", POST_FIELDS);
  next.searchParams.set("limit", String(Math.min(50, max)));
  let more = false;
  /* a page can hold fewer than asked: never more pages than needed for `max` at 10 a page */
  for (let pages = 0; next && pages < Math.ceil(max / 10) + 1; pages++) {
    const j = await graph(next, token, pages ? "posts (next page)" : "posts (/media)");
    const data = Array.isArray(j.data) ? j.data : [];
    for (const x of data) {
      const p = postOf(x);
      if (!p) continue;
      if (posts.length >= max) {
        more = true;
        break;
      }
      posts.push(p);
    }
    const n = (j.paging as { next?: unknown } | undefined)?.next;
    next = null;
    if (typeof n === "string") {
      try {
        const u = new URL(n);
        if (u.origin === originOf(k)) next = u;
      } catch {
        /* not an address: the list ends here */
      }
    }
    if (posts.length >= max) {
      more ||= next !== null;
      break;
    }
  }
  return { posts, more };
}

/** One post of his, read again from Instagram (a post the list did not keep, see rememberPosts), or null when it is not
    his. `wait`: the most to wait for Instagram. */
export async function readPost(token: string, id: string, wait = GRAPH_WAIT): Promise<IgPost | null> {
  if (!INSTAGRAM_ID.test(id)) return null;
  const u = new URL(`${baseOf(kindOf(token))}/${id}`);
  u.searchParams.set("fields", POST_FIELDS);
  try {
    return postOf(await graph(u, token, "one post (/{media-id})", wait));
  } catch (e) {
    /* a post that is not there, or not his, is answered like a token that can't read it: only that post fails */
    if (e instanceof IgError && e.problem === "token") return null;
    throw e;
  }
}

/* ---------------- the posts he was just shown ----------------
   The list he picks from is kept here for half an hour, so an import uses the posts as they were listed (their picture
   addresses work for hours) without asking Instagram again for each one. Kept in this server's memory only. */
const KEEP_MS = 30 * 60_000;
const listed = new Map<string, { at: number; posts: Map<string, IgPost> }>();
export function rememberPosts(accountId: string, posts: IgPost[]) {
  const now = Date.now();
  for (const [k, v] of listed) if (now - v.at > KEEP_MS) listed.delete(k);
  /* never more than a few hundred accounts' lists */
  if (listed.size > 300) listed.delete(listed.keys().next().value as string);
  listed.set(accountId, { at: now, posts: new Map(posts.map((p) => [p.id, p])) });
}
const rememberedPost = (accountId: string, id: string): IgPost | undefined => {
  const l = listed.get(accountId);
  return l && Date.now() - l.at <= KEEP_MS ? l.posts.get(id) : undefined;
};
export const forgetPosts = (accountId: string) => listed.delete(accountId);

/* ---------------- the token ---------------- */

/** His connection: the token (opened), the account it reads; null when he has none */
export async function readLink(pool: Pool, accountId: string): Promise<{ token: string; igUserId: string; username: string; renewDue: boolean } | null> {
  const { rows } = await pool.query(
    `SELECT token, ig_user_id, username, refreshed_at < now() - make_interval(days => $2::int) AS due FROM instagram_links WHERE account_id = $1`,
    [accountId, RENEW_AFTER_DAYS],
  );
  const r = rows[0];
  return r && typeof r.token === "string" ? { token: r.token, igUserId: String(r.ig_user_id ?? ""), username: r.username, renewDue: r.due === true } : null;
}

/** Keeps his token (sealed) and the account it reads, in place of any he had */
export async function saveLink(pool: Pool, accountId: string, token: string, acct: { id: string; username: string }) {
  await pool.query(
    `INSERT INTO instagram_links (account_id, token, ig_user_id, username) VALUES ($1, $2, $3, $4)
     ON CONFLICT (account_id) DO UPDATE SET token = EXCLUDED.token, ig_user_id = EXCLUDED.ig_user_id, username = EXCLUDED.username, connected_at = now(), refreshed_at = now()`,
    [accountId, seal(token), acct.id, acct.username],
  );
}

/** Renews a long-lived token for another 60 days, now and then as it is used (RENEW_AFTER_DAYS). A token Instagram
    does not renew (a short-lived one, or one less than a day old) keeps working until it ends: nothing is said. An
    EAA… token is not renewed here (a system-user token lasts as its configuration says): only the date moves on. */
export async function renewToken(pool: Pool, accountId: string, token: string): Promise<void> {
  try {
    if (kindOf(token) === "fb") throw new IgError("token");
    const u = new URL(`${IG_GRAPH}/refresh_access_token`);
    u.searchParams.set("grant_type", "ig_refresh_token");
    const j = await graph(u, token, "renew token");
    const fresh = cleanToken(j.access_token);
    if (fresh) await pool.query(`UPDATE instagram_links SET token = $2, refreshed_at = now() WHERE account_id = $1`, [accountId, seal(fresh)]);
    else await pool.query(`UPDATE instagram_links SET refreshed_at = now() WHERE account_id = $1`, [accountId]);
  } catch {
    /* tried again a week later */
    await pool.query(`UPDATE instagram_links SET refreshed_at = now() WHERE account_id = $1`, [accountId]).catch(() => {});
  }
}

/** Which of these posts he already imported */
export async function importedOf(pool: Pick<Pool, "query">, accountId: string, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const { rows } = await pool.query(`SELECT media_id FROM instagram_imports WHERE account_id = $1 AND media_id = ANY($2::text[])`, [accountId, ids]);
  return new Set(rows.map((r) => r.media_id as string));
}

/* ---------------- pictures ---------------- */

/** One picture's bytes from Instagram's picture servers, or null. A redirect is followed only to another of those
    servers (at most 3); at most MEDIA_LIMITS.picture bytes; never longer than `wait` (PICTURE_WAIT) in all. */
export async function fetchPicture(url: string, wait = PICTURE_WAIT): Promise<Uint8Array | null> {
  const signal = AbortSignal.timeout(wait);
  let at = url;
  try {
    for (let hop = 0; hop < 4; hop++) {
      if (!igPictureUrl(at)) return null;
      const r = await fetch(at, { redirect: "manual", cache: "no-store", signal, headers: { accept: "image/jpeg,image/png,image/webp,image/*;q=0.8" } });
      if (r.status >= 300 && r.status < 400) {
        await r.body?.cancel().catch(() => {});
        const loc = r.headers.get("location");
        if (!loc) return null;
        at = new URL(loc, at).toString();
        continue;
      }
      if (!r.ok || !r.body) {
        await r.body?.cancel().catch(() => {});
        return null;
      }
      if (Number(r.headers.get("content-length") ?? 0) > MEDIA_LIMITS.picture) {
        await r.body.cancel().catch(() => {});
        return null;
      }
      const reader = r.body.getReader();
      const parts: Uint8Array[] = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MEDIA_LIMITS.picture) {
          await reader.cancel().catch(() => {});
          return null;
        }
        parts.push(value);
      }
      const out = new Uint8Array(size);
      let o = 0;
      for (const p of parts) {
        out.set(p, o);
        o += p.byteLength;
      }
      return size ? out : null;
    }
  } catch {
    /* timed out, or the server could not be reached */
  }
  return null;
}

/* runs `fn` on every item, `n` at a time */
async function eachLimited<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

/* ---------------- the import ---------------- */

/** Why one post was not imported: none of its pictures could be fetched or kept ("pictures"), the store's room for
    files is used up ("full"), the post is not there (deleted, or not his: "gone"), or his products are too big to add
    more to ("too-big") */
export type ImportFail = "pictures" | "full" | "gone" | "too-big";
export type ImportResult = { added: string[]; skipped: string[]; failed: { id: string; why: ImportFail }[] };

/* the most his saved products may take (app/api/store MAX_VALUE), and all his saved data (MAX_TOTAL) */
const MAX_VALUE = 3_000_000;
const MAX_TOTAL = 20_000_000;

/** Imports these posts (one call of the page: a few at a time) as hidden products. Each post on its own: one whose
    pictures fail fails alone. Posts already imported are skipped. The products are added in one transaction, under the
    same locks a save of the products takes (the store-order lock, then the save lock: app/api/store), so a save or a
    store order at the same moment waits and then sees them; the page then fetches the products again
    (serverSync.ts pullOnlineKeys), and a page still holding an older list merges them in on its next save
    (components/listMerge.ts: an item only the server added is kept). `created`: the time each new product gets, newest
    post first (the page gives the start of the import and each post's place in it). `edits`: what he changed on a
    post's product in the review (components/instagramEdits.ts): only the pictures he kept are fetched, in his order,
    and the product gets his name, prices, stock, description and categories. Reading the posts and fetching their
    pictures stop at IMPORT_FETCH_BUDGET: what was fetched by then is still added. */
export async function importPosts(
  pool: Pool,
  accountId: string,
  token: string,
  ids: string[],
  o: { lang: "ar" | "en"; created: (id: string) => number; edits?: Map<string, ImportEdit> },
): Promise<ImportResult> {
  const result: ImportResult = { added: [], skipped: [], failed: [] };
  const until = Date.now() + IMPORT_FETCH_BUDGET;
  /* the most the next call to Instagram may wait: PICTURE_WAIT / GRAPH_WAIT, or the time left when that is less */
  const left = (most: number) => Math.min(most, until - Date.now());
  const done = await importedOf(pool, accountId, ids);
  for (const id of ids) if (done.has(id)) result.skipped.push(id);
  /* each post with only the pictures he kept, in his order (read again from Instagram when the list he picked from is
     gone, so a picture's address is never an old one) */
  const todo = (await postsToImport(accountId, token, ids.filter((id) => !done.has(id)), left, result.failed)).map((p) => ({ ...p, pictures: pickPictures(p.pictures, o.edits?.get(p.id)?.pictures) }));

  /* every picture of every post, fetched and kept a few at a time; a post keeps the ones that worked, in order */
  const kept = new Map<string, (string | null)[]>(todo.map((p) => [p.id, p.pictures.map(() => null)]));
  const problem = new Map<string, MediaProblem>();
  const jobs = todo.flatMap((p) => p.pictures.map((url, i) => ({ post: p.id, i, url })));
  await eachLimited(jobs, PICTURES_AT_ONCE, async (j) => {
    if (problem.get(j.post) === "full" || problem.get(j.post) === "space") return;
    /* out of time: the rest of the pictures are left (a post with none fails as "pictures") */
    if (left(PICTURE_WAIT) < MIN_WAIT) return;
    const bytes = await fetchPicture(j.url, left(PICTURE_WAIT));
    if (!bytes) return;
    const r = await putMedia(pool, accountId, "product", bytes).catch(() => null);
    if (r?.ok) kept.get(j.post)![j.i] = r.url;
    else if (r) problem.set(j.post, r.problem);
  });

  const ready: { post: IgPost; images: string[] }[] = [];
  for (const p of todo) {
    const images = kept.get(p.id)!.filter((u): u is string => !!u);
    if (images.length) ready.push({ post: p, images });
    else result.failed.push({ id: p.id, why: problem.get(p.id) === "full" || problem.get(p.id) === "space" ? "full" : "pictures" });
  }
  if (!ready.length) return result;

  const c = await pool.connect();
  let added: { post: IgPost; product: Product }[] = [];
  try {
    await c.query("BEGIN");
    await shopLock(c, accountId);
    await c.query(`SELECT pg_advisory_xact_lock(71004, ($1::bigint % 2147483647)::int)`, [accountId]);
    /* another tab importing the same posts went first: those are skipped now */
    const already = await importedOf(c, accountId, ready.map((r) => r.post.id));
    const fresh = ready.filter((r) => {
      if (!already.has(r.post.id)) return true;
      result.skipped.push(r.post.id);
      return false;
    });
    if (fresh.length) {
      const { rows } = await c.query(`SELECT key, value FROM store_data WHERE account_id = $1 AND key = ANY($2::text[]) FOR UPDATE`, [accountId, ["seen-products", "seen-product-last-id"]]);
      const saved = new Map<string, string>(rows.map((r) => [r.key as string, r.value as string]));
      const ord = await c.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-orders'`, [accountId]);
      let list: unknown[] = [];
      try {
        const parsed = JSON.parse(saved.get("seen-products") ?? "[]");
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        /* not a list: the pages read it as none, and so does this */
      }
      /* a product's id is never given twice (components/productIds.ts): above every product, every id an order names
         and the highest id given before */
      let last = Math.max(0, Number(saved.get("seen-product-last-id")) || 0, highestId(list), highestOrderedId(ord.rows[0]?.value));
      added = fresh.map((r) => {
        last += 1;
        return { post: r.post, product: productOf(last, r.post, r.images, o, o.edits?.get(r.post.id)) };
      });
      const value = JSON.stringify([...added.map((a) => a.product), ...list]);
      if (value.length > MAX_VALUE) {
        await c.query("ROLLBACK");
        for (const r of fresh) result.failed.push({ id: r.post.id, why: "too-big" });
        return result;
      }
      await writeKey(c, accountId, "seen-products", value);
      await writeKey(c, accountId, "seen-product-last-id", String(last));
      const total = await c.query(`SELECT COALESCE(SUM(length(key) + COALESCE(plain_len, length(value))), 0)::bigint AS total FROM store_data WHERE account_id = $1`, [accountId]);
      if (Number(total.rows[0].total) > MAX_TOTAL) {
        await c.query("ROLLBACK");
        for (const r of fresh) result.failed.push({ id: r.post.id, why: "too-big" });
        return result;
      }
      await c.query(
        `INSERT INTO instagram_imports (account_id, media_id, product_id) SELECT $1, t.m, t.p FROM unnest($2::text[], $3::bigint[]) AS t(m, p) ON CONFLICT DO NOTHING`,
        [accountId, added.map((a) => a.post.id), added.map((a) => a.product.id)],
      );
      /* the new pictures are in use from now (server/media.ts keepMediaInUse) */
      await keepMediaInUse(c, accountId, [value]);
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  result.added.push(...added.map((a) => a.post.id));
  if (added.length) await syncCounts(pool, accountId);
  return result;
}

/* The posts to import, as listed (rememberPosts under `listKey`) or read again from Instagram. A post that is not
   there fails as "gone"; one not read before the budget ran out fails as "pictures". */
async function postsToImport(listKey: string, token: string, ids: string[], left: (most: number) => number, failed: { id: string; why: ImportFail }[]): Promise<IgPost[]> {
  const todo: IgPost[] = [];
  let tokenChecked = false;
  for (const id of ids) {
    try {
      let post = rememberedPost(listKey, id);
      if (!post) {
        if (left(GRAPH_WAIT) < MIN_WAIT) throw new IgError("down");
        post = (await readPost(token, id, left(GRAPH_WAIT))) ?? undefined;
      }
      if (post) {
        todo.push(post);
        continue;
      }
      /* Instagram answers a post that is not there like a token that no longer works: the token is asked about once,
         and one that no longer works stops the import (IgError "token") instead of failing every post as gone */
      if (!tokenChecked) {
        if (left(GRAPH_WAIT) < MIN_WAIT) throw new IgError("down");
        await tokenAccount(token, left(GRAPH_WAIT));
        tokenChecked = true;
      }
      failed.push({ id, why: "gone" });
    } catch (e) {
      /* out of time (not asked, or Instagram cut off at the end of the budget): this post fails, the call goes on */
      if (e instanceof IgError && e.problem === "down" && left(GRAPH_WAIT) < MIN_WAIT) {
        failed.push({ id, why: "pictures" });
        continue;
      }
      throw e;
    }
  }
  return todo;
}

/* ---------------- without an account ("Continue without an account", owner, 16 Dec 2026) ----------------
   A guest has no account and no store on the server (components/guest.ts), so nothing of his is kept here: the token he
   pasted comes with each call (app/api/instagram/guest), is used for that call only and never saved; the posts he was
   shown are remembered in this server's memory only, under a hash of the token (never the token). The import gives the
   products back to the page instead of saving them, each picture as picture data (fetched from Instagram's picture
   servers with the same checks, then checked as an upload is: server/media.ts checkMedia); the page shrinks them and
   keeps the products in this browser, as every guest product is. Removed with guest mode before launch
   (docs/ON-LAUNCH.md). */

/** The key a guest's listed posts are remembered under: a hash of his token, never the token */
export const guestKey = (token: string) => `guest:${createHash("sha256").update(token).digest("hex").slice(0, 32)}`;

/** A post made into a product for a guest: what the page saves (components/InstagramImport.tsx) */
export type GuestProduct = { post: string; name: string; description: string; price: number | null; pictures: string[] };
export type GuestImport = { products: GuestProduct[]; failed: { id: string; why: ImportFail }[] };
/* the most picture bytes one guest import call sends back (5 posts of up to 6 pictures: Instagram's are well under this) */
const GUEST_BYTES = 24_000_000;

/** These posts as products for a guest (nothing saved here). Each post on its own; a post none of whose pictures came
    fails as "pictures". `pick`: the pictures he kept of a post in the review, in his order (only those are fetched);
    the page applies the rest of his changes itself (components/InstagramImport.tsx keepGuestProducts). */
export async function guestImport(token: string, ids: string[], lang: "ar" | "en", pick: Map<string, number[]> = new Map()): Promise<GuestImport> {
  const out: GuestImport = { products: [], failed: [] };
  const until = Date.now() + IMPORT_FETCH_BUDGET;
  const left = (most: number) => Math.min(most, until - Date.now());
  const todo = (await postsToImport(guestKey(token), token, ids, left, out.failed)).map((p) => ({ ...p, pictures: pickPictures(p.pictures, pick.get(p.id)) }));
  const kept = new Map<string, (string | null)[]>(todo.map((p) => [p.id, p.pictures.map(() => null)]));
  let bytes = 0;
  const jobs = todo.flatMap((p) => p.pictures.map((url, i) => ({ post: p.id, i, url })));
  await eachLimited(jobs, PICTURES_AT_ONCE, async (j) => {
    if (left(PICTURE_WAIT) < MIN_WAIT || bytes >= GUEST_BYTES) return;
    const b = await fetchPicture(j.url, left(PICTURE_WAIT));
    if (!b) return;
    const sent = checkMedia(b, "product");
    if ("problem" in sent || !sent.mime.startsWith("image/") || bytes + b.byteLength > GUEST_BYTES) return;
    bytes += b.byteLength;
    kept.get(j.post)![j.i] = `data:${sent.mime};base64,${Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString("base64")}`;
  });
  for (const p of todo) {
    const pictures = kept.get(p.id)!.filter((u): u is string => !!u);
    if (!pictures.length) {
      out.failed.push({ id: p.id, why: "pictures" });
      continue;
    }
    const c = productFromCaption(p.caption);
    out.products.push({ post: p.id, name: c.name || fallbackName(lang, p.at), description: c.description, price: c.price, pictures });
  }
  return out;
}

/* the shops row Diwan reads (the product count) worked out again, under the save lock as app/api/store does. Already
   saved: a problem here only leaves Diwan's numbers behind until the next save. */
async function syncCounts(pool: Pool, accountId: string) {
  const sc = await pool.connect();
  let locked = false;
  try {
    await sc.query(`SELECT pg_advisory_lock(71004, ($1::bigint % 2147483647)::int)`, [accountId]);
    locked = true;
    await syncShop(accountId, sc);
  } catch (e) {
    console.error("[instagram] shop sync", accountId, e);
  } finally {
    if (locked) await sc.query(`SELECT pg_advisory_unlock(71004, ($1::bigint % 2147483647)::int)`, [accountId]).catch(() => {});
    sc.release();
  }
}

/* saves one key the way PUT /api/store does: sealed, with its plain length for the size limit */
async function writeKey(c: PoolClient, accountId: string, key: string, value: string) {
  await c.query(
    `INSERT INTO store_data (account_id, key, value, plain_len) VALUES ($1, $2, $3, $4)
     ON CONFLICT (account_id, key) DO UPDATE SET value = EXCLUDED.value, plain_len = EXCLUDED.plain_len, updated_at = now()`,
    [accountId, key, seal(value), value.length],
  );
}

const idOf = (x: unknown) => {
  const id = (x as { id?: unknown } | null)?.id;
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : 0;
};
const highestId = (list: unknown[]) => list.reduce<number>((n, x) => Math.max(n, idOf(x)), 0);
function highestOrderedId(orders: unknown): number {
  try {
    const list = JSON.parse(typeof orders === "string" ? orders : "[]");
    if (!Array.isArray(list)) return 0;
    let n = 0;
    for (const o of list) for (const i of Array.isArray((o as { items?: unknown })?.items) ? (o as { items: unknown[] }).items : []) n = Math.max(n, idOf(i));
    return n;
  } catch {
    return 0;
  }
}

/* A post as a product: hidden (not on the store until he shows it), 100 in stock (IMPORTED_QUANTITY, owner 16 Dec 2026), the caption's name, description
   and price (none when the caption has no clear one: the product then waits for his price, as the editor asks for one
   before it saves), the post's pictures, and the post's id. The rest as a new product starts (Products.tsx `blank`).
   `edit`: what he set in the review instead (its name, prices, stock, description, categories), through cleanProduct
   like every saved product. */
function productOf(id: number, post: IgPost, images: string[], o: { lang: "ar" | "en"; created: (id: string) => number }, edit?: ImportEdit): Product {
  const c = productFromCaption(post.caption);
  const name = c.name || fallbackName(o.lang, post.at);
  const made = cleanProduct({
    id,
    images,
    name,
    price: c.price,
    sale: null,
    cost: null,
    categories: [],
    brand: "",
    description: c.description,
    notes: "",
    badge: "",
    quantity: IMPORTED_QUANTITY,
    unlimited: false,
    hidden: true,
    featured: false,
    shipping: true,
    lowAt: 3,
    restockMin: 15,
    restockPct: 100,
    lowBy: "whatsapp",
    restockBy: "email",
    created: o.created(post.id),
    instagram: post.id,
    ...(edit ? editedFields(edit, name) : {}),
  });
  if (!made) throw new Error("instagram: product not made");
  return made;
}
