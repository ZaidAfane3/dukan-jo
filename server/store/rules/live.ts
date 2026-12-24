import { MAINTENANCE_KEY } from "@/components/maintenance";
import { cleanSetup } from "@/components/safeAccount";
import { liveMissing, readyToSell } from "@/components/safeOrder";
import { proofSent, sellWhy, type SellWhy } from "@/components/sellWhy";
import { approvedFor, courierApprovals, ownCourierPhone, pinLegacyApprovals, pinNextApprovals, proofChecks } from "@/server/courierProof";
import { keyOf, KINDS } from "@/components/store/kinds";
import { same } from "@/components/store/item";
import { STEP } from "@/components/store/setup";
import type { Facts, SellPlatform } from "@/components/store/ops";
import { pauseShop, syncShopLocked } from "@/server/shops";
import { sellPlatform } from "@/server/storeOrders";
import type { KindServer, No, Tx } from "../change";
import { savedValues } from "../values";
import { parsed } from "../../rowValues";
import { handOver } from "./setup";

/* the keys that decide whether the store is live and ready to sell */
const LIVE_KEYS = ["seen-setup", "seen-storefront", MAINTENANCE_KEY];

const setupIn = (v: string | null) => cleanSetup(parsed(v));
const pausedIn = (v: string | null) => {
  const m = parsed(v);
  return !!m && typeof m === "object" && (m as { on?: unknown }).on === true;
};

/** Why the store can't be kept as a change leaves it, or null.
   A store opens to customers with its first design (seen-storefront) and again when he takes it off maintenance
   (seen-maintenance): neither is kept while it is not ready to sell (safeOrder readyToSell: a way to pay that is on,
   and pickup or a valid delivery choice). A live store is never taken offline for it, but a setup that would leave it
   missing something it had is not kept either (a store Diwan's change already left without a way to pay can still save
   the rest of its setup). The change is refused whole then: 409 "not-ready" with what is missing.
   It is checked inside the change's transaction, under the account's save lock, against the stored values as this change
   leaves them (`kinds`: the ones it may have changed): two devices at once (one taking away the last way to pay of a paused
   store, the other reopening it) are checked one after the other, so the second sees what the first kept. */
export async function liveRule(t: Tx, kinds: readonly ("setup" | "design" | "pause")[]): Promise<No | null> {
  const { a, client } = t;
  const platform = t.ctx.facts.platform as SellPlatform;
  const set = new Map<string, string>();
  for (const kind of kinds) {
    const next = await t.held.value(kind);
    if (!same(next, await t.was(kind))) set.set(keyOf(kind), (KINDS[kind].write as (v: unknown) => string)(next));
  }
  if (!set.size) return null;
  /* read under the lock and held until the commit: the values every other such change of this account will see */
  const was = await savedValues(client, a.id, LIVE_KEYS, "hold");
  const before = (k: string) => was.get(k) ?? null;
  const after = (k: string) => set.get(k) ?? before(k);
  const isLive = (get: (k: string) => string | null) => get("seen-storefront") !== null && !pausedIn(get(MAINTENANCE_KEY));
  /* the first design (the setup's last step) leaves the store closed until he opens it himself (components/store/design.ts
     "publish"). It is still checked below as a store going live, so a store that can't sell yet keeps its first design back. */
  const firstSave = before("seen-storefront") === null && after("seen-storefront") !== null;
  const afterSetup = setupIn(after("seen-setup"));
  /* the step a design finishes itself */
  if (afterSetup && set.has("seen-storefront")) afterSetup.done[STEP.design] = true;
  const beforeSetup = setupIn(before("seen-setup"));
  /* an approval from before approvals kept their courier is tied to the courier saved until now (or to none when he
     had no own courier saved), so a setup changing to another courier is checked as needing a new proof */
  if (set.has("seen-setup")) await pinLegacyApprovals(client, a.id, ownCourierPhone(before("seen-setup")));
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
  if ((isLive(after) || firstSave) && !isLive(before) && opening.length) hold = ["seen-storefront", MAINTENANCE_KEY];
  else if (isLive(after) && isLive(before) && newlyMissing.length) hold = ["seen-setup"];
  hold = hold.filter((k) => set.has(k));
  if (hold.length) {
    const missing = hold.includes("seen-setup") ? newlyMissing : opening;
    /* exactly what is missing for this store (components/sellWhy.ts): the setup steps left, and for delivery whether
       it is the choice or his own courier's proof (none sent, waiting for review, not accepted, for another courier) */
    const proofs = missing.includes("delivery") && afterSetup?.shipping?.mode === "own" ? checks : undefined;
    const why: SellWhy = { ...sellWhy(afterSetup, sellFor(afterSetup), missing, proofs), ...(hold.includes("seen-setup") ? { live: true } : {}) };
    return { status: 409, body: { result: "not-ready", missing, why } };
  }
  /* an approval given while a proof had no courier phone is for the courier this kept setup saves */
  if (set.has("seen-setup")) await pinNextApprovals(client, a.id, ownCourierPhone(after("seen-setup")));
  return null;
}

/** What Bastah has on, for the rule above */
export const sellAhead = async (): Promise<Partial<Facts>> => ({ platform: await sellPlatform() });
/** The rule above for a change of the setup or the pause, or of both */
export async function sellRule(t: Tx): Promise<No | null> {
  const no = await liveRule(t, ["setup", "pause"]);
  const [setup, was] = [await t.held.value("setup"), await t.was("setup")];
  /* his new courier's proofs, also when only the missing approval of one held it back */
  if (!same(setup, was)) t.later(() => handOver(t.a, setup, was), no ? true : undefined);
  return no;
}
/* His pause on the shop's row, with it. A store with no design yet, or no row: its row is worked out whole. */
async function onRow(t: Tx) {
  const said = await pauseShop(t.client, t.a.id, (await t.held.value("pause")).on);
  t.later(async () => (said ? said() : void (await syncShopLocked(t.a.id, { log: true }))));
}
/** The pause (server/store/change.ts SERVER) */
export const pauseRules: KindServer = {
  ahead: sellAhead,
  async rule(t) {
    if (!same(await t.held.value("pause"), await t.was("pause"))) return sellRule(t);
    /* as it was already: a row an older save left behind is put right all the same */
    await onRow(t);
    return null;
  },
  kept: onRow,
};
