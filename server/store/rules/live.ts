import { maintenanceText } from "@/components/maintenance";
import { cleanSetup } from "@/components/safeAccount";
import { liveMissing, readyToSell } from "@/components/safeOrder";
import { proofSent, sellWhy, type SellWhy } from "@/components/sellWhy";
import { approvedFor, courierApprovals, ownCourierPhone, pinLegacyApprovals, pinNextApprovals, proofChecks } from "@/server/courierProof";
import { readSetting } from "@/server/settings";
import type { sellPlatform } from "@/server/storeOrders";
import { valueVersion } from "@/server/storeVersion";
import { savedValues } from "../values";
import { parsed, type Client, type Refusal, type Save } from "./context";

/** the keys that decide whether the store is live and ready to sell */
export const LIVE_KEYS = ["seen-setup", "seen-storefront", "seen-maintenance"];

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
export async function liveRule(s: Save, client: Client, platform: Awaited<ReturnType<typeof sellPlatform>>): Promise<Refusal | null> {
  const { a, set, remove, rewritten, refused, stale } = s;
  /* read under the lock and held until the commit: the values every other such save of this account will see */
  const was = await savedValues(client, a.id, LIVE_KEYS, "hold");
  const after = (k: string): string | null => {
    const sent = set.find(([x]) => x === k);
    return sent ? sent[1] : remove.includes(k) ? null : was.get(k) ?? null;
  };
  const before = (k: string) => was.get(k) ?? null;
  const isLive = (get: (k: string) => string | null) => get("seen-storefront") !== null && !pausedIn(get("seen-maintenance"));
  /* the closed "ready" mark belongs to the design's first save only (Designer.tsx sends it when its own copy has no
     design yet). A designer whose copy is behind (another device finished the setup since, and may have opened the
     store) sends it with a design the server already has: never kept then, whatever happens to the design, so an
     open store is never closed by it. Dropped, and answered "stale" with the server's copy for the browser to take
     back (the same copy as sent: taken without a word). */
  const sentPause = set.findIndex(([k]) => k === "seen-maintenance");
  if (sentPause >= 0 && before("seen-storefront") !== null && readyIn(set[sentPause][1])) {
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
    if (i >= 0 && readyIn(set[i][1])) {
      const m = parsed(set[i][1]) as { message?: { en?: unknown; ar?: unknown } } | null;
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
      return { status: 409, body: { result: "not-ready", missing, why, refused }, handOver: true };
    }
  }
  /* an approval given while a proof had no courier phone is for the courier this kept setup saves (not when it was
     held back above) */
  if (set.some(([k]) => k === "seen-setup")) await pinNextApprovals(client, a.id, ownCourierPhone(after("seen-setup")));
  return null;
}
