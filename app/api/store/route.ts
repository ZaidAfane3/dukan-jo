import type { NextRequest, NextResponse } from "next/server";
import { answer, CLIENT_HEADER, currentAccount, guarded, otherAccount, sameOrigin, startRunning, tooManyFor, readJsonOr, unreadable, type SessionAccount } from "@/server/auth";
import { hasDoubleDash, reservedForNew } from "@/components/safe";
import { browserOnlyKey } from "@/components/browserKeys";
import { cleanSetup } from "@/components/safeAccount";
import { seal } from "@/server/crypto";
import { approvedFor, courierApprovals, handOverProofs, ownCourierPhone, pinLegacyApprovals, pinNextApprovals, proofChecks } from "@/server/courierProof";
import { proofSent, sellWhy, type SellWhy } from "@/components/sellWhy";
import { db } from "@/server/db";
import { readSetting } from "@/server/settings";
import { backgroundVideoOff, nextCouponsOff, planHas, planOf, productsWithin } from "@/server/plans";
import { keepMediaInUse, mediaGone, movePicturesOut, sweepSoon } from "@/server/media";
import { SHOP_KEYS, slugTaken, syncShopLocked, touchShop } from "@/server/shops";
import { bigStockUnlimited, mergeOnlineSales, ONLINE_KEYS, onlineRev, renumberHandOrders, sellPlatform, shopLock, sizesNamedTwice, type OnlineKey } from "@/server/storeOrders";
import { liveMissing, readyToSell, type SellNeed } from "@/components/safeOrder";
import { cleanThemeState, themeInUse, themeOwner } from "@/server/themeOwnership";
import { stripPaidLooks } from "@/components/themeLooks";
import { lightPage } from "@/components/storefront/lightPage";
import { valueVersion } from "@/server/storeVersion";
import { keepLegalPages } from "@/server/legalPages";
import { enforcePagesSave } from "@/server/infoPages";
import { slugHeld } from "@/server/slugHolds";
import { STORE_QR_KEY } from "@/components/storeQr";
import { LIST_KEYS, listMarks, mergeList, VALUE_MAX, VERSION_KEYS } from "@/components/listMerge";
import { lastOrderNumber, ORDER_NUMBER_KEY } from "@/components/orderNumbers";
import { PRODUCT_LAST_ID } from "@/components/productIds";
import { GOAL_COLOR_KEY } from "@/components/goalColor";
import { maintenanceText } from "@/components/maintenance";
import { keepAlertsWhenOff } from "@/server/productAlerts";
import { keepProductColours } from "@/server/productColours";
import { keepInvoiceMarksWhenOff } from "@/server/invoiceMarks";
import { INVOICE_KEY } from "@/components/ordersContent";
import { noteMerchantSave } from "@/server/reportData";

/* the keys whose save may name the version it was made from (see PUT "base") */
const VERSIONED = (k: string) => LIST_KEYS.has(k) || VERSION_KEYS.has(k);

export const dynamic = "force-dynamic";

/* Everything a merchant's store saves (setup, design, themes, products, orders, settings...) is kept on the server under
   their account, key by key, as the pages write it to the browser (see components/serverSync.ts). Only the signed-in
   account's own rows are ever read or written. The pages already clean every value they read back (safeAccount.ts and
   the other clean* functions), so a bad value can't break them.

   After a save that touches the setup, products, orders, design or pause, the shop's row for Diwan (server/shops.ts) is
   worked out again. Refused saves: 423 "suspended" (Bastah suspended the store), 409 "slug-taken" (the setup's store
   link belongs to another shop), 409 "not-ready" with `missing` and `why` (components/sellWhy.ts: which setup steps,
   and why delivery is missing, his own courier's proof included) (a save that would open a store not ready to sell, or
   leave a live one without a way to pay or to get orders: safeOrder readyToSell). A refused save changes nothing.
   A link another store took in the same second, found only once this save is kept: the save is "ok" with
   "refused": { "seen-setup": { result: "slug-taken" } }, and the setup as kept (with the link the store had before, or
   none) comes back in "rewritten".

   Pictures: a key that can hold pictures (components/mediaRules.ts PICTURE_KEYS) and still carries picture data (a page
   from before, or a picture the browser could not send on its own) has each picture kept as a file first
   (server/media.ts) and replaced by its address. The answer then gives those keys as saved ("rewritten"), so the browser
   keeps the smaller copy too. The size limits below are checked after that, so they only count the merchant's words and
   numbers. Too big after that: 413 "too-big" with the key, and nothing is written.

   Themes: the "seen-themes" key says which themes the store has and which one it uses. What it says about a paid theme
   is kept only when Bastah recorded the purchase (server/themeOwnership.ts); the corrected value comes back in
   "rewritten" too. A save that puts a paid theme he did not buy on the store is not kept for that key (and the design
   sent with it): "refused" gives each such key { result: "theme-not-bought", theme, value: the server's copy }.
   The same check runs on every save of the design (seen-storefront), also when it comes alone: against the theme in use
   that the server has, it is refused the same way while that theme is a paid one he did not buy, and the looks of a paid
   theme he did not buy are taken out of it (components/themeLooks.ts stripPaidLooks, as the public store does), the
   kept value coming back in "rewritten".

   Store orders: customers' orders on the public store take stock out of the saved products (and count coupon uses)
   on the server, and count them as online sales on each product and coupon (server/storeOrders.ts). A save of the
   products or coupons carries the counts of the copy it was made from, so the orders that copy has not seen are taken
   again from it before it is kept (mergeOnlineSales): a save from an older copy (another tab, a page left open) can't
   put back stock that was sold. The kept value comes back in "rewritten", so the browser keeps it too. GET answers
   "rev", the newest store order, so the browser knows when to fetch the products again (serverSync.ts). The last order
   number given (components/orderNumbers.ts) is raised by store orders on the server: a save keeps the higher of the two
   (the kept value comes back in "rewritten"). */

