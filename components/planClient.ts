"use client";

import { useEffect, useState } from "react";
import { demoActive, signedInAs } from "./demoSandbox";
import { merchantCall, onServer } from "./merchantApi";
import type { MerchantPlan } from "./plans";

/* The signed-in merchant's plan (components/plans.ts) for his pages: read once (GET /api/plan) and shared by every page
   that shows a limit or a lock, read again when a page asks for it (after a save the plan held back, when Settings
   opens) and when he comes back to the tab after a while. null while it is not known, for a guest, and when it could not
   be read: nothing is shown locked then, and the server still decides. The tour's is a sample (demoData.ts). */

type Known = { who: string; plan: MerchantPlan | null; at: number };
let known: Known | null = null;
let asking: Promise<void> | null = null;
const CHANGED = "bastah-plan-changed";
const STALE_MS = 60_000;
/* read this moment by another part of the same page: fresh enough */
const JUST_MS = 3_000;

const whoNow = () => (demoActive() ? "tour" : onServer() ? (signedInAs() ?? "") : "");

/** Reads the plan again; the pages showing it follow */
export async function refreshPlan(): Promise<void> {
  const who = whoNow();
  if (!who) return;
  if (asking) return asking;
  asking = (async () => {
    let plan: MerchantPlan | null;
    if (who === "tour") {
      const [{ tourPlan }, { kindNow, ready }] = await Promise.all([import("./demoData"), import("./store/memory")]);
      await ready("products");
      plan = tourPlan((kindNow("products") ?? []).filter((p) => !p.deletedAt).length);
    }
    else {
      const r = await merchantCall("/api/plan", "GET");
      plan = r?.status === 200 && r.data.result === "ok" ? (r.data as unknown as MerchantPlan) : known?.who === who ? known.plan : null;
    }
    /* the account changed while it was read: not its plan */
    if (whoNow() !== who) return;
    known = { who, plan, at: Date.now() };
    window.dispatchEvent(new Event(CHANGED));
  })().finally(() => {
    asking = null;
  });
  return asking;
}

/** True when the plan was asked for and could not be read, and no earlier answer is known */
export const planFailed = (k: { who: string; plan: MerchantPlan | null } | null, who: string): boolean => !!k && !!who && k.who === who && !k.plan;
export function usePlanFailed(): boolean {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const show = () => setFailed(planFailed(known, whoNow()));
    show();
    window.addEventListener(CHANGED, show);
    return () => window.removeEventListener(CHANGED, show);
  }, []);
  return failed;
}

/** His plan, or null while unknown (nothing is locked then). `fresh`: read it again as the page opens (its numbers). */
export function usePlan(fresh = false): MerchantPlan | null {
  const [plan, setPlan] = useState<MerchantPlan | null>(null);
  useEffect(() => {
    const show = () => setPlan(known && known.who === whoNow() ? known.plan : null);
    const back = () => {
      if (document.visibilityState === "visible" && (!known || Date.now() - known.at > STALE_MS)) void refreshPlan();
    };
    show();
    window.addEventListener(CHANGED, show);
    document.addEventListener("visibilitychange", back);
    if (!known || known.who !== whoNow() || Date.now() - known.at > (fresh ? JUST_MS : STALE_MS)) void refreshPlan();
    return () => {
      window.removeEventListener(CHANGED, show);
      document.removeEventListener("visibilitychange", back);
    };
  }, [fresh]);
  return plan;
}
