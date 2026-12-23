import type { NextRequest } from "next/server";
import { answer, CLIENT_HEADER, currentAccount, guarded, otherAccount, readJsonOr, sameOrigin, signedOut, startRunning, tooManyFor, unreadable } from "@/server/auth";
import { db } from "@/server/db";
import { touchShop } from "@/server/shops";
import { savedForPages } from "@/server/store/read";
import { VERSIONED } from "@/server/store/rules/lists";
import { okKey, saveStore } from "@/server/store/save";
import { onlineRev } from "@/server/storeOrders";
import { valueVersion } from "@/server/storeVersion";

export const dynamic = "force-dynamic";

/* The rules of a save, in their order: server/store/save.ts.

   Everything a merchant's store saves (setup, design, themes, products, orders, settings...) is kept on the server under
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

const MAX_BODY = 8_000_000;
/* one account's saves running at the same time, at most (PUT) */
const SAVES_AT_ONCE = 2;

/** All of the account's saved data, as { key: value }, or only the keys asked for (?keys=a,b). "rev": the newest store
    order the saved products and coupons include, read in the same query so it always matches them. "versions":
    of the lists and of VERSION_KEYS (components/listMerge.ts), which the browser names when it saves them: that is what
    keeps a change it left waiting from going over a newer one of another device (PUT "base"). "times": when each key was
    last changed here; no page decides anything by it. */
export const GET = guarded(async (req: NextRequest) => {
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
  /* a tab still on the account signed in before must not take this one's data */
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  /* a count of its own: another page's many calls never keep a merchant from loading his store */
  if (tooManyFor(`store-read:${a.id}`, 600, 10)) return answer({ result: "slow-down" }, 429);
  touchShop(a.id);
  const only = (req.nextUrl.searchParams.get("keys") ?? "").split(",").filter((k) => k && okKey(k)).slice(0, 20);
  const pool = await db();
  const saved = await savedForPages(pool, a.id, only);
  const data: Record<string, string> = {};
  /* the version of each list, which the browser names when it saves it (see PUT "base") */
  const versions: Record<string, string> = {};
  const times: Record<string, number> = {};
  for (const r of saved.rows) {
    data[r.key] = r.value;
    if (VERSIONED(r.key)) versions[r.key] = valueVersion(r.value);
    times[r.key] = r.at;
  }
  const rev = saved.rev ?? (await onlineRev(pool, a.id));
  return answer({ result: "ok", data, rev, versions, times });
});

/** Saves changes: { set: { key: value }, remove: [key] }. Answers { result: "ok", rewritten?: { key: value } } */
export const PUT = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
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
    const read = await readJsonOr(req, MAX_BODY);
    if (!("body" in read)) return unreadable(read.why);
    /* (a tab from before that header names no version at all: server/store/rules/lists.ts) */
    const r = await saveStore(a, read.body, req.headers.get(CLIENT_HEADER) !== null);
    return answer(r.body, r.status);
  } finally {
    done();
  }
});