const MAX_KEY = 200;
const MAX_VALUE = VALUE_MAX;
const MAX_BODY = 8_000_000;
/* about four times what a browser's localStorage holds */
const MAX_TOTAL = 20_000_000;

/* the keys the browser shares between accounts are never stored per account. A key is a short name the pages choose: no
   character that can't be seen or stored (a null character), and never the mark of a sealed value (server/crypto.ts:
   db.ts would open it on the way out). */
const okKey = (k: string) =>
  k.length > 0 && k.length <= MAX_KEY && !/[\u0000-\u001f\u007f]/.test(k) && !k.startsWith("e1:") && !browserOnlyKey(k) && !k.startsWith("acct:");

/* the keys that decide whether the store is live and ready to sell (see PUT "not-ready") */
const LIVE_KEYS = ["seen-setup", "seen-storefront", "seen-maintenance"];
/* the rows a store order locks (server/storeOrders.ts placeStoreOrder, under the store-order lock): a save writing one
   of them takes that lock first (PUT) */
const ORDER_ROW_KEYS = ["seen-setup", "seen-products", "seen-freedelivery", "seen-orders", ORDER_NUMBER_KEY, "seen-coupons"];
const parsed = (v: string | null): unknown => {
  if (v === null) return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};
const setupIn = (v: string | null) => cleanSetup(parsed(v));
const pausedIn = (v: string | null) => {
  const m = parsed(v);
  return !!m && typeof m === "object" && (m as { on?: unknown }).on === true;
};
/* closed since the setup ended, never opened yet (components/maintenance.ts `ready`) */
const readyIn = (v: string | null) => {
  const m = parsed(v);
  return pausedIn(v) && (m as { ready?: unknown }).ready === true;
};

/** All of the account's saved data, as { key: value }, or only the keys asked for (?keys=a,b). "rev": the newest store
    order the saved products and coupons include, read in the same query so it always matches them. "versions":
    of the lists and of VERSION_KEYS (components/listMerge.ts), which the browser names when it saves them: that is what
    keeps a change it left waiting from going over a newer one of another device (PUT "base"). "times": when each key was
    last changed here; no page decides anything by it. */
export const GET = guarded(async (req: NextRequest) => {
  const a = await currentAccount(req);
  if (!a) return answer({ result: "none" }, 401);
  /* a tab still on the account signed in before must not take this one's data */
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  /* a count of its own: another page's many calls never keep a merchant from loading his store */
  if (tooManyFor(`store-read:${a.id}`, 600, 10)) return answer({ result: "slow-down" }, 429);
  touchShop(a.id);
  const only = (req.nextUrl.searchParams.get("keys") ?? "").split(",").filter((k) => k && okKey(k)).slice(0, 20);
  const pool = await db();
  const { rows } = await pool.query(
    `SELECT key, value, (EXTRACT(EPOCH FROM updated_at) * 1000)::float8 AS t, (SELECT COALESCE(MAX(id), 0) FROM store_orders WHERE account_id = $1) AS rev
       FROM store_data WHERE account_id = $1${only.length ? " AND key = ANY($2::text[])" : ""}`,
    only.length ? [a.id, only] : [a.id],
  );
  const data: Record<string, string> = {};
  /* the version of each list, which the browser names when it saves it (see PUT "base") */
  const versions: Record<string, string> = {};
  const times: Record<string, number> = {};
  for (const r of rows) {
    data[r.key] = r.value;
    if (VERSIONED(r.key)) versions[r.key] = valueVersion(r.value);
    times[r.key] = Math.round(Number(r.t));
  }
  const rev = rows.length ? Number(rows[0].rev) : await onlineRev(pool, a.id);
  return answer({ result: "ok", data, rev, versions, times });
});

/** Saves changes: { set: { key: value }, remove: [key] }. Answers { result: "ok", rewritten?: { key: value } } */
export const PUT = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  const a = await currentAccount(req);
  if (!a) return answer({ result: "none" }, 401);
  /* a tab still on the account signed in before must not save its data under this one */
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  if (a.suspended) return answer({ result: "suspended" }, 423);
  /* the heaviest write (up to 8 MB): at most SAVES_AT_ONCE of one account's saves run at the same time (security audit
     N01). Each holds its body in memory and, while it waits for the account's save lock, one of the server's few
     database connections, so one account sending many at once would hold up every other store. The others are told
     at once to wait ("slow-down"); the pages send their saves one after the other and try a refused one again a few
     seconds later (components/serverSync.ts). */
  const done = startRunning(`store-save:${a.id}`, SAVES_AT_ONCE);
  if (!done) return answer({ result: "slow-down" }, 429);
  try {
    /* and the pages save at most every few seconds */
    if (tooManyFor(`store-save:${a.id}`, 120, 10)) return answer({ result: "slow-down" }, 429);
    return await save(req, a);
  } finally {
    done();
  }
});

