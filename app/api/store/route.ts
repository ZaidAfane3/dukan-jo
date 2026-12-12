import type { NextRequest } from "next/server";
import { answer, currentAccount, guarded, readJson, sameOrigin, tooManyFor } from "@/server/auth";
import { reservedForNew } from "@/components/safe";
import { cleanSetup } from "@/components/safeAccount";
import { seal } from "@/server/crypto";
import { db } from "@/server/db";
import { movePicturesOut } from "@/server/media";
import { SHOP_KEYS, slugTaken, syncShop, touchShop } from "@/server/shops";
import { mergeOnlineSales, ONLINE_KEYS, onlineRev, shopLock, type OnlineKey } from "@/server/storeOrders";

export const dynamic = "force-dynamic";

/* Everything a merchant's store saves (setup, design, themes, products, orders, settings...) is kept on the server under
   their account, key by key, as the pages write it to the browser (see components/serverSync.ts). Only the signed-in
   account's own rows are ever read or written. The pages already clean every value they read back (safeAccount.ts and
   the other clean* functions), so a bad value can't break them.

   After a save that touches the setup, products, orders, design or pause, the shop's row for Diwan (server/shops.ts) is
   worked out again. Refused saves: 423 "suspended" (Dukkan suspended the store), 409 "slug-taken" (the setup's store
   link belongs to another shop). A refused save changes nothing.

   Pictures: a key that can hold pictures (components/mediaRules.ts PICTURE_KEYS) and still carries picture data (a page
   from before, or a picture the browser could not send on its own) has each picture kept as a file first
   (server/media.ts) and replaced by its address. The answer then gives those keys as saved ("rewritten"), so the browser
   keeps the smaller copy too. The size limits below are checked after that, so they only count the merchant's words and
   numbers. Too big after that: 413 "too-big" with the key, and nothing is written.

   Store orders: customers' orders on the public store take stock out of the saved products (and count coupon uses)
   on the server, and count them as online sales on each product and coupon (server/storeOrders.ts). A save of the
   products or coupons carries the counts of the copy it was made from, so the orders that copy has not seen are taken
   again from it before it is kept (mergeOnlineSales): a save from an older copy (another tab, a page left open) can't
   put back stock that was sold. The kept value comes back in "rewritten", so the browser keeps it too. GET answers
   "rev", the newest store order, so the browser knows when to fetch the products again (serverSync.ts). */

const MAX_KEY = 200;
const MAX_VALUE = 3_000_000;
const MAX_BODY = 8_000_000;
/* about four times what a browser's localStorage holds */
const MAX_TOTAL = 20_000_000;

/* the keys the browser shares between accounts are never stored per account */
const okKey = (k: string) => k.length > 0 && k.length <= MAX_KEY && !k.startsWith("dukkan-") && !k.startsWith("saad-") && !k.startsWith("acct:");

/** All of the account's saved data, as { key: value }, or only the keys asked for (?keys=a,b). "rev": the newest store
    order the saved products and coupons include, read in the same query so it always matches them. "times": when each
    key was last changed here, so a browser's change the server never confirmed is kept only when it is newer
    (components/serverSync.ts keepUnsent). */
export const GET = guarded(async (req: NextRequest) => {
  const a = await currentAccount(req);
  if (!a) return answer({ result: "none" }, 401);
  touchShop(a.id);
  const only = (req.nextUrl.searchParams.get("keys") ?? "").split(",").filter((k) => k && okKey(k)).slice(0, 20);
  const pool = await db();
  const { rows } = await pool.query(
    `SELECT key, value, (EXTRACT(EPOCH FROM updated_at) * 1000)::float8 AS t, (SELECT COALESCE(MAX(id), 0) FROM store_orders WHERE account_id = $1) AS rev
       FROM store_data WHERE account_id = $1${only.length ? " AND key = ANY($2::text[])" : ""}`,
    only.length ? [a.id, only] : [a.id],
  );
  const data: Record<string, string> = {};
  const times: Record<string, number> = {};
  for (const r of rows) {
    data[r.key] = r.value;
    times[r.key] = Math.round(Number(r.t));
  }
  const rev = rows.length ? Number(rows[0].rev) : await onlineRev(pool, a.id);
  return answer({ result: "ok", data, rev, times });
});

