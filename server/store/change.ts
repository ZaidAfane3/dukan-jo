import type { NextResponse } from "next/server";
import { applyChange, readChange, type Change } from "@/components/store/apply";
import { KINDS, readKind, type OneKind as Kind, type One as Kinds } from "@/components/store/kinds";
import { db } from "@/server/db";
import { keepMediaInUse, mediaGone, sweepSoon } from "@/server/media";
import type { InTx } from "@/server/onceKey";
import { pauseShop, syncShopLocked, touchShop } from "@/server/shops";
import { sellPlatform, shopLock } from "@/server/storeOrders";
import type { Client } from "./rules/context";
import { openRule } from "./rules/live";
import { invoiceRule, storeQrRule } from "./rules/settings";
import { MAX_TOTAL } from "./save";
import { bumpRev, putValue, revNow, savedSize, savedValue, saveLock } from "./values";

/* ONE CHANGE OF A STORE (POST /api/store/change/<kind>/<id>, which checks who is asking first). The page says what the
   merchant saw and what he made of it; it is done here on the store's own copy, in one transaction, with its answer kept
   under the request's key in that same transaction: sent again, it is answered, never done twice, also when the server
   stopped in between. */

/** A change not done: nothing of it is kept */
export type No = { status: 400 | 409 | 413; body: Record<string, unknown> };
/** What a kind asks before its new value is kept: the value to keep (as it is, or with what the server puts right), or a
    refusal. Through the change's own connection, under the store's locks. */
export type Rule<K extends Kind> = (client: Client, a: { id: string }, next: Kinds[K]) => Promise<Kinds[K] | { no: No }>;
const RULES: { [K in Kind]?: Rule<K> } = { qr: storeQrRule, invoice: invoiceRule };

const MOST = 20;
const invalid: No = { status: 400, body: { result: "invalid" } };
/* a picture goes to POST /api/media first, and the change carries its address */
const holdsPicture = (c: Change) => Object.values(c.set).some((v) => typeof v === "string" && v.startsWith("data:"));

export async function changeStore(a: { id: string }, at: { kind: string; id: string }, body: Record<string, unknown>, kept: InTx): Promise<{ status: number; body: Record<string, unknown> } | { again: NextResponse }> {
  const asked = Array.isArray(body.do) ? body.do.map(readChange) : [];
  if (!asked.length || asked.length > MOST || asked.some((c) => !c)) return invalid;
  const changes = asked as Change[];
  if (changes[0].kind !== at.kind || changes[0].id !== at.id) return invalid;
  if (changes.some(holdsPicture)) return { status: 400, body: { result: "picture" } };
  /* what Bastah has on, read before a connection is held (server/store/save.ts) */
  const opens = changes.some((c) => c.kind === "pause");
  const platform = opens ? await sellPlatform() : null;

  const values: Partial<Kinds> = {};
  /* as they are saved, before any change of this request */
  const before: Partial<Record<Kind, unknown>> = {};
  const written: [string, string][] = [];
  let gone: Record<string, string[]> = {};
  let done: Record<string, unknown> = {};
  let shopKept: (() => void) | null = null;
  const client = await (await db()).connect();
  try {
    await client.query("BEGIN");
    await shopLock(client, a.id);
    await saveLock(client, a.id);
    const again = await kept.had(client);
    if (again) {
      await client.query("ROLLBACK");
      return { again };
    }
    const one = async <K extends Kind>(c: Change<K>): Promise<No | null> => {
      const { key, write } = KINDS[c.kind];
      const now = readKind(c.kind, await savedValue(client, a.id, key, "hold"));
      if (!Object.hasOwn(before, c.kind)) before[c.kind] = now;
      let next = applyChange(now, c);
      if (next === "changed") return { status: 409, body: { result: "changed", kind: c.kind, rev: await revNow(client, a.id), values: { [c.kind]: before[c.kind] } } };
      if (next !== now) {
        const rule = RULES[c.kind] as Rule<K> | undefined;
        const ruled = rule ? await rule(client, a, next) : next;
        if ("no" in ruled) return ruled.no;
        next = ruled;
        if (c.kind === "pause" && platform) {
          const no = await openRule(client, a, write(next), platform);
          if (no) return no;
        }
        const text = write(next);
        const set: [string, string] = [key, text];
        gone = { ...gone, ...(await mediaGone(client, a.id, [set])) };
        await putValue(client, a.id, key, text);
        await keepMediaInUse(client, a.id, [text]);
        written.push(set);
      }
      values[c.kind] = next;
      return null;
    };
    for (const c of changes) {
      const no = await one(c);
      if (no) {
        await client.query("ROLLBACK");
        return no;
      }
    }
    if (written.length && (await savedSize(client, a.id)) > MAX_TOTAL) {
      await client.query("ROLLBACK");
      return { status: 413, body: { result: "too-big" } };
    }
    if (values.pause) shopKept = await pauseShop(client, a.id, values.pause.on);
    const lost = Object.values(gone).flat();
    done = { result: "ok", rev: written.length ? await bumpRev(client, a.id) : await revNow(client, a.id), values, ...(lost.length ? { gone: lost } : {}) };
    await kept.keep(client, 200, done);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
  /* a store with no design yet, or no row: its row is worked out whole. Kept already: a problem here only leaves Diwan
     behind until the next save (no page shows a store with no row). */
  if (shopKept) shopKept();
  else if (values.pause) await syncShopLocked(a.id, { log: true }).catch((e) => console.error("[shops] sync", a.id, e));
  touchShop(a.id);
  /* a picture no page uses any more doesn't stay public for long */
  if (written.length) sweepSoon(await db(), a.id);
  return { status: 200, body: done };
}
