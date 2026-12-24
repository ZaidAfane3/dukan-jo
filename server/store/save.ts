import { browserOnlyKey } from "@/components/browserKeys";
import { usesMoved } from "@/components/discounts";
import { ORDER_NUMBER_KEY } from "@/components/orderNumbers";
import { PRODUCT_LAST_ID } from "@/components/productIds";
import { cleanOrder, parseList } from "@/components/records";
import { KIND_KEYS, SERVER_KEYS } from "@/components/store/kinds";
import { db } from "@/server/db";
import { keepMediaInUse, mediaGone, sweepSoon } from "@/server/media";
import { planOf } from "@/server/plans";
import { noteMerchantSave } from "@/server/reportData";
import { readSetting } from "@/server/settings";
import { SHOP_KEYS, syncShopLocked, touchShop } from "@/server/shops";
import { ONLINE_KEYS, sellPlatform, shopLock } from "@/server/storeOrders";
import { valueVersion } from "@/server/storeVersion";
import { MAX_VALUE, tooBig, touchedKeys, type Entry, type Outcome, type Refusal, type Save } from "./rules/context";
import { backgroundVideoRule, lightDesignRule } from "./rules/design";
import { askedOf, basesOf, staleRule, unseenOf, unseenRule, VERSIONED } from "./rules/lists";
import { LIVE_KEYS, liveRule } from "./rules/live";
import { ordersRule } from "./rules/orders";
import { legalPagesRule, pagesRule } from "./rules/pages";
import { picturesRule } from "./rules/pictures";
import { productIdRule, productsRule } from "./rules/products";
import { reportFilesRule } from "./rules/reports";
import { handOver, storeLinkRule } from "./rules/setup";
import { themesRule } from "./rules/themes";
import { countUses } from "./uses";
import { bumpRev, putValues, removeValues, savedSize, savedValue, saveLock } from "./values";

/* A MERCHANT'S SAVE (PUT /api/store, which checks who is asking first): its rules, one file a kind in rules/, in the one
   order they run in. What each rule may count on is where it stands here: before the transaction (only what can't be
   changed by another save meanwhile), or inside it, under the store-order lock (71002) and then the save lock (71004),
   reading what is stored through the save's own connection. */

const MAX_KEY = 200;
/* about four times what a browser's localStorage holds */
export const MAX_TOTAL = 20_000_000;

/** The keys the browser shares between accounts are never stored per account. A key is a short name the pages choose: no
    character that can't be seen or stored (a null character), and never the mark of a sealed value (server/crypto.ts:
    db.ts would open it on the way out). */
export const okKey = (k: string) =>
  k.length > 0 && k.length <= MAX_KEY && !/[\u0000-\u001f\u007f]/.test(k) && !k.startsWith("e1:") && !browserOnlyKey(k) && !k.startsWith("acct:");

/* the rows a store order locks (server/storeOrders.ts placeStoreOrder, under the store-order lock): a save writing one
   of them takes that lock first */
const ORDER_ROW_KEYS = ["seen-setup", "seen-products", "seen-orders", ORDER_NUMBER_KEY];

const bad: Refusal = { status: 400, body: { result: "invalid" } };

/** Saves { set: { key: value }, remove: [key], base: { key: version } } for this store. `namesVersions`: the page names the
    versions it knows (its CLIENT_HEADER), so a list with none is one it never saw. */
