import { MAINTENANCE_KEY, maintenanceText } from "@/components/maintenance";
import { cleanSetup } from "@/components/safeAccount";
import { liveMissing, readyToSell } from "@/components/safeOrder";
import { proofSent, sellWhy, type SellWhy } from "@/components/sellWhy";
import { approvedFor, courierApprovals, ownCourierPhone, pinLegacyApprovals, pinNextApprovals, proofChecks } from "@/server/courierProof";
import { readSetting } from "@/server/settings";
import { KINDS, readKind } from "@/components/store/kinds";
import { same } from "@/components/store/item";
import { setupKind, STEP, withStep } from "@/components/store/setup";
import type { Facts, SellPlatform } from "@/components/store/ops";
import { pauseShop, syncShopLocked } from "@/server/shops";
import { sellPlatform } from "@/server/storeOrders";
import type { KindServer, No, Tx } from "../change";
import { savedValues } from "../values";
import { parsed, type Client, type Entry, type Refusal, type Save } from "./context";
import { handOver, hasProduct } from "./setup";

/** the keys that decide whether the store is live and ready to sell */
export const LIVE_KEYS = ["seen-setup", "seen-storefront", MAINTENANCE_KEY];

const setupIn = (v: string | null) => cleanSetup(parsed(v));
const pausedIn = (v: string | null) => {
  const m = parsed(v);
  return !!m && typeof m === "object" && (m as { on?: unknown }).on === true;
};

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
export async function liveRule(s: Save, client: Client, platform: SellPlatform): Promise<Refusal | null> {
  const { a, set, remove, rewritten, refused, stale } = s;
  /* read under the lock and held until the commit: the values every other such save of this account will see */
  const was = await savedValues(client, a.id, LIVE_KEYS, "hold");
  const after = (k: string): string | null => {
    const sent = set.find(([x]) => x === k);
    return sent ? sent[1] : remove.includes(k) ? null : was.get(k) ?? null;
  };
  const before = (k: string) => was.get(k) ?? null;
  const isLive = (get: (k: string) => string | null) => get("seen-storefront") !== null && !pausedIn(get(MAINTENANCE_KEY));
  /* the design's first save (the setup's last step) leaves the store closed, "ready", until he opens it himself
     (owner, 15 Dec 2026), unless Diwan's switch setup_auto_open is on. Closed here, with that save: no page sends the
     pause with anything else (server/store/change.ts is its own way in). It is still checked below as a store going live,
     so a store that can't sell yet keeps its first design back. */
  const firstSave = before("seen-storefront") === null && after("seen-storefront") !== null;
  /* through this save's connection, never a second one while it is held (r3 PR #47) */
  if (firstSave && !pausedIn(before(MAINTENANCE_KEY)) && !(await readSetting("setup_auto_open", client)).on)
    set.push([MAINTENANCE_KEY, maintenanceText({ on: true, ready: true, message: { en: "", ar: "" } })]);
  const afterSetup = setupIn(after("seen-setup"));
  /* the two steps this save finishes itself, written once it is kept: the design (below) and his first product
     (rules/setup.ts productStep) */
  const [design, products] = ["seen-storefront", "seen-products"].map((k) => set.find(([x]) => x === k)?.[1]);
  if (afterSetup && design !== undefined) afterSetup.done[STEP.design] = true;
  if (afterSetup && products !== undefined && hasProduct(products)) afterSetup.done[STEP.product] = true;
  const beforeSetup = setupIn(before("seen-setup"));
  /* an approval from before approvals kept their courier is tied to the courier saved until now (or to none when he
     had no own courier saved), so a setup changing to another courier is checked as needing a new proof */
  const courierBefore = (s.courierBefore = ownCourierPhone(before("seen-setup")));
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
  if ((isLive(after) || firstSave) && !isLive(before) && opening.length) hold = ["seen-storefront", MAINTENANCE_KEY];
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
      /* closed here with the design (above), not by the page: only the design is said */
      if (k === MAINTENANCE_KEY && hold.includes("seen-storefront")) continue;
      refused[k] = { result: "not-ready", missing, why, value: was.get(k) ?? null };
    }
    /* nothing else in it (a list sent back "stale" is something: it is answered as usual, for the browser to merge) */
    if (!set.length && !remove.length && !Object.keys(stale).length) return { status: 409, body: { result: "not-ready", missing, why, refused } };
  }
  /* an approval given while a proof had no courier phone is for the courier this kept setup saves (not when it was
     held back above) */
  if (set.some(([k]) => k === "seen-setup")) await pinNextApprovals(client, a.id, ownCourierPhone(after("seen-setup")));
  /* the setup's last step is done with a design that is kept */
  const setup = before("seen-setup");
  if (setup !== null && set.some(([k]) => k === "seen-storefront")) {
    const now = readKind("setup", setup);
    if (!now.done[STEP.design]) set.push([setupKind.key, setupKind.write(withStep(now, STEP.design))]);
  }
  return null;
}

/** What Bastah has on, for the rule above */
export const sellAhead = async (): Promise<Partial<Facts>> => ({ platform: await sellPlatform() });
/** The rule above for a change of the setup or the pause, or of both. Why it can't be kept, or null. */
export async function sellRule(t: Tx): Promise<No | null> {
  const [setup, pause] = [await t.held.value("setup"), await t.held.value("pause")];
  const set: Entry[] = [
    ...(same(setup, await t.was("setup")) ? [] : [[setupKind.key, setupKind.write(setup)] as Entry]),
    ...(same(pause, await t.was("pause")) ? [] : [[MAINTENANCE_KEY, KINDS.pause.write(pause)] as Entry]),
  ];
  if (!set.length) return null;
  const s: Save = { a: t.a, set: [...set], remove: [], sent: new Map(set.map((e) => [e[0], e])), base: {}, unseen: [], rewritten: {}, refused: {}, stale: {}, planHeld: {} };
  await liveRule(s, t.client, t.ctx.facts.platform as SellPlatform);
  const no = Object.values(s.refused).find((x) => x.result === "not-ready");
  /* his new courier's proofs, also when only the missing approval of one held it back */
  if (s.sent.has(setupKind.key)) t.later(() => handOver(t.a, setup, s.courierBefore ?? null), no ? true : undefined);
  return no ? { status: 409, body: { result: "not-ready", missing: no.missing, why: no.why } } : null;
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