/** Saves changes: { set: { key: value }, remove: [key] }. Answers { result: "ok", rewritten?: { key: value } } */
export const PUT = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  const a = await currentAccount(req);
  if (!a) return answer({ result: "none" }, 401);
  if (a.suspended) return answer({ result: "suspended" }, 423);
  /* the heaviest write (up to 8 MB): the pages save at most every few seconds */
  if (tooManyFor(`store-save:${a.id}`, 120, 10)) return answer({ result: "slow-down" }, 429);
  const body = await readJson(req, MAX_BODY);
  if (!body) return answer({ result: "too-big" }, 413);
  const set = body.set && typeof body.set === "object" && !Array.isArray(body.set) ? Object.entries(body.set as Record<string, unknown>) : [];
  const remove = Array.isArray(body.remove) ? body.remove : [];
  if (set.length + remove.length > 500) return answer({ result: "invalid" }, 400);
  for (const [k, v] of set) if (!okKey(k) || typeof v !== "string") return answer({ result: "invalid" }, 400);
  for (const k of remove) if (typeof k !== "string" || !okKey(k)) return answer({ result: "invalid" }, 400);
  const online = set.filter(([k]) => (ONLINE_KEYS as readonly string[]).includes(k));

  /* pictures still inside the data become files, before anything is measured */
  const rewritten: Record<string, string> = {};
  for (const entry of set) {
    const next = await movePicturesOut(await db(), a.id, entry[0], entry[1] as string);
    if (next !== null) {
      entry[1] = next;
      rewritten[entry[0]] = next;
    }
  }
  const tooLong = set.find(([, v]) => (v as string).length > MAX_VALUE);
  if (tooLong) return answer({ result: "too-big", key: tooLong[0] }, 413);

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
    /* a name reserved later (safe.ts RESERVED_FOR_NEW) stays with a store that already had it, but can't be newly chosen */
    if (slug && reservedForNew(slug)) {
      const cur = await (await db()).query(`SELECT slug FROM shops WHERE account_id = $1`, [a.id]);
      if ((cur.rows[0]?.slug as string | null | undefined)?.toLowerCase() !== slug.toLowerCase()) return answer({ result: "slug-reserved" }, 409);
    }
  }

  const client = await (await db()).connect();
  try {
    await client.query("BEGIN");
    /* a save of the products or coupons waits for an order being placed on the store, and takes again what the store
       sold online that the browser's copy has not seen */
    if (online.length) {
      await shopLock(client, a.id);
      for (const entry of online) {
        const kept = await mergeOnlineSales(client, a.id, entry[0] as OnlineKey, entry[1] as string);
        if (kept !== entry[1]) {
          entry[1] = kept;
          rewritten[entry[0]] = kept;
        }
      }
    }
    if (remove.length) await client.query(`DELETE FROM store_data WHERE account_id = $1 AND key = ANY($2::text[])`, [a.id, remove]);
    for (const [k, v] of set) {
      await client.query(
        /* stored encrypted (server/crypto.ts); plain_len keeps the size limit about what the merchant saved */
        `INSERT INTO store_data (account_id, key, value, plain_len) VALUES ($1, $2, $3, $4)
         ON CONFLICT (account_id, key) DO UPDATE SET value = EXCLUDED.value, plain_len = EXCLUDED.plain_len, updated_at = now()`,
        [a.id, k, seal(v as string), (v as string).length],
      );
    }
    const { rows } = await client.query(`SELECT COALESCE(SUM(length(key) + COALESCE(plain_len, length(value))), 0)::bigint AS total FROM store_data WHERE account_id = $1`, [a.id]);
    if (Number(rows[0].total) > MAX_TOTAL) {
      await client.query("ROLLBACK");
      return answer({ result: "too-big" }, 413);
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
  if ([...set.map(([k]) => k), ...(remove as string[])].some((k) => SHOP_KEYS.has(k))) {
    /* saved already: a problem here only leaves Diwan's numbers behind until the next save */
    await syncShop(a.id).catch((e) => console.error("[shops] sync", a.id, e));
  }
  touchShop(a.id);
  return answer(Object.keys(rewritten).length ? { result: "ok", rewritten } : { result: "ok" });
});