export async function saveStore(a: { id: string }, body: Record<string, unknown>, namesVersions: boolean): Promise<Outcome> {
  const sentSet = body.set && typeof body.set === "object" && !Array.isArray(body.set) ? Object.entries(body.set as Record<string, unknown>) : [];
  const sentRemove: unknown[] = Array.isArray(body.remove) ? body.remove : [];
  if (sentSet.length + sentRemove.length > 500) return bad;
  for (const [k, v] of sentSet) if (!okKey(k) || typeof v !== "string") return bad;
  for (const k of sentRemove) if (typeof k !== "string" || !okKey(k)) return bad;
  /* the kinds that go one change at a time have that one way in (server/store/change.ts), and the server gives its own numbers */
  if ([...sentSet.map(([k]) => k), ...(sentRemove as string[])].some((k) => KIND_KEYS.includes(k) || SERVER_KEYS.includes(k))) return bad;
  const set = sentSet as Entry[];
  const remove = sentRemove as string[];
  await reportFilesRule({ a, set });
  const base = basesOf(body.base);
  /* neither the last order number nor the last product id is ever removed: the next one would be one already given */
  for (let i = remove.length - 1; i >= 0; i--) if (remove[i] === ORDER_NUMBER_KEY || remove[i] === PRODUCT_LAST_ID) remove.splice(i, 1);
  const s: Save = { a, set, remove, sent: new Map(set.map((e) => [e[0], e])), base, unseen: unseenOf(set, base, namesVersions), rewritten: {}, refused: {}, stale: {}, planHeld: {} };
  const online = set.filter(([k]) => (ONLINE_KEYS as readonly string[]).includes(k));

  await themesRule(s);
  lightDesignRule(s);
  const touchesLive = touchedKeys(s).some((k) => LIVE_KEYS.includes(k));
  /* what Bastah has on; whether Diwan approved his own courier's proof is asked under the save lock below, for each
     setup checked (an approval is for one courier: server/courierProof.ts) */
  const platform = touchesLive ? await sellPlatform() : null;
  const link = await storeLinkRule(s);
  if (link) return link;
  await picturesRule(s);
  /* his info pages: checked inside the save's transaction (below), against the pages as stored then */
  const pagesSwitches = s.sent.has("seen-pages") ? await readSetting("info_pages") : null;
  const tooLong = set.find(([, v]) => v.length > MAX_VALUE);
  if (tooLong) return tooBig(tooLong[0]);

  let gone: Record<string, string[]> = {};
  let no: Refusal | null;
  const client = await (await db()).connect();
  try {
    await client.query("BEGIN");
    const asked = askedOf(s);
    /* a save of the products waits for an order being placed on the store, and takes again what the store
       sold online that the browser's copy has not seen. Any save that locks or writes a row a store order locks too
       (the lists read FOR UPDATE below, the setup, design and pause, or one of the order's own keys) takes the same lock
       first, before any row: a store order takes it and then those rows, so the two can never each hold what the other
       waits for (a deadlock that would fail one of them) */
    if (online.length || s.sent.has("seen-orders") || s.sent.has(ORDER_NUMBER_KEY) || s.sent.has(PRODUCT_LAST_ID) || asked.length || s.unseen.length || touchesLive || touchedKeys(s).some((k) => ORDER_ROW_KEYS.includes(k))) await shopLock(client, a.id);
    /* one save of the account's lists, or of what decides whether the store is live (setup, design, pause), at a time:
       a lock that exists before any row does, so a second device that also had no copy on the server ("") waits for
       the first and then finds its row, and gets "stale" to merge with it, instead of writing over it (a row lock alone
       can't hold a row that isn't there yet); and a store's readiness is checked against what the save before kept.
       Always taken after the store-order lock above (71002, then 71004), never the other way round. */
    if (asked.length || s.unseen.length || touchesLive) await saveLock(client, a.id);
    const inside = async (): Promise<Refusal | null> => {
      if (asked.length) await staleRule(s, client, asked);
      let why = s.unseen.length ? await unseenRule(s, client) : null;
      if (!why && platform) why = await liveRule(s, client, platform);
      if (!why) why = await pagesRule(s, client, pagesSwitches);
      if (why) return why;
      await backgroundVideoRule(s, client);
      if (online.length) {
        /* his plan now, through this save's connection, under the store's lock: two saves at the limit go one after the
           other, and the second counts what the first kept */
        const plan = await planOf(a.id, client);
        for (const entry of online) {
          if (Object.hasOwn(s.stale, entry[0])) continue;
          why = await productsRule(s, client, entry, plan);
          if (why) return why;
        }
      }
      await ordersRule(s, client);
      /* the uses his own orders count (his store preview's), as they are kept: one that is not kept counts none */
      const orders = set.find(([k]) => k === "seen-orders");
      if (orders) await countUses(client, a.id, usesMoved(parseList(await savedValue(client, a.id, orders[0], "hold"), cleanOrder), parseList(orders[1], cleanOrder)));
      await productIdRule(s, client);
      /* the reports' history (server/reportData.ts): the status changes of his own orders and the stock changes of his
         products in this save, against what the server has now, kept only with the save */
      await noteMerchantSave(client, a.id, set);
      /* pictures this save names that the server cleared meanwhile: kept, and said (server/media.ts mediaGone) */
      gone = await mediaGone(client, a.id, set);
      await removeValues(client, a.id, remove);
      await putValues(client, a.id, set);
      if ((await savedSize(client, a.id)) > MAX_TOTAL) return { status: 413, body: { result: "too-big" } };
      /* the files these pages keep are in use from now: a mark the sweep made earlier (a photo sent before its product was
         saved, or removed and brought back by Undo) no longer counts toward clearing them */
      await keepMediaInUse(client, a.id, set.map(([, v]) => v));
      await bumpRev(client, a.id);
      return null;
    };
    no = await inside();
    await client.query(no ? "ROLLBACK" : "COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
  if (no) {
    /* once the save's connection is given back: it reads through the pool (r3 PR #47) */
    if (no.handOver) await handOver(s);
    return no;
  }

  const { rewritten, refused, stale, planHeld } = s;
  let lostLink: string | null = null;
  if (touchedKeys(s).some((k) => SHOP_KEYS.has(k))) {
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
  await legalPagesRule(s);
  /* his delivery choice with his own courier, kept or held back: the proofs still waiting are for that courier now */
  await handOver(s);
  /* a picture the pages no longer use doesn't stay public for long */
  sweepSoon(await db(), a.id);
  /* the new version of each list saved, for the browser's next save of it */
  const versions: Record<string, string> = {};
  for (const [k, v] of set) if (VERSIONED(k)) versions[k] = valueVersion(v);
  if (lostLink !== null) versions["seen-setup"] = valueVersion(lostLink);
  return {
    status: 200,
    body: {
      result: "ok",
      ...(Object.keys(rewritten).length ? { rewritten } : {}),
      ...(Object.keys(versions).length ? { versions } : {}),
      ...(Object.keys(stale).length ? { stale } : {}),
      ...(Object.keys(refused).length ? { refused } : {}),
      ...(Object.keys(planHeld).length ? { planHeld } : {}),
      ...(Object.keys(gone).length ? { gone } : {}),
    },
  };
}
