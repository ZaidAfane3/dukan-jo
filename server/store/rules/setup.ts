import { hasDoubleDash, reservedForNew } from "@/components/safe";
import { cleanSetup } from "@/components/safeAccount";
import { handOverProofs, ownCourierPhone } from "@/server/courierProof";
import { db } from "@/server/db";
import { slugTaken } from "@/server/shops";
import { slugHeld } from "@/server/slugHolds";
import type { Refusal, Save } from "./context";

/** A store link belongs to one shop only. Why this one can't be saved, or null. */
export async function storeLinkRule({ a, sent }: Save): Promise<Refusal | null> {
  const setup = sent.get("seen-setup");
  if (setup) {
    let slug = "";
    try {
      slug = cleanSetup(JSON.parse(setup[1]))?.slug ?? "";
    } catch {
      /* not JSON: the pages read it back as no setup */
    }
    if (slug && (await slugTaken(slug, a.id))) return { status: 409, body: { result: "slug-taken" } };
    /* another store's old link, still held for it for a couple of days (server/slugHolds.ts) */
    if (slug && (await slugHeld(slug, a.id))) return { status: 409, body: { result: "slug-reserved" } };
    /* a name reserved later (safe.ts RESERVED_FOR_NEW) stays with a store that already had it, but can't be newly chosen */
    /* and so do two dashes in a row (safe.ts hasDoubleDash): kept by a store that had them, refused as a new choice. The
       same "slug-reserved" answer, which the browser already knows how to undo (serverSync.ts takeBackSlug); the Store
       link page refuses such a link before it is ever sent, so only an old page open somewhere would meet it. */
    if (slug && (reservedForNew(slug) || hasDoubleDash(slug))) {
      const cur = await (await db()).query(`SELECT slug FROM shops WHERE account_id = $1`, [a.id]);
      if ((cur.rows[0]?.slug as string | null | undefined)?.toLowerCase() !== slug.toLowerCase()) return { status: 409, body: { result: "slug-reserved" } };
    }
  }
  return null;
}

/** His delivery choice saved with his own courier, or held back only because it can't sell yet (a live store without
    pickup whose new courier has no approved proof): the courier proofs still waiting for a check that were for the
    courier saved until now, or for none, are for that courier now (server/courierProof.ts handOverProofs). Run once
    the save is answered (kept or refused), when its connection was given back. */
export async function handOver({ a, set, sent, refused, courierBefore }: Save): Promise<void> {
  const setup = sent.get("seen-setup");
  if (!setup || courierBefore === undefined || !(set.some(([k]) => k === "seen-setup") || refused["seen-setup"]?.result === "not-ready")) return;
  const phone = ownCourierPhone(setup[1]);
  if (phone !== null) await handOverProofs(await db(), a.id, phone, courierBefore).catch((e) => console.error("[documents] hand over", a.id, e));
}
