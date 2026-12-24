import { hasDoubleDash, reservedForNew } from "@/components/safe";
import { cleanProduct, parseList } from "@/components/records";
import { readKind, type Kinds } from "@/components/store/kinds";
import { setupKind, STEP, withStep } from "@/components/store/setup";
import { courierPhoneKey, handOverProofs } from "@/server/courierProof";
import { db } from "@/server/db";
import { logMerchant } from "@/server/merchantLog";
import { slugTaken } from "@/server/shops";
import { holdOldSlug, slugHeld } from "@/server/slugHolds";
import type { No, Tx } from "../change";
import { putValue, savedValue } from "../values";
import type { Client, Entry } from "./context";
import { sellRule } from "./live";

const no = (result: string, more?: { held: true }): No => ({ status: 409, body: { result, ...more } });

/* A store link belongs to one store only. A newly chosen one is written on his shops row here, in the change's own
   transaction, before the setup is kept: a setup never names a link that is another store's. */
async function linkRule(t: Tx): Promise<No | null> {
  const [{ slug }, was] = [await t.held.value("setup"), await t.was("setup")];
  if (slug === was.slug) return null;
  const { client: c, a } = t;
  if (await slugTaken(slug, a.id, c)) return no("slug-taken");
  /* another store's old link, still held for it for a couple of days (server/slugHolds.ts) */
  if (await slugHeld(slug, a.id, c)) return no("slug-reserved", { held: true });
  if (reservedForNew(slug) || hasDoubleDash(slug)) return no("slug-reserved");
  await c.query(`INSERT INTO shops (account_id) VALUES ($1) ON CONFLICT DO NOTHING`, [a.id]);
  const row = (await c.query(`SELECT slug, published FROM shops WHERE account_id = $1 FOR UPDATE`, [a.id])).rows[0] as { slug: string | null; published: boolean };
  const old = row.slug ?? "";
  if (old.toLowerCase() === slug) return null;
  await c.query("SAVEPOINT link");
  try {
    await c.query(`UPDATE shops SET slug = $2 WHERE account_id = $1`, [a.id, slug]);
  } catch (e) {
    /* another store took it in this very moment */
    if ((e as { code?: string }).code !== "23505") throw e;
    await c.query("ROLLBACK TO SAVEPOINT link");
    return no("slug-taken");
  }
  /* a live store's old link is held for it for a while */
  if (row.published) await holdOldSlug(c, a.id, old, slug);
  t.later(async () => logMerchant(a.id, "store.link", { from: old || null, to: slug }));
  return null;
}

/** The setup (server/store/change.ts SERVER): its link first, then whether a live store can still sell with it */
export const setupRule = async (t: Tx): Promise<No | null> => (await linkRule(t)) ?? sellRule(t);

/** His delivery choice asked for with his own courier, kept or held back only because it can't sell yet (a live store
    without pickup whose new courier has no approved proof): the courier proofs still waiting for a check that were for the
    courier saved until now, or for none, are for that courier now (server/courierProof.ts handOverProofs). Run once the
    change is answered, when its connection was given back. */
export async function handOver(a: { id: string }, setup: Kinds["setup"], courierBefore: string | null): Promise<void> {
  const ship = setup.delivery.shipping;
  if (ship?.mode === "own" && courierPhoneKey(ship.phone)) await handOverProofs(await db(), a.id, ship.phone, courierBefore).catch((e) => console.error("[documents] hand over", a.id, e));
}

/** Whether a saved list of products has one that is not in the bin */
export const hasProduct = (products: string): boolean => parseList(products, cleanProduct).some((p) => !p.deletedAt);

/** The setup's product step is done once he has a product of his own, wherever he added it (owner, 16 Dec 2026), and stays
    done when he deletes it. Inside the save that keeps these `products`, under the save lock. `set`: that save's entries:
    the setup may be one of them already (rules/live.ts, the design's step), and goes out with them. */
export async function productStep(client: Client, a: { id: string }, products: string, set?: Entry[]): Promise<void> {
  const entry = set?.find(([k]) => k === setupKind.key);
  const text = entry ? entry[1] : await savedValue(client, a.id, setupKind.key, "hold");
  if (text === null) return;
  const setup = readKind("setup", text);
  if (setup.done[STEP.product] || !hasProduct(products)) return;
  const next = setupKind.write(withStep(setup, STEP.product));
  if (entry) entry[1] = next;
  else if (set) set.push([setupKind.key, next]);
  else await putValue(client, a.id, setupKind.key, next);
}