/* one of the account's keys as the server has it now, through the save's own connection */
async function storedValue(client: { query: (sql: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> }, accountId: string, key: string): Promise<string | null> {
  const { rows } = await client.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = $2`, [accountId, key]);
  return (rows[0]?.value as string | undefined) ?? null;
}

/* one account's saves running at the same time, at most (PUT) */
const SAVES_AT_ONCE = 2;

/* PUT's save itself, once it may run */
async function save(req: NextRequest, a: SessionAccount): Promise<NextResponse> {
  const read = await readJsonOr(req, MAX_BODY);
  if (!("body" in read)) return unreadable(read.why);
  const body = read.body;
  const set = body.set && typeof body.set === "object" && !Array.isArray(body.set) ? Object.entries(body.set as Record<string, unknown>) : [];
  const remove = Array.isArray(body.remove) ? body.remove : [];
  if (set.length + remove.length > 500) return answer({ result: "invalid" }, 400);
  for (const [k, v] of set) if (!okKey(k) || typeof v !== "string") return answer({ result: "invalid" }, 400);
  for (const k of remove) if (typeof k !== "string" || !okKey(k)) return answer({ result: "invalid" }, 400);
  /* the reports he made to download again (components/Reports.tsx) are kept only while Diwan has report files on and his
     plan has them */
  const reportsAt = set.findIndex(([k]) => k === "seen-reports");
  if (reportsAt >= 0 && (!(await readSetting("reports_features")).files || !planHas(await planOf(a.id), "reportFiles"))) set.splice(reportsAt, 1);
  /* the version each list's copy came from ("" when the browser had none on the server): a list changed since is not
     saved, and the answer gives it as it is now ("stale"), for the browser to merge with its own and send again. The
     other VERSION_KEYS (the setup, the pause, the invoice settings, ...) name one only when the browser sends a change
     it kept waiting from before (its outbox), the design on every save (serverSync.ts request): one another window or device saved since is not
     kept either, and the browser takes the server's copy (the designer says so and lets him choose). */
  const base: Record<string, string> = {};
  if (body.base && typeof body.base === "object" && !Array.isArray(body.base))
    for (const [k, v] of Object.entries(body.base as Record<string, unknown>)) if (VERSIONED(k) && typeof v === "string" && v.length <= 64) base[k] = v;
  /* a list sent with no version by a page that names the ones it knows (serverSync.ts CLIENT_HEADER): that page never saw
     the server's, so it is merged with it below, item by item, never put over it. (A tab from before that header names
     no version at all, and saves whole as it always did.) */
  const unseen = req.headers.get(CLIENT_HEADER) === null ? [] : set.filter(([k]) => LIST_KEYS.has(k) && !Object.hasOwn(base, k));
  const online = set.filter(([k]) => (ONLINE_KEYS as readonly string[]).includes(k));
  /* the last order number the store gave (components/orderNumbers.ts): store orders raise it too, so a save never lowers it */
  let numberEntry = set.find(([k]) => k === ORDER_NUMBER_KEY);
  /* the highest product id given (components/productIds.ts): an Instagram import raises it here too, the same rule. And
     neither is ever removed: the next number would be one already given. */
  const productIdEntry = set.find(([k]) => k === PRODUCT_LAST_ID);
  for (let i = remove.length - 1; i >= 0; i--) if (remove[i] === ORDER_NUMBER_KEY || remove[i] === PRODUCT_LAST_ID) remove.splice(i, 1);
  /* his own orders: an order he just added may carry a number a store order took meanwhile (renumberHandOrders) */
  const ordersSave = set.some(([k]) => k === "seen-orders");

  /* what the browser says about its themes is checked against the purchases Bastah recorded (server/themeOwnership.ts):
     a paid theme the store did not buy leaves its "owned" list, and a save that puts one on the store (as the theme in
     use, or a copy or edit of it in use) is refused for that key, with the design saved with it: both stay as they are
     on the server and come back in "refused" (result "theme-not-bought", the theme), for the page to put back and say
     so. The rest of the save goes on. */
  /* the Store link page's QR code choices (logo, colour) are kept only while Diwan has the QR code card on (platform
     setting store_qr): with it off the page has no card, and a save of them from an old page is left out, not stored */
  const qrSave = set.findIndex(([k]) => k === STORE_QR_KEY);
  if (qrSave >= 0 && !(await readSetting("store_qr")).on) set.splice(qrSave, 1);
  /* each key the server changed from what the browser sent, sent back for it to keep */
  const rewritten: Record<string, string> = {};
  const refused: Record<string, { result: "theme-not-bought"; theme: string; value: string | null } | { result: "not-ready"; missing: SellNeed[]; why: SellWhy; value: string | null } | { result: "slug-taken" }> = {};
  /* the colour of his monthly goal's bar: merchants no longer choose one (owner, 16 Dec 2026), so an old saved colour
     is kept empty and comes back in "rewritten", and the bar shows in Bastah's colours */
  const goalColor = set.find(([k]) => k === GOAL_COLOR_KEY);
  if (goalColor) {
    const kept = "";
    if (kept !== goalColor[1]) {
      goalColor[1] = kept;
      rewritten[GOAL_COLOR_KEY] = kept;
    }
  }
  const themeState = set.find(([k]) => k === "seen-themes");
  const designSave = set.find(([k]) => k === "seen-storefront");
  const owns = themeState || designSave ? await themeOwner(await db(), a.id) : null;
  if (themeState && owns) {
    const checked = cleanThemeState(themeState[1] as string, owns);
    if (checked.notBought) {
      const held = ["seen-themes", "seen-storefront"].filter((k) => set.some(([s]) => s === k));
      const { rows } = await (await db()).query(`SELECT key, value FROM store_data WHERE account_id = $1 AND key = ANY($2::text[])`, [a.id, held]);
      const now = new Map<string, string>(rows.map((r) => [r.key as string, r.value as string]));
      for (const k of held) {
        refused[k] = { result: "theme-not-bought", theme: checked.notBought, value: now.get(k) ?? null };
        set.splice(set.findIndex(([s]) => s === k), 1);
        delete rewritten[k];
      }
    } else if (checked.value !== null) {
      themeState[1] = checked.value;
      rewritten[themeState[0]] = checked.value;
    }
  } else if (designSave && owns) {
    /* the design alone: checked against the theme in use the server has */
    const { rows } = await (await db()).query(`SELECT key, value FROM store_data WHERE account_id = $1 AND key = ANY($2::text[])`, [a.id, ["seen-themes", "seen-storefront"]]);
    const now = new Map<string, string>(rows.map((r) => [r.key as string, r.value as string]));
    const inUse = themeInUse(now.get("seen-themes") ?? null);
    if (inUse && !owns(inUse)) {
      refused["seen-storefront"] = { result: "theme-not-bought", theme: inUse, value: now.get("seen-storefront") ?? null };
      set.splice(set.indexOf(designSave), 1);
      delete rewritten["seen-storefront"];
    }
  }
  /* a design kept: never with the looks of a paid theme he did not buy */
  if (owns && designSave && set.includes(designSave)) {
    try {
      const design = JSON.parse(designSave[1] as string);
      const kept = stripPaidLooks(design, owns);
      if (kept !== design) {
        designSave[1] = JSON.stringify(kept);
        rewritten["seen-storefront"] = designSave[1] as string;
      }
    } catch {
      /* not JSON: the pages read it back as no design */
    }
  }
  /* a design kept: always a light store (owner, 15 Dec 2026; components/storefront/lightPage.ts). A dark page background or
     light page text becomes the starter design's light page and dark text, and the veil over a page picture is at least
     PAGE_VEIL_MIN; the kept value comes back in "rewritten", so the designer shows what the store keeps */
  if (designSave && set.includes(designSave)) {
    try {
      const design = JSON.parse(designSave[1] as string);
      const kept = lightPage(design);
      if (kept !== design) {
        designSave[1] = JSON.stringify(kept);
        rewritten["seen-storefront"] = designSave[1] as string;
      }
    } catch {
      /* not JSON: the pages read it back as no design */
    }
  }
  /* A store opens to customers with its first design save (seen-storefront) and again when he takes it off maintenance
     (seen-maintenance): neither is kept while it is not ready to sell (safeOrder readyToSell: a way to pay that is on,
     and pickup or a valid delivery choice). A live store is never taken offline for it, but a setup save that would
     leave it missing something it had is not kept either (a store Diwan's change already left without a way to pay can
     still save the rest of its setup). Only those keys are held back, with the server's copy, as for a theme not bought;
     a save of nothing else is answered 409 "not-ready" with what is missing, and "refused" (each key with the server's
     copy, as above) for the browser to put back.
     It is checked inside the save's transaction, under the account's save lock (below), against the stored values as
     this save leaves them: two devices saving at once (one taking away the last way to pay of a paused store, the other
     reopening it) are checked one after the other, so the second sees what the first kept. */
  const touchesLive = [...set.map(([k]) => k), ...(remove as string[])].some((k) => LIVE_KEYS.includes(k));
  /* what Bastah has on; whether Diwan approved his own courier's proof is asked under the save lock below, for each
     setup checked (an approval is for one courier: server/courierProof.ts) */
  const platform = touchesLive ? await sellPlatform() : null;

  /* a store link belongs to one shop only */
  const setup = set.find(([k]) => k === "seen-setup");
  if (setup) {
    let slug = "";
    try {
      slug = cleanSetup(JSON.parse(setup[1] as string))?.slug ?? "";
    } catch {
      /* not JSON: the pages read it back as no setup */
    }
    if (slug && (await slugTaken(slug, a.id))) return answer({ result: "slug-taken" }, 409);
    /* another store's old link, still held for it for a couple of days (server/slugHolds.ts) */
    if (slug && (await slugHeld(slug, a.id))) return answer({ result: "slug-reserved" }, 409);
    /* a name reserved later (safe.ts RESERVED_FOR_NEW) stays with a store that already had it, but can't be newly chosen */
    /* and so do two dashes in a row (safe.ts hasDoubleDash): kept by a store that had them, refused as a new choice. The
       same "slug-reserved" answer, which the browser already knows how to undo (serverSync.ts takeBackSlug); the Store
       link page refuses such a link before it is ever sent, so only an old page open somewhere would meet it. */
    if (slug && (reservedForNew(slug) || hasDoubleDash(slug))) {
      const cur = await (await db()).query(`SELECT slug FROM shops WHERE account_id = $1`, [a.id]);
      if ((cur.rows[0]?.slug as string | null | undefined)?.toLowerCase() !== slug.toLowerCase()) return answer({ result: "slug-reserved" }, 409);
    }
  }

  /* pictures still inside the data become files, before anything is measured, and only once the
     store link is checked, so a save refused for it leaves no files behind */
  for (const entry of set) {
    const next = await movePicturesOut(await db(), a.id, entry[0], entry[1] as string);
    if (next !== null) {
      entry[1] = next;
      rewritten[entry[0]] = next;
    }
  }
  /* his info pages: checked inside the save's transaction (below), against the pages as stored then */
  const pagesEntry = set.find(([k]) => k === "seen-pages");
  const pagesSwitches = pagesEntry ? await readSetting("info_pages") : null;
  const tooLong = set.find(([, v]) => (v as string).length > MAX_VALUE);
  if (tooLong) return answer({ result: "too-big", key: tooLong[0] }, 413);

  const stale: Record<string, { value: string | null; v: string }> = {};
  /* what his plan did not let in (server/plans.ts), said by the page (SaveNotice.tsx): how many products went to the bin,
     a next-order coupon kept off, a background video not kept. The rest of the save is kept. */
  const planHeld: { products?: number; limit?: number; nextOrder?: true; backgroundVideo?: true } = {};
  /* his delivery choice saved with his own courier, or held back only because it can't sell yet (a live store without
     pickup whose new courier has no approved proof): the courier proofs still waiting for a check that were for the
     courier saved until now, or for none, are for that courier now (server/courierProof.ts handOverProofs). Run once
     the save is answered (kept or refused). courierBefore: the own courier's phone of the setup as saved before this
     save, read under the save lock below (undefined until read: then nothing is handed over). */
  let courierBefore: string | null | undefined;
  const handOver = async () => {
    if (!setup || courierBefore === undefined || !(set.some(([k]) => k === "seen-setup") || refused["seen-setup"]?.result === "not-ready")) return;
    const phone = ownCourierPhone(setup[1] as string);
    if (phone !== null) await handOverProofs(await db(), a.id, phone, courierBefore).catch((e) => console.error("[documents] hand over", a.id, e));
  };
  /* a save answered inside the transaction that still hands over (not-ready): done after the connection is given back */
  let handOverAfter = false;
  let gone: Record<string, string[]> = {};
  const client = await (await db()).connect();
  try {
    await client.query("BEGIN");
    const asked = [...set.map(([k]) => k), ...(remove as string[])].filter((k) => Object.hasOwn(base, k));
    /* a save of the products or coupons waits for an order being placed on the store, and takes again what the store
       sold online that the browser's copy has not seen. Any save that locks or writes a row a store order locks too
       (the lists read FOR UPDATE below, the setup, design and pause, or one of the order's own keys) takes the same lock
       first, before any row: a store order takes it and then those rows, so the two can never each hold what the other
       waits for (a deadlock that would fail one of them) */
    const touched = [...set.map(([k]) => k), ...(remove as string[])];
    if (online.length || numberEntry || productIdEntry || ordersSave || asked.length || unseen.length || touchesLive || touched.some((k) => ORDER_ROW_KEYS.includes(k))) await shopLock(client, a.id);
    /* one save of the account's lists, or of what decides whether the store is live (setup, design, pause), at a time:
       a lock that exists before any row does, so a second device that also had no copy on the server ("") waits for
       the first and then finds its row, and gets "stale" to merge with it, instead of writing over it (a row lock alone
       can't hold a row that isn't there yet); and a store's readiness is checked against what the save before kept.
       Always taken after the store-order lock above (71002, then 71004), never the other way round. */
    if (asked.length || unseen.length || touchesLive) await client.query(`SELECT pg_advisory_xact_lock(71004, ($1::bigint % 2147483647)::int)`, [a.id]);
    if (asked.length) {
      const { rows } = await client.query(`SELECT key, value FROM store_data WHERE account_id = $1 AND key = ANY($2::text[]) FOR UPDATE`, [a.id, asked]);
      const now = new Map<string, string>(rows.map((r) => [r.key as string, r.value as string]));
      for (const k of asked) {
        const cur = now.get(k) ?? null;
        const v = cur === null ? "" : valueVersion(cur);
        /* (removed, and none here any more: nothing to keep) */
        if (v !== base[k] && !(cur === null && remove.includes(k))) stale[k] = { value: cur, v };
      }
      /* the theme in use goes with the design it was put on with (My themes "Use this theme", or a theme tried in the
         designer and saved): a design not kept because another window or device saved one since keeps the themes sent
         with it from being kept too, so the store never says it uses a theme its design is not (QA EDGE-035). They come
         back "stale" with the server's copy, which the browser takes back, as for the design. */
      if (stale["seen-storefront"] && !stale["seen-themes"] && set.some(([k]) => k === "seen-themes")) {
        const th = await client.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-themes' FOR UPDATE`, [a.id]);
        const cur = (th.rows[0]?.value as string | undefined) ?? null;
        stale["seen-themes"] = { value: cur, v: cur === null ? "" : valueVersion(cur) };
      }
      for (let i = set.length - 1; i >= 0; i--) if (Object.hasOwn(stale, set[i][0])) set.splice(i, 1);
      /* a list removed by a page that has not seen it as it is now stays, and goes back to that page */
      for (let i = remove.length - 1; i >= 0; i--) if (Object.hasOwn(stale, remove[i] as string)) remove.splice(i, 1);
      for (const k of Object.keys(stale)) delete rewritten[k];
    }
    if (unseen.length) {
      const { rows } = await client.query(`SELECT key, value FROM store_data WHERE account_id = $1 AND key = ANY($2::text[]) FOR UPDATE`, [a.id, unseen.map(([k]) => k)]);
      const now = new Map<string, string>(rows.map((r) => [r.key as string, r.value as string]));
      for (const entry of unseen) {
        const cur = now.get(entry[0]);
        if (cur === undefined || cur === entry[1] || listMarks(cur) === null) continue;
        /* one that can't be merged leaves the server's as it is */
        const both = mergeList(entry[0], { m: {} }, entry[1] as string, cur) ?? cur;
        if (both.length > MAX_VALUE) {
          await client.query("ROLLBACK");
          return answer({ result: "too-big", key: entry[0] }, 413);
        }
        entry[1] = both;
        rewritten[entry[0]] = both;
      }
    }
    if (touchesLive && platform) {
      /* read under the lock and held until the commit: the values every other such save of this account will see */
      const { rows } = await client.query(`SELECT key, value FROM store_data WHERE account_id = $1 AND key = ANY($2::text[]) FOR UPDATE`, [a.id, LIVE_KEYS]);
      const was = new Map<string, string>(rows.map((r) => [r.key as string, r.value as string]));
      const after = (k: string): string | null => {
        const s = set.find(([x]) => x === k);
        return s ? (s[1] as string) : remove.includes(k) ? null : was.get(k) ?? null;
      };
      const before = (k: string) => was.get(k) ?? null;
      const isLive = (get: (k: string) => string | null) => get("seen-storefront") !== null && !pausedIn(get("seen-maintenance"));
      /* the closed "ready" mark belongs to the design's first save only (Designer.tsx sends it when its own copy has no
         design yet). A designer whose copy is behind (another device finished the setup since, and may have opened the
         store) sends it with a design the server already has: never kept then, whatever happens to the design, so an
         open store is never closed by it. Dropped, and answered "stale" with the server's copy for the browser to take
         back (the same copy as sent: taken without a word). */
      const sentPause = set.findIndex(([k]) => k === "seen-maintenance");
      if (sentPause >= 0 && before("seen-storefront") !== null && readyIn(set[sentPause][1] as string)) {
        set.splice(sentPause, 1);
        delete rewritten["seen-maintenance"];
        const cur = before("seen-maintenance");
        stale["seen-maintenance"] = { value: cur, v: cur === null ? "" : valueVersion(cur) };
      }
      /* the design's first save (the setup's last step) leaves the store closed, "ready", until he opens it himself
         (owner, 15 Dec 2026), unless Diwan's switch setup_auto_open is on: kept closed whatever the page sent. The pages
         send it closed with that save (Designer.tsx); a page that sent it open gets the closed value back in "rewritten".
         It is still checked below as a store going live, so a store that can't sell yet keeps its first design back, as
         before. */
      const firstSave = before("seen-storefront") === null && after("seen-storefront") !== null;
      /* through this save's connection, never a second one while it is held (r3 PR #47) */
      const autoOpen = firstSave && (await readSetting("setup_auto_open", client)).on;
      if (firstSave && !autoOpen && !pausedIn(after("seen-maintenance"))) {
        const closed = maintenanceText({ on: true, ready: true, message: { en: "", ar: "" } });
        const i = set.findIndex(([k]) => k === "seen-maintenance");
        if (i >= 0) set[i][1] = closed;
        else set.push(["seen-maintenance", closed]);
        const j = remove.indexOf("seen-maintenance");
        if (j >= 0) remove.splice(j, 1);
        rewritten["seen-maintenance"] = closed;
      }
      /* With the switch on, the first save opens the store: a "ready" close sent with it (a page whose copy of the switch
         was stale, or could not be read, sends one) is dropped and the store saved open, the open value going back in
         "rewritten" so the page takes it. A store he paused himself (no "ready" mark) stays paused. */
      if (autoOpen) {
        const i = set.findIndex(([k]) => k === "seen-maintenance");
        if (i >= 0 && readyIn(set[i][1] as string)) {
          const m = parsed(set[i][1] as string) as { message?: { en?: unknown; ar?: unknown } } | null;
          const text = (x: unknown) => (typeof x === "string" ? x : "");
          const open = maintenanceText({ on: false, message: { en: text(m?.message?.en), ar: text(m?.message?.ar) } });
          set[i][1] = open;
          rewritten["seen-maintenance"] = open;
        }
      }
      const afterSetup = setupIn(after("seen-setup"));
      const beforeSetup = setupIn(before("seen-setup"));
      /* an approval from before approvals kept their courier is tied to the courier saved until now (or to none when he
         had no own courier saved), so a setup changing to another courier is checked as needing a new proof */
      courierBefore = ownCourierPhone(before("seen-setup"));
      if (set.some(([k]) => k === "seen-setup")) await pinLegacyApprovals(client, a.id, courierBefore);
      /* until Diwan approved a proof for the courier a setup names, that courier does not deliver (safeOrder readyToSell) */
      const approvals = await courierApprovals(client, a.id);
      /* and the shipping step with his own courier is finished only with a proof sent for it, waiting or approved (owner
         decision 2026-12-04: safeOrder readyToSell `courierProof`): it stops a store going live the first time, never
         one already live (see `opening` and the live check below) */
      const checks = await proofChecks(client, a.id);
      const sellFor = (st: typeof afterSetup) => {
        const phone = st?.shipping?.mode === "own" ? st.shipping.phone : null;
        return { ...platform, courierApproved: approvedFor(approvals, phone), courierProof: proofSent(checks, phone) };
      };
      const now = readyToSell(afterSetup, sellFor(afterSetup));
      const then = readyToSell(beforeSetup, sellFor(beforeSetup));
      /* a store that was live and is paused opens again by the rule that keeps a live store selling (safeOrder
         liveMissing: setup steps left don't stop it; a way to get orders always counts, nothing delivers by default);
         only going live the first time needs
         every setup step (testing S-1) */
      const opening = before("seen-storefront") !== null ? liveMissing(now.missing) : now.missing;
      let hold: string[] = [];
      /* a live store's save is held only for what keeps it selling (a way to pay, a way to get orders): setup steps don't
         stop a live store, so a store that saved his own courier before a proof was asked (or puts it back with an Undo)
         still saves; its pages ask him for the proof instead */
      const newlyMissing = now.missing.filter((m) => m !== "setup" && !then.missing.includes(m));
      if ((isLive(after) || firstSave) && !isLive(before) && opening.length) hold = ["seen-storefront", "seen-maintenance"];
      else if (isLive(after) && isLive(before) && newlyMissing.length) hold = ["seen-setup"];
      hold = hold.filter((k) => set.some(([s]) => s === k) || remove.includes(k));
      if (hold.length) {
        const missing = hold.includes("seen-setup") ? newlyMissing : opening;
        /* exactly what is missing for this store (components/sellWhy.ts): the setup steps left, and for delivery whether
           it is the choice or his own courier's proof (none sent, waiting for review, not accepted, for another courier) */
        const proofs = missing.includes("delivery") && afterSetup?.shipping?.mode === "own" ? checks : undefined;
        const why: SellWhy = { ...sellWhy(afterSetup, sellFor(afterSetup), missing, proofs), ...(hold.includes("seen-setup") ? { live: true } : {}) };
        for (const k of hold) {
          const i = set.findIndex(([s]) => s === k);
          if (i >= 0) set.splice(i, 1);
          const j = remove.indexOf(k);
          if (j >= 0) remove.splice(j, 1);
          delete rewritten[k];
          refused[k] = { result: "not-ready", missing, why, value: was.get(k) ?? null };
        }
        /* nothing else in it (a list sent back "stale" is something: it is answered as usual, for the browser to merge) */
        if (!set.length && !remove.length && !Object.keys(stale).length) {
          await client.query("ROLLBACK");
          /* once this connection is given back (below): handOver reads through the pool (r3 PR #47) */
          handOverAfter = true;
          return answer({ result: "not-ready", missing, why, refused }, 409);
        }
      }
      /* an approval given while a proof had no courier phone is for the courier this kept setup saves (not when it was
         held back above) */
      if (set.some(([k]) => k === "seen-setup")) await pinNextApprovals(client, a.id, ownCourierPhone(after("seen-setup")));
    }
    /* his info pages: formatted text cleaned again here, and a part of the editor Diwan switched off can't be added
       (server/infoPages.ts), against the pages as stored now, read and held in this transaction (a save of the pages
       running at the same time can't make this one put back an older copy); the browser gets back what was kept */
    if (pagesEntry && pagesSwitches && set.includes(pagesEntry)) {
      const kept = await enforcePagesSave(client, pagesEntry[1] as string, pagesSwitches, a.id);
      if (kept !== null) {
        if (kept.length > MAX_VALUE) {
          await client.query("ROLLBACK");
          return answer({ result: "too-big", key: "seen-pages" }, 413);
        }
        pagesEntry[1] = kept;
        rewritten["seen-pages"] = kept;
      }
    }
    /* a background video his plan doesn't have (server/plans.ts), against the design as stored now */
    if (designSave && set.includes(designSave) && (designSave[1] as string).includes('"video"')) {
      if (!planHas(await planOf(a.id, client), "backgroundVideo")) {
        const kept = backgroundVideoOff(await storedValue(client, a.id, "seen-storefront"), designSave[1] as string);
        if (kept !== null) {
          designSave[1] = kept;
          rewritten["seen-storefront"] = kept;
          planHeld.backgroundVideo = true;
        }
      }
    }
    if (online.length) {
      /* his plan now, through this save's connection, under the store's lock: two saves at the limit go one after the
         other, and the second counts what the first kept */
      const plan = await planOf(a.id, client);
      for (const entry of online) {
        if (Object.hasOwn(stale, entry[0])) continue;
        /* a product with two sizes of the same name ("M" and "m") is not kept: one of them would lose its stock. The page
           says it was not saved (the product form refuses it before it is sent) */
        if (entry[0] === "seen-products" && (await sizesNamedTwice(client, a.id, entry[1] as string))) {
          await client.query("ROLLBACK");
          return answer({ result: "invalid", why: "size-twice" }, 400);
        }
        /* the product Alerts switched off in Diwan: each product keeps the alert values the server has */
        const sent = entry[1];
        if (entry[0] === "seen-products") {
          const held = productsWithin(await storedValue(client, a.id, "seen-products"), entry[1] as string, plan.limits.products);
          if (held) {
            entry[1] = held.value;
            planHeld.products = held.held;
            planHeld.limit = plan.limits.products;
          }
        } else if (entry[0] === "seen-coupons" && !planHas(plan, "nextOrder")) {
          const off = nextCouponsOff(await storedValue(client, a.id, "seen-coupons"), entry[1] as string);
          if (off !== null) {
            entry[1] = off;
            planHeld.nextOrder = true;
          }
        }
        if (entry[0] === "seen-products") entry[1] = await keepAlertsWhenOff(client, a.id, entry[1] as string);
        /* product colours cleaned and the totals made from them; Diwan's switch off: the colours the server has stay */
        if (entry[0] === "seen-products") entry[1] = await keepProductColours(client, a.id, entry[1] as string);
        /* a set number above 999 pieces is kept as unlimited (only for products not already saved that way) */
        if (entry[0] === "seen-products") entry[1] = await bigStockUnlimited(client, a.id, entry[1] as string);
        const kept = await mergeOnlineSales(client, a.id, entry[0] as OnlineKey, entry[1] as string);
        if (kept !== sent) {
          entry[1] = kept;
          rewritten[entry[0]] = kept;
        }
      }
    }
    /* the invoice's watermark and stamp switched off in Diwan: the store keeps the ones the server has */
    const invoiceEntry = set.find(([k]) => k === INVOICE_KEY);
    if (invoiceEntry) {
      const kept = await keepInvoiceMarksWhenOff(client, a.id, invoiceEntry[1] as string);
      if (kept !== invoiceEntry[1]) {
        invoiceEntry[1] = kept;
        rewritten[INVOICE_KEY] = kept;
      }
    }
    /* a new order of his whose number a store order already has gets the next free one: the kept list comes back in
       "rewritten" (the Orders page shows it again), and the last number given is raised with it */
    const ordersEntry = set.find(([k]) => k === "seen-orders");
    if (ordersEntry) {
      const moved = await renumberHandOrders(client, a.id, ordersEntry[1] as string);
      if (moved) {
        ordersEntry[1] = moved.value;
        rewritten["seen-orders"] = moved.value;
        if (numberEntry) {
          const raised = String(Math.max(lastOrderNumber(numberEntry[1]), moved.last));
          if (raised !== numberEntry[1]) {
            numberEntry[1] = raised;
            rewritten[ORDER_NUMBER_KEY] = raised;
          }
        } else {
          /* not sent with this save: kept on the server all the same, so the next store order goes on after it */
          numberEntry = [ORDER_NUMBER_KEY, String(moved.last)];
          set.push(numberEntry);
        }
      }
    }
    if (numberEntry) {
      const { rows } = await client.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = $2 FOR UPDATE`, [a.id, ORDER_NUMBER_KEY]);
      const stored = rows[0] ? lastOrderNumber(rows[0].value) : 0;
      const kept = Math.max(stored, lastOrderNumber(numberEntry[1]));
      if (kept > 0 && String(kept) !== numberEntry[1]) {
        numberEntry[1] = String(kept);
        rewritten[ORDER_NUMBER_KEY] = String(kept);
      }
    }
    if (productIdEntry) {
      const stored = lastOrderNumber(await storedValue(client, a.id, PRODUCT_LAST_ID));
      if (stored > lastOrderNumber(productIdEntry[1])) {
        productIdEntry[1] = String(stored);
        rewritten[PRODUCT_LAST_ID] = String(stored);
      }
    }
    /* the reports' history (server/reportData.ts): the status changes of his own orders and the stock changes of his
       products in this save, against what the server has now, kept only with the save */
    await noteMerchantSave(client, a.id, set);
    /* pictures this save names that the server cleared meanwhile: kept, and said (server/media.ts mediaGone) */
    gone = await mediaGone(client, a.id, set.map(([k, v]) => [k, v as string]));
    if (remove.length) await client.query(`DELETE FROM store_data WHERE account_id = $1 AND key = ANY($2::text[])`, [a.id, remove]);
    if (set.length) {
      /* every key in one statement (a save can hold up to 500), so the locks above are held for one round trip, not one
         per key. The keys are unique (they come from an object). */
      await client.query(
        /* stored encrypted (server/crypto.ts); plain_len keeps the size limit about what the merchant saved */
        `INSERT INTO store_data (account_id, key, value, plain_len)
         SELECT $1, t.k, t.v, t.n FROM unnest($2::text[], $3::text[], $4::int[]) AS t(k, v, n)
         ON CONFLICT (account_id, key) DO UPDATE SET value = EXCLUDED.value, plain_len = EXCLUDED.plain_len, updated_at = now()`,
        [a.id, set.map(([k]) => k), set.map(([, v]) => seal(v as string)), set.map(([, v]) => (v as string).length)],
      );
    }
    const { rows } = await client.query(`SELECT COALESCE(SUM(length(key) + COALESCE(plain_len, length(value))), 0)::bigint AS total FROM store_data WHERE account_id = $1`, [a.id]);
    if (Number(rows[0].total) > MAX_TOTAL) {
      await client.query("ROLLBACK");
      return answer({ result: "too-big" }, 413);
    }
    /* the files these pages keep are in use from now: a mark the sweep made earlier (a photo sent before its product was
       saved, or removed and brought back by Undo) no longer counts toward clearing them */
    await keepMediaInUse(client, a.id, set.map(([, v]) => v as string));
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
    if (handOverAfter) await handOver();
  }
  let lostLink: string | null = null;
  if ([...set.map(([k]) => k), ...(remove as string[])].some((k) => SHOP_KEYS.has(k))) {
    /* saved already: a problem here only leaves Diwan's numbers behind until the next save */
    /* read again as saved now, under the account's save lock (the one the save above takes), never from this save's own
       values: a slower sync of an older save then can't write its older link, pause or published state over a newer
       save's, as each one reads the newest saved values and they write one after the other (syncShopLocked) */
    try {
      /* the link was taken by another store in the same second (server/shops.ts dropSetupSlug): the setup kept without
         it goes back in "rewritten" (and its version), so his pages stop showing the lost link now, not after a reload,
         and "refused" says why, in the words of a link refused before the save */
      const dropped = await syncShopLocked(a.id, { log: true });
      if (dropped !== null) {
        rewritten["seen-setup"] = dropped;
        lostLink = dropped;
        refused["seen-setup"] = { result: "slug-taken" };
        /* a setup not kept as "stale" came with the copy that still named the lost link: the one in "rewritten" counts */
        delete stale["seen-setup"];
      }
    } catch (e) {
      console.error("[shops] sync", a.id, e);
    }
  }
  touchShop(a.id);
  /* a live store that never saved its pages keeps the legal pages' text as it is now (server/legalPages.ts): on the
     save that opens it, or the first save of a store live from before. Saved already: a problem here is tried again. */
  if (!set.some(([k]) => k === "seen-pages")) {
    const pool = await db();
    const { rows } = await pool.query(`SELECT key FROM store_data WHERE account_id = $1 AND key = ANY($2::text[])`, [a.id, ["seen-storefront", "seen-pages"]]);
    if (rows.some((r) => r.key === "seen-storefront") && !rows.some((r) => r.key === "seen-pages"))
      await keepLegalPages(pool, a.id).catch((e) => console.error("[pages] keeping legal pages", a.id, e));
  }
  /* his delivery choice with his own courier, kept or held back: the proofs still waiting are for that courier now */
  await handOver();
  /* a picture the pages no longer use doesn't stay public for long */
  sweepSoon(await db(), a.id);
  /* the new version of each list saved, for the browser's next save of it */
  const versions: Record<string, string> = {};
  for (const [k, v] of set) if (VERSIONED(k)) versions[k] = valueVersion(v as string);
  if (lostLink !== null) versions["seen-setup"] = valueVersion(lostLink);
  return answer({
    result: "ok",
    ...(Object.keys(rewritten).length ? { rewritten } : {}),
    ...(Object.keys(versions).length ? { versions } : {}),
    ...(Object.keys(stale).length ? { stale } : {}),
    ...(Object.keys(refused).length ? { refused } : {}),
    ...(Object.keys(planHeld).length ? { planHeld } : {}),
    ...(Object.keys(gone).length ? { gone } : {}),
  });
}
