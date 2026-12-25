import type { Pool } from "pg";
import { isObj } from "@/components/isObj";
import { discountWords } from "@/components/discountsContent";
import { langOr, type AppLang } from "@/components/langs";
import { cleanCoupon, type Coupon } from "@/components/records";
import { roundFils } from "@/components/moneyText";
import { rowsOf } from "@/components/store/kinds";
import { parsed } from "../rowValues";
import { storeLangOf } from "../storeEnglish";
import { savedOfAll } from "./read";
import { addValue, bumpRev, changeValue, putValue, savedValues, saveLock, shopLock } from "./values";

/* The free delivery offer of the old Free delivery page ("seen-freedelivery" { on, min }), moved once into the store's
   discounts, where every free delivery offer is now. The pages and the checkout read only the discounts, so a store that
   never opened its offer on the Discounts page (which moved it: `moved`) would have lost it.

   In the background once the database is ready (server/db.ts), on one server at a time, and marked done in start_seeds
   once every store went through. A store that is moved is marked `moved`, so running it again adds nothing. */
const DONE = "free-delivery-moved-1";
const LOCK = 71022;
const OLD = "seen-freedelivery";
const LIST = "seen-coupons";
const ID = "free-delivery";

/** The old offer as the discount it is, or null when there is none left to move. `lang`: of the name customers see */
export function offerOf(saved: unknown, lang: AppLang = "ar"): Coupon | null {
  if (!isObj(saved) || saved.moved === true || typeof saved.on !== "boolean") return null;
  const min = typeof saved.min === "number" && Number.isFinite(saved.min) && saved.min > 0 ? roundFils(saved.min) : 25;
  return cleanCoupon({ id: ID, type: 1, name: discountWords[lang].types.ship.t, code: "", kind: "shipping", value: 0, minOrder: min, start: "", end: "", limit: 0, validDays: 0, used: 0, active: saved.on, dtype: "ship", method: "auto" });
}

export async function moveFreeDelivery(pool: Pool): Promise<number | null> {
  const lockClient = await pool.connect();
  let locked = false;
  try {
    locked = (await lockClient.query(`SELECT pg_try_advisory_lock($1) AS ok`, [LOCK])).rows[0]?.ok === true;
    /* another server is doing it */
    if (!locked) return null;
    if ((await pool.query(`SELECT 1 FROM start_seeds WHERE key = $1`, [DONE])).rows.length) return null;
    let moved = 0;
    for (const { accountId } of (await savedOfAll(pool, OLD)).filter((s) => offerOf(parsed(s.value)))) if (await moveOne(pool, accountId)) moved += 1;
    await pool.query(`INSERT INTO start_seeds (key) VALUES ($1) ON CONFLICT (key) DO NOTHING`, [DONE]);
    if (moved) console.log(`[discounts] ${moved} stores' old free delivery offers moved into their discounts`);
    return moved;
  } finally {
    if (locked) await lockClient.query(`SELECT pg_advisory_unlock($1)`, [LOCK]).catch(() => {});
    lockClient.release();
  }
}

async function moveOne(pool: Pool, accountId: string): Promise<boolean> {
  const c = await pool.connect();
  let broken = false;
  try {
    await c.query("BEGIN");
    await shopLock(c, accountId);
    await saveLock(c, accountId);
    const now = await savedValues(c, accountId, [OLD, LIST], "hold");
    const old = parsed(now.get(OLD));
    const offer = offerOf(old, langOr(await storeLangOf(c, accountId)));
    const text = now.get(LIST) ?? null;
    const list = parsed(text);
    /* a list that can't be read is never written over */
    const go = !!offer && (text === null || text === "null" || Array.isArray(list));
    if (offer && go) {
      if (!rowsOf(text).some((r) => r.id === ID)) {
        const next = JSON.stringify([...(Array.isArray(list) ? list : []), offer]);
        if (text === null) await addValue(c, accountId, LIST, next);
        else await putValue(c, accountId, LIST, next);
      }
      await changeValue(c, accountId, OLD, JSON.stringify({ ...(old as object), moved: true }));
      await bumpRev(c, accountId);
    }
    await c.query("COMMIT");
    return go;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => (broken = true));
    throw e;
  } finally {
    c.release(broken);
  }
}
