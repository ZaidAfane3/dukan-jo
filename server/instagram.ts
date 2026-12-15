import type { Pool, PoolClient } from "pg";
import { fallbackName, productFromCaption } from "@/components/instagramCaption";
import { MEDIA_LIMITS } from "@/components/mediaRules";
import { cleanProduct, INSTAGRAM_ID, type Product } from "@/components/records";
import { seal } from "./crypto";
import { keepMediaInUse, putMedia, type MediaProblem } from "./media";
import { syncShop } from "./shops";
import { shopLock } from "./storeOrders";

/* «استيراد من إنستغرام» / "Import from Instagram" (owner, 15 Dec 2026). A merchant pastes the access token of his
   Instagram business or creator account (Instagram API with Instagram Login), and his posts become hidden products:
   the caption's first line the name, the rest the description, a price written clearly in it the price, the post's
   pictures (each picture of a carousel, a video's cover) the product's pictures (components/instagramCaption.ts).

   Everything Instagram is asked happens here, on the server: the token is kept sealed (instagram_links,
   server/schema.ts) and never goes back to a page. The pictures' addresses on Instagram's servers stop working after a
   while, so each picture is fetched here and kept as one of the store's own files (server/media.ts putMedia: the same
   checks as a picture he uploads). Only from Instagram's own picture servers (https, a host ending in .cdninstagram.com
   or .fbcdn.net, also after a redirect), at most MEDIA_LIMITS.picture bytes, and never waiting longer than PICTURE_WAIT.

   A post made into a product is remembered (instagram_imports), so it is never imported twice. Diwan's switch and the
   most posts read at a time: platform setting instagram_import (app/api/instagram checks both). */

const GRAPH = "https://graph.instagram.com";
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

/* One call to Instagram. The token goes in the address (Instagram's way); the address is never written to a log. */
async function graph(url: URL, token: string, wait = GRAPH_WAIT): Promise<Record<string, unknown>> {
  if (url.origin !== GRAPH) throw new IgError("down");
  url.searchParams.set("access_token", token);
  let r: Response;
  try {
    r = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(wait) });
  } catch {
    throw new IgError("down");
  }
  const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
  if (r.ok && j && typeof j === "object") return j;
  const e = (j?.error ?? {}) as { code?: unknown; type?: unknown };
  const code = Number(e.code);
  /* 4, 17, 32, 613: the app or the account made too many calls; 190 and OAuth errors: the token does not work; 10 and
     200-299: it has no permission to read this */
  if ([4, 17, 32, 613].includes(code) || r.status === 429) throw new IgError("limit");
  if (code === 190 || e.type === "OAuthException" || code === 10 || (code >= 200 && code < 300) || r.status === 400 || r.status === 401 || r.status === 403) throw new IgError("token");
  throw new IgError("down");
}

/** The Instagram account a token reads: { id, username }, or an IgError. `wait`: the most to wait for Instagram. */
export async function tokenAccount(token: string, wait = GRAPH_WAIT): Promise<{ id: string; username: string }> {
  const u = new URL(`${GRAPH}/me`);
  u.searchParams.set("fields", "id,username");
  const j = await graph(u, token, wait);
  const id = typeof j.id === "string" || typeof j.id === "number" ? String(j.id) : "";
  const username = typeof j.username === "string" ? j.username.slice(0, 60) : "";
  if (!/^\d{1,40}$/.test(id) || !/^[A-Za-z0-9._]{1,60}$/.test(username)) throw new IgError("token");
  return { id, username };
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
export async function listPosts(token: string, max: number): Promise<{ posts: IgPost[]; more: boolean }> {
  const posts: IgPost[] = [];
  let next: URL | null = new URL(`${GRAPH}/me/media`);
  next.searchParams.set("fields", POST_FIELDS);
  next.searchParams.set("limit", String(Math.min(50, max)));
  let more = false;
  /* a page can hold fewer than asked: never more pages than needed for `max` at 10 a page */
  for (let pages = 0; next && pages < Math.ceil(max / 10) + 1; pages++) {
    const j = await graph(next, token);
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
        if (u.origin === GRAPH) next = u;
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
  const u = new URL(`${GRAPH}/${id}`);
  u.searchParams.set("fields", POST_FIELDS);
  try {
    return postOf(await graph(u, token, wait));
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
export async function readLink(pool: Pool, accountId: string): Promise<{ token: string; username: string; renewDue: boolean } | null> {
  const { rows } = await pool.query(
    `SELECT token, username, refreshed_at < now() - make_interval(days => $2::int) AS due FROM instagram_links WHERE account_id = $1`,
    [accountId, RENEW_AFTER_DAYS],
  );
  const r = rows[0];
  return r && typeof r.token === "string" ? { token: r.token, username: r.username, renewDue: r.due === true } : null;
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
    does not renew (a short-lived one, or one less than a day old) keeps working until it ends: nothing is said. */
export async function renewToken(pool: Pool, accountId: string, token: string): Promise<void> {
  try {
    const u = new URL(`${GRAPH}/refresh_access_token`);
    u.searchParams.set("grant_type", "ig_refresh_token");
    const j = await graph(u, token);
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
    post first (the page gives the start of the import and each post's place in it). Reading the posts and fetching
    their pictures stop at IMPORT_FETCH_BUDGET: what was fetched by then is still added. */
export async function importPosts(
  pool: Pool,
  accountId: string,
  token: string,
  ids: string[],
  o: { lang: "ar" | "en"; created: (id: string) => number },
): Promise<ImportResult> {
  const result: ImportResult = { added: [], skipped: [], failed: [] };
  const until = Date.now() + IMPORT_FETCH_BUDGET;
  /* the most the next call to Instagram may wait: PICTURE_WAIT / GRAPH_WAIT, or the time left when that is less */
  const left = (most: number) => Math.min(most, until - Date.now());
  const done = await importedOf(pool, accountId, ids);
  const todo: IgPost[] = [];
  let tokenChecked = false;
  for (const id of ids) {
    if (done.has(id)) {
      result.skipped.push(id);
      continue;
    }
    try {
      let post = rememberedPost(accountId, id);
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
      result.failed.push({ id, why: "gone" });
    } catch (e) {
      /* out of time (not asked, or Instagram cut off at the end of the budget): this post fails, the call goes on */
      if (e instanceof IgError && e.problem === "down" && left(GRAPH_WAIT) < MIN_WAIT) {
        result.failed.push({ id, why: "pictures" });
        continue;
      }
      throw e;
    }
  }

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
        return { post: r.post, product: productOf(last, r.post, r.images, o) };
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

/* A post as a product: hidden (not on the store until he shows it), no stock typed yet, the caption's name, description
   and price (none when the caption has no clear one: the product then waits for his price, as the editor asks for one
   before it saves), the post's pictures, and the post's id. The rest as a new product starts (Products.tsx `blank`). */
function productOf(id: number, post: IgPost, images: string[], o: { lang: "ar" | "en"; created: (id: string) => number }): Product {
  const c = productFromCaption(post.caption);
  const made = cleanProduct({
    id,
    images,
    name: c.name || fallbackName(o.lang, post.at),
    price: c.price,
    sale: null,
    cost: null,
    categories: [],
    brand: "",
    description: c.description,
    notes: "",
    badge: "",
    quantity: 0,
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
  });
  if (!made) throw new Error("instagram: product not made");
  return made;
}
